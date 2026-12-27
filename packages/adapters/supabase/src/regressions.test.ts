import { Anchor } from "@priemskiyyy/anchor";
import type { AnchorSession, SessionState } from "@priemskiyyy/anchor";
import { createClient } from "@supabase/supabase-js";
import { accessToken } from "src/accessToken";
import { supabase } from "src/supabase";
import { afterEach, expect, test, vi } from "vitest";

const STORAGE_KEY = "anchor-hunt";

const encodeSegment = (value: object) =>
  Buffer.from(JSON.stringify(value)).toString("base64url");

const createSession = (id: string, expiresIn: number, issue = 1) => {
  const now = Math.floor(Date.now() / 1000);

  return {
    access_token: [
      encodeSegment({ alg: "HS256", typ: "JWT" }),
      encodeSegment({ sub: id, exp: now + expiresIn, session_id: `s-${id}` }),
      `signature-${issue}`,
    ].join("."),
    refresh_token: `refresh.${id}.${issue}`,
    token_type: "bearer",
    expires_in: expiresIn,
    expires_at: now + expiresIn,
    user: {
      id,
      aud: "authenticated",
      email: `${id}@example.com`,
      app_metadata: { provider: "email" },
      user_metadata: {},
      created_at: "2026-09-25T00:00:00Z",
    },
  };
};

type Answer = () => Response | Promise<Response>;

const NOT_FOUND = () =>
  Response.json({ error_code: "not_found", msg: "Not found" }, { status: 404 });

const createStoredClient = (
  stored: ReturnType<typeof createSession> | null,
  answers: { logout?: Answer; token?: Answer; password?: Answer },
) => {
  const requests: string[] = [];
  const storage = new Map<string, string>();

  if (stored !== null) {
    storage.set(STORAGE_KEY, JSON.stringify(stored));
  }

  const client = createClient("http://127.0.0.1:54321", "anchor-anon-key", {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storageKey: STORAGE_KEY,
      storage: {
        getItem: (key) => storage.get(key) ?? null,
        setItem: (key, value) => {
          storage.set(key, value);
        },
        removeItem: (key) => {
          storage.delete(key);
        },
      },
    },
    global: {
      fetch: async (input) => {
        const { pathname, search } = new URL(String(input));

        requests.push(`${pathname}${search}`);

        if (pathname.endsWith("/logout")) {
          return (answers.logout ?? NOT_FOUND)();
        }

        if (search.includes("password")) {
          return (answers.password ?? NOT_FOUND)();
        }

        return (answers.token ?? NOT_FOUND)();
      },
    },
  });

  return { client, requests, storage };
};

const getSignedInSession = <TUser, TProfile extends string>(
  state: SessionState<TUser, TProfile>,
): AnchorSession<TUser, TProfile> => {
  if (state.status !== "signed-in") {
    throw new Error(`Expected a session, got ${state.status}.`);
  }

  return state.session;
};

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

test("ending while Supabase Auth cannot be reached completes here and is unknown on the server, because the real supabase-js clears the session before it answers its error", async () => {
  const { client, storage } = createStoredClient(createSession("ada", 3600), {
    logout: () => {
      throw new TypeError("Failed to fetch");
    },
  });

  const anchor = new Anchor({ adapter: supabase({ sdk: client }) });

  await anchor.start();

  const session = getSignedInSession(anchor.session.get());

  await expect(session.end()).resolves.toEqual({
    local: "completed",
    remote: "unknown",
    navigation: null,
  });
  expect(anchor.session.get()).toEqual({ status: "signed-out" });
  expect(storage.has(STORAGE_KEY)).toBe(false);

  anchor.dispose();
});

test("ending while the storage keeps the session rejects, and the session stays, because the real supabase-js still holds it", async () => {
  const { client, storage } = createStoredClient(createSession("ada", 3600), {
    logout: () => new Response(null, { status: 204 }),
  });

  const anchor = new Anchor({ adapter: supabase({ sdk: client }) });

  await anchor.start();
  vi.spyOn(storage, "delete").mockImplementation(() => {
    throw new Error("The keychain is locked.");
  });

  await expect(
    getSignedInSession(anchor.session.get()).end(),
  ).rejects.toMatchObject({
    code: "END_FAILED",
    cause: { message: "The keychain is locked." },
  });
  expect(getSignedInSession(anchor.session.get()).principal.subject).toBe(
    "ada",
  );

  anchor.dispose();
});

test("a session whose access token has expired cannot be ended offline, because the real supabase-js has to refresh it to say whose it is", async () => {
  vi.useFakeTimers();

  const { client, requests } = createStoredClient(createSession("ada", 3600), {
    token: () => {
      throw new TypeError("Failed to fetch");
    },
  });

  const anchor = new Anchor({
    adapter: supabase({ sdk: client }),
    timeout: 60_000,
  });

  await anchor.start();
  await vi.advanceTimersByTimeAsync(3_600_000);

  const session = getSignedInSession(anchor.session.get());

  const rejection = expect(session.end()).rejects.toMatchObject({
    code: "END_FAILED",
    cause: { message: "Failed to fetch" },
  });

  await vi.advanceTimersByTimeAsync(59_000);
  await rejection;

  expect(anchor.session.get()).toMatchObject({
    status: "signed-in",
    session: { key: session.key },
  });
  expect(requests.some((request) => request.endsWith("/logout"))).toBe(false);

  anchor.dispose();
});

test("a session that the real supabase-js answers after the timeout is shown when it comes, because no event brings it", async () => {
  vi.useFakeTimers();

  // Within supabase-js's 90 seconds of margin, so it tries to refresh for half a minute and falls back on the token that still works.
  const { client } = createStoredClient(createSession("ada", 60), {
    token: () => {
      throw new TypeError("Failed to fetch");
    },
  });

  const events: string[] = [];

  client.auth.onAuthStateChange((event) => {
    events.push(event);
  });

  const anchor = new Anchor({
    adapter: supabase({ sdk: client }),
    timeout: 10_000,
  });

  const started = anchor.start();

  await vi.advanceTimersByTimeAsync(10_000);
  await started;

  expect(anchor.session.get()).toMatchObject({
    status: "unavailable",
    error: { code: "TIMEOUT" },
  });

  await vi.advanceTimersByTimeAsync(20_000);

  expect(getSignedInSession(anchor.session.get()).principal.subject).toBe(
    "ada",
  );
  expect(events).toEqual(["INITIAL_SESSION"]);

  anchor.dispose();
});

test("a user mapper that throws never fails the application's own sign-in", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});

  const { client } = createStoredClient(null, {
    password: () => Response.json(createSession("ada", 3600)),
  });

  const anchor = new Anchor({
    adapter: supabase({
      sdk: client,
      user: (user) => {
        if (user.user_metadata.name === undefined) {
          throw new TypeError("The user has no name.");
        }

        return { id: user.id };
      },
    }),
  });

  await anchor.start();

  await expect(
    client.auth.signInWithPassword({
      email: "ada@example.com",
      password: "correct horse battery staple",
    }),
    "supabase-js rethrows what an onAuthStateChange callback throws, so the adapter's callback must contain it",
  ).resolves.toMatchObject({ error: null });

  anchor.dispose();
});

test("a user mapper that throws never costs the application a refreshed token", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});

  const refreshed = createSession("ada", 3600, 2);

  const { client } = createStoredClient(createSession("ada", 3600), {
    token: () => Response.json(refreshed),
  });

  const mapping = { fails: false };

  const anchor = new Anchor({
    adapter: supabase({
      sdk: client,
      tokens: { api: accessToken() },
      user: (user) => {
        if (mapping.fails) {
          throw new TypeError("The user cannot be mapped.");
        }

        return { id: user.id };
      },
    }),
  });

  await anchor.start();
  mapping.fails = true;

  await expect(
    client.auth.refreshSession(),
    "the refresh succeeded on the server and is stored",
  ).resolves.toMatchObject({ error: null });

  anchor.dispose();
});
