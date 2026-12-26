import { Anchor } from "@priemskiyyy/anchor";
import type { AnchorSession, SessionState } from "@priemskiyyy/anchor";
import {
  InMemoryWebStorage,
  UserManager,
  WebStorageStateStore,
} from "oidc-client-ts";
import { accessToken } from "src/accessToken";
import { oidc } from "src/oidc";
import { expect, test, vi } from "vitest";

const ISSUER = "https://id.example.com";

const encodeSegment = (value: object) =>
  Buffer.from(JSON.stringify(value)).toString("base64url");

const ID_TOKEN = [
  encodeSegment({ alg: "none", typ: "JWT" }),
  encodeSegment({
    iss: ISSUER,
    aud: "anchor-client",
    sub: "ada",
    sid: "sid_1",
    iat: 1_700_000_000,
    exp: 4_102_444_800,
    name: "Ada Lovelace",
  }),
  "",
].join(".");

const createUserManager = () =>
  new UserManager({
    authority: ISSUER,
    client_id: "anchor-client",
    redirect_uri: "https://app.example.com/callback",
    metadata: {
      issuer: ISSUER,
      authorization_endpoint: `${ISSUER}/authorize`,
      token_endpoint: `${ISSUER}/token`,
      end_session_endpoint: `${ISSUER}/logout`,
    },
    automaticSilentRenew: false,
    userStore: new WebStorageStateStore({ store: new InMemoryWebStorage() }),
  });

// A provider that rotates its refresh tokens, as RFC 9700 asks for browser clients: each is good for one grant, and one spent before is refused. A refresh grant is answered once `release` is called.
const answerTokenEndpoint = () => {
  const spent = new Set<string>();
  const waiting: (() => void)[] = [];
  const grants: string[] = [];
  let issued = 0;

  vi.spyOn(globalThis, "fetch").mockImplementation(async (_input, init) => {
    const body = new URLSearchParams(String(init?.body));
    const refreshToken = body.get("refresh_token");

    grants.push(String(body.get("grant_type")));

    if (refreshToken !== null && spent.has(refreshToken)) {
      return Response.json(
        {
          error: "invalid_grant",
          error_description: "Refresh token was already used",
        },
        { status: 400 },
      );
    }

    if (refreshToken !== null) {
      spent.add(refreshToken);
      await new Promise<void>((resolve) => {
        waiting.push(resolve);
      });
    }

    issued += 1;

    return Response.json({
      access_token: `access.ada.${issued}`,
      token_type: "Bearer",
      id_token: ID_TOKEN,
      refresh_token: `refresh.ada.${issued}`,
      expires_in: 3600,
      scope: "openid profile",
    });
  });

  return {
    grants,
    release: () => {
      for (const resolve of waiting.splice(0)) {
        resolve();
      }
    },
  };
};

const getSignedInSession = <TUser, TProfile extends string>(
  state: SessionState<TUser, TProfile>,
): AnchorSession<TUser, TProfile> => {
  if (state.status !== "signed-in") {
    throw new Error(`Expected a session, got ${state.status}.`);
  }

  return state.session;
};

const startSignedIn = async () => {
  const endpoint = answerTokenEndpoint();
  const userManager = createUserManager();

  await userManager.signinResourceOwnerCredentials({
    username: "ada",
    password: "correct horse",
  });

  const anchor = new Anchor({
    adapter: oidc({ sdk: userManager, tokens: { api: accessToken() } }),
  });

  await anchor.start();

  return { endpoint, userManager, anchor };
};

const waitForLateWork = () => new Promise((resolve) => setTimeout(resolve, 30));

test("a renewal still running when the session ends does not sign the user back in", async () => {
  const { endpoint, userManager, anchor } = await startSignedIn();
  const session = getSignedInSession(anchor.session.get());

  session.getToken("api", { forceRefresh: true }).catch(() => {});
  await expect.poll(() => endpoint.grants).toContain("refresh_token");

  await expect(session.end()).resolves.toMatchObject({ local: "completed" });
  expect(anchor.session.get()).toEqual({ status: "signed-out" });

  endpoint.release();
  await waitForLateWork();

  expect(
    {
      status: anchor.session.get().status,
      stored: await userManager.getUser(),
    },
    "the user signed out and nobody signed in since",
  ).toEqual({ status: "signed-out", stored: null });

  anchor.dispose();
});

test("a caller that aborts a renewal and asks again shares it, instead of spending the same refresh token twice", async () => {
  const { endpoint, anchor } = await startSignedIn();
  const session = getSignedInSession(anchor.session.get());
  const unmounted = new AbortController();

  session
    .getToken("api", { forceRefresh: true, signal: unmounted.signal })
    .catch(() => {});
  await expect.poll(() => endpoint.grants).toContain("refresh_token");
  unmounted.abort();

  const token = session.getToken("api", { forceRefresh: true });

  token.catch(() => {});
  await waitForLateWork();
  endpoint.release();

  await expect(
    token,
    "the user is signed in with a good refresh token, so nobody has to sign in again",
  ).resolves.toMatchObject({ kind: "access-token" });
  expect(endpoint.grants).toEqual(["password", "refresh_token"]);

  anchor.dispose();
});
