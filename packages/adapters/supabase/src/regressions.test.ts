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

test("ending while Supabase Auth cannot be reached rejects, and the session is signed out, because the real supabase-js clears it before it answers its error", async () => {
  const { client, storage } = createStoredClient(createSession("ada", 3600), {
    logout: () => {
      throw new TypeError("Failed to fetch");
    },
  });

  const anchor = new Anchor({ adapter: supabase({ sdk: client }) });

  await anchor.start();

  const session = getSignedInSession(anchor.session.get());
  const ended = await Promise.allSettled([session.end()]);

  expect(anchor.session.get()).toEqual({ status: "signed-out" });
  expect(storage.has(STORAGE_KEY)).toBe(false);
  expect(ended).toMatchObject([
    { status: "rejected", reason: { code: "END_FAILED" } },
  ]);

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
