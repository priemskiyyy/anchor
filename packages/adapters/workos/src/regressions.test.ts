// @vitest-environment jsdom
import { Anchor } from "@priemskiyyy/anchor";
import type { AnchorSession, SessionState } from "@priemskiyyy/anchor";
import { createClient } from "@workos-inc/authkit-js";
import { accessToken } from "src/accessToken";
import { workos } from "src/workos";
import { workosRefreshes } from "src/workosRefreshes";
import { afterEach, expect, test, vi } from "vitest";

type WorkosCall = {
  method: string;
  path: string;
  body: Record<string, unknown> | null;
  mode: string | null;
};

type WorkosAnswers = {
  refresh: "renew" | "refuse" | "fail";
  /** Keeps every request waiting until it settles, as a network that hangs does. */
  hold?: Promise<void>;
};

const CLIENT_ID = "client_anchor";

// AuthKit reads only exp - iat from a token, so one issue time keeps every token of a test predictable.
const ISSUED_AT = Math.floor(Date.now() / 1000);

const encodeSegment = (value: object) =>
  Buffer.from(JSON.stringify(value)).toString("base64url");

const createAccessToken = (organization: string | undefined, issued: number) =>
  [
    encodeSegment({ alg: "RS256", typ: "JWT" }),
    encodeSegment({
      iss: `https://api.workos.com/user_management/${CLIENT_ID}`,
      sub: "user_ada",
      sid: "session_ada",
      jti: `jti_${issued}`,
      org_id: organization,
      iat: ISSUED_AT,
      exp: ISSUED_AT + 300,
    }),
    encodeSegment({ signature: "unverified" }),
  ].join(".");

// WorkOS is answered in-process, so the real authkit-js runs its code exchange, refreshes and logout without a network.
const answerWorkos = (answers: WorkosAnswers = { refresh: "renew" }) => {
  const calls: WorkosCall[] = [];
  let issued = 0;

  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = new URL(String(input));

    const body: Record<string, unknown> | null =
      init?.body === undefined ? null : JSON.parse(String(init.body));

    calls.push({
      method: init?.method ?? "GET",
      path: `${url.pathname}${url.search}`,
      body,
      mode: init?.mode ?? null,
    });

    if (answers.hold !== undefined) {
      await answers.hold;
    }

    if (url.pathname !== "/user_management/authenticate") {
      return new Response(null, { status: 200 });
    }

    if (body?.grant_type === "refresh_token" && answers.refresh === "fail") {
      throw new TypeError("Failed to fetch");
    }

    if (
      body?.grant_type === "refresh_token" &&
      (answers.refresh === "refuse" || body.refresh_token === undefined)
    ) {
      return Response.json(
        { error: "invalid_grant", error_description: "Invalid refresh token." },
        { status: 400 },
      );
    }

    issued += 1;

    const organization =
      typeof body?.organization_id === "string"
        ? body.organization_id
        : "org_acme";

    return Response.json({
      user: {
        object: "user",
        id: "user_ada",
        email: "ada@example.com",
        email_verified: true,
        first_name: "Ada",
        last_name: "Lovelace",
        profile_picture_url: null,
        last_sign_in_at: "2026-09-01T00:00:00.000Z",
        created_at: "2026-01-01T00:00:00.000Z",
        updated_at: "2026-01-01T00:00:00.000Z",
      },
      organization_id: organization,
      access_token: createAccessToken(organization, issued),
      refresh_token: `refresh_${issued}`,
      authentication_method: "Password",
    });
  });

  return calls;
};

// The page AuthKit redirects back to after a sign-in, with the code and the verifier the sign-in stored.
const returnFromSignIn = () => {
  sessionStorage.setItem("workos:code-verifier", "verifier_anchor");
  history.replaceState({}, "", "/callback?code=code_anchor");
};

const createAuthKit = async () => {
  const refreshes = workosRefreshes();

  const client = await createClient(CLIENT_ID, {
    redirectUri: "http://localhost:3000/callback",
    onRefresh: refreshes.handleRefresh,
    onRefreshFailure: refreshes.handleRefreshFailure,
  });

  return { client, refreshes };
};

const getSignedInSession = <TUser, TProfile extends string>(
  state: SessionState<TUser, TProfile>,
): AnchorSession<TUser, TProfile> => {
  if (state.status !== "signed-in") {
    throw new Error(`Expected a session, got ${state.status}.`);
  }

  return state.session;
};

const clients: { dispose: () => void }[] = [];

afterEach(() => {
  for (const client of clients.splice(0)) {
    client.dispose();
  }

  localStorage.clear();
  sessionStorage.clear();
  history.replaceState({}, "", "/");
});

test("a refresh still running when the session ends does not sign the user back in", async () => {
  const answers: WorkosAnswers = { refresh: "renew" };
  const calls = answerWorkos(answers);

  returnFromSignIn();

  const { client, refreshes } = await createAuthKit();

  clients.push(client);

  const anchor = new Anchor({
    adapter: workos({ sdk: client, refreshes, tokens: { api: accessToken() } }),
  });

  await anchor.start();

  const session = getSignedInSession(anchor.session.get());

  let release = () => {};

  answers.hold = new Promise((resolve) => {
    release = resolve;
  });
  session.getToken("api", { forceRefresh: true }).catch(() => {});
  await expect.poll(() => calls).toHaveLength(2);
  delete answers.hold;

  await expect(session.end()).resolves.toMatchObject({ local: "completed" });
  expect(anchor.session.get()).toEqual({ status: "signed-out" });

  release();
  await new Promise((resolve) => setTimeout(resolve, 50));

  expect(
    { status: anchor.session.get().status, user: client.getUser() },
    "the user signed out, WorkOS got the logout, and nobody signed in since",
  ).toEqual({ status: "signed-out", user: null });

  anchor.dispose();
});

test("ending on a network that hangs still signs the session out here, where AuthKit has already cleared it", async () => {
  const answers: WorkosAnswers = { refresh: "renew" };

  answerWorkos(answers);
  returnFromSignIn();

  const { client, refreshes } = await createAuthKit();

  clients.push(client);

  const anchor = new Anchor({
    adapter: workos({ sdk: client, refreshes }),
    timeout: 100,
  });

  await anchor.start();
  answers.hold = new Promise(() => {});

  await getSignedInSession(anchor.session.get())
    .end()
    .catch(() => {});
  await new Promise((resolve) => setTimeout(resolve, 200));

  expect(client.getUser()).toBe(null);
  expect(
    anchor.session.get().status,
    "AuthKit cleared the session, so the user who signed out must not be shown signed in",
  ).toBe("signed-out");

  anchor.dispose();
});
