import { OktaAuth } from "@okta/okta-auth-js";
import type { OktaAuthOptions } from "@okta/okta-auth-js";
import { Anchor } from "@priemskiyyy/anchor";
import type { AnchorSession, SessionState } from "@priemskiyyy/anchor";
import { accessToken } from "src/accessToken";
import { okta } from "src/okta";
import { afterEach, expect, test, vi } from "vitest";

const ISSUER = "https://anchor.okta.com/oauth2/default";

const SCOPES = ["openid", "profile", "email", "offline_access"];

const encodeSegment = (value: object) =>
  Buffer.from(JSON.stringify(value)).toString("base64url");

const createJwt = (claims: object) =>
  [
    encodeSegment({ alg: "RS256", kid: "anchor" }),
    encodeSegment(claims),
    "signature",
  ].join(".");

const getClaims = (lifetime = 3600) => {
  const issuedAt = Math.floor(Date.now() / 1000);

  return {
    iss: ISSUER,
    aud: "anchor-client",
    sub: "00u_ada",
    sid: "idx_1",
    iat: issuedAt,
    exp: issuedAt + lifetime,
    name: "Ada Lovelace",
  };
};

const createTokens = (lifetime = 3600) => {
  const claims = getClaims(lifetime);
  const authorizeUrl = `${ISSUER}/v1/authorize`;

  return {
    idToken: {
      idToken: createJwt(claims),
      claims,
      expiresAt: claims.exp,
      scopes: SCOPES,
      authorizeUrl,
      issuer: ISSUER,
      clientId: "anchor-client",
    },
    accessToken: {
      accessToken: createJwt({ iss: ISSUER, sub: "00u_ada", jti: "at_0" }),
      tokenType: "Bearer",
      expiresAt: claims.exp,
      scopes: SCOPES,
      authorizeUrl,
      userinfoUrl: `${ISSUER}/v1/userinfo`,
    },
    refreshToken: {
      refreshToken: "refresh_0",
      expiresAt: claims.exp + 86_400,
      scopes: SCOPES,
      authorizeUrl,
      tokenUrl: `${ISSUER}/v1/token`,
      issuer: ISSUER,
    },
  };
};

// Okta's endpoints are answered in-process; `offline` fails every request as a lost network does, and `hold` keeps a grant waiting.
const answerOkta = () => {
  const network: {
    requests: string[];
    revoked: string[];
    offline: boolean;
    hold: Promise<void> | null;
  } = { requests: [], revoked: [], offline: false, hold: null };

  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = String(input);
    const body = new URLSearchParams(String(init?.body));

    network.requests.push(url.slice(ISSUER.length));
    network.revoked.push(
      ...(url.endsWith("/v1/revoke") ? [body.get("token") ?? ""] : []),
    );

    if (network.offline) {
      // A round trip of its own, so that a loop leaves the event loop alive to be counted.
      await new Promise((resolve) => setTimeout(resolve, 1));

      throw new TypeError("Failed to fetch");
    }

    if (url.endsWith("/.well-known/openid-configuration")) {
      return Response.json({ issuer: ISSUER });
    }

    if (url.endsWith("/v1/revoke")) {
      return new Response(null, { status: 200 });
    }

    if (body.get("grant_type") === "refresh_token" && network.hold !== null) {
      await network.hold;
    }

    return Response.json({
      token_type: "Bearer",
      expires_in: 3600,
      scope: SCOPES.join(" "),
      access_token: createJwt({ iss: ISSUER, sub: "00u_ada", jti: "at_1" }),
      id_token: createJwt(getClaims()),
      refresh_token: "refresh_1",
    });
  });

  return network;
};

const createOktaAuth = (options: Partial<OktaAuthOptions> = {}) =>
  new OktaAuth({
    issuer: ISSUER,
    clientId: "anchor-client",
    redirectUri: "https://app.example.com/callback",
    postLogoutRedirectUri: "https://app.example.com/goodbye",
    tokenManager: { storage: "memory" },
    ignoreSignature: true,
    ...options,
  });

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
});

test("an offline start with expired tokens and a valid refresh token is signed in by a sync once the network is back", async () => {
  const network = answerOkta();
  const oktaAuth = createOktaAuth();

  // Setting expired tokens starts to renew them, so the network is gone before that.
  network.offline = true;
  oktaAuth.tokenManager.setTokens(createTokens(-60));

  const anchor = new Anchor({ adapter: okta({ sdk: oktaAuth }) });

  await anchor.start();
  expect(anchor.session.get().status).toBe("unavailable");

  network.offline = false;
  await anchor.sync().catch(() => {});

  expect(
    anchor.session.get().status,
    "Okta still holds the refresh token and answers again, so a retry must find the session",
  ).toBe("signed-in");

  anchor.dispose();
});

test("a session whose tokens expired offline mints again once the network is back", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });

  const network = answerOkta();
  const oktaAuth = createOktaAuth();

  oktaAuth.tokenManager.setTokens(createTokens());

  const anchor = new Anchor({
    adapter: okta({ sdk: oktaAuth, tokens: { api: accessToken() } }),
  });

  await anchor.start();

  const session = getSignedInSession(anchor.session.get());

  network.offline = true;
  vi.setSystemTime(Date.now() + 3_700_000);
  await anchor.sync().catch(() => {});
  network.offline = false;

  await expect(
    session.getToken("api"),
    "the session is still published as signed in and its refresh token is valid",
  ).resolves.toMatchObject({ kind: "access-token" });

  anchor.dispose();
});

test("ending a session whose tokens expired offline ends it once the network is back", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });

  const network = answerOkta();
  const oktaAuth = createOktaAuth();

  oktaAuth.tokenManager.setTokens(createTokens());

  const anchor = new Anchor({ adapter: okta({ sdk: oktaAuth }) });

  await anchor.start();

  const session = getSignedInSession(anchor.session.get());

  network.offline = true;
  vi.setSystemTime(Date.now() + 3_700_000);
  await anchor.sync().catch(() => {});
  network.offline = false;

  await session.end();
  await anchor.sync().catch(() => {});

  expect(
    {
      status: anchor.session.get().status,
      refreshToken: oktaAuth.tokenManager.getTokensSync().refreshToken,
    },
    "a signed-in session the user ended must not stay signed in with its refresh token kept",
  ).toEqual({ status: "signed-out", refreshToken: undefined });

  anchor.dispose();
});

test("ending while a renewal runs revokes the refresh token that renewal brought too, and stays signed out", async () => {
  const network = answerOkta();
  const oktaAuth = createOktaAuth();

  let release = () => {};

  oktaAuth.tokenManager.setTokens(createTokens());

  const anchor = new Anchor({
    adapter: okta({ sdk: oktaAuth, tokens: { api: accessToken() } }),
  });

  await anchor.start();

  const session = getSignedInSession(anchor.session.get());

  network.hold = new Promise((resolve) => {
    release = resolve;
  });

  const token = session.getToken("api", { forceRefresh: true });

  token.catch(() => {});
  await expect.poll(() => network.requests).toContain("/v1/token");

  const ended = session.end();

  release();
  await ended;
  await new Promise((resolve) => setTimeout(resolve, 50));

  expect(
    anchor.session.get().status,
    "the user signed out and nobody signed in since",
  ).toBe("signed-out");
  expect(
    network.revoked,
    "okta-auth-js runs the revocation after the renewal, whose refresh token is the one still valid at Okta",
  ).toContain("refresh_1");

  anchor.dispose();
});

test("a transformAuthState that refuses valid tokens signs the session out, with a refresh token held too", async () => {
  answerOkta();

  const rule = { sso: true };

  const oktaAuth = createOktaAuth({
    transformAuthState: async (_sdk, authState) => ({
      ...authState,
      isAuthenticated: authState.isAuthenticated === true && rule.sso,
    }),
  });

  oktaAuth.tokenManager.setTokens(createTokens());

  const anchor = new Anchor({ adapter: okta({ sdk: oktaAuth }) });

  await anchor.start();
  expect(anchor.session.get().status).toBe("signed-in");

  rule.sso = false;
  await anchor.sync().catch(() => {});

  expect(
    anchor.session.get().status,
    "Anchor follows okta-auth-js's own isAuthenticated, which passes through transformAuthState",
  ).toBe("signed-out");

  anchor.dispose();
});

test("a transformAuthState whose request keeps failing is asked a bounded number of times, not in an endless loop", async () => {
  const network = answerOkta();

  // okta-auth-js's own README example: a valid Okta session is required on top of the tokens.
  const oktaAuth = createOktaAuth({
    transformAuthState: async (sdk, authState) => {
      if (authState.isAuthenticated !== true) {
        return authState;
      }

      const user = await sdk.token.getUserInfo();

      return { ...authState, isAuthenticated: user !== undefined };
    },
  });

  oktaAuth.tokenManager.setTokens(createTokens());
  await oktaAuth.authStateManager.updateAuthState();
  network.offline = true;
  network.requests.length = 0;

  const anchor = new Anchor({ adapter: okta({ sdk: oktaAuth }) });

  await anchor.start();
  await new Promise((resolve) => setTimeout(resolve, 200));
  anchor.dispose();

  const requests = network.requests.filter((path) =>
    path.endsWith("/v1/userinfo"),
  );

  expect(
    requests.length,
    "one start with nobody asking again must not keep requesting while the server is down",
  ).toBeLessThan(5);
});

test("a session whose tokens expired offline asks a dead server a few times for each read, and never by itself", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });

  const network = answerOkta();
  const oktaAuth = createOktaAuth();

  oktaAuth.tokenManager.setTokens(createTokens());

  const anchor = new Anchor({ adapter: okta({ sdk: oktaAuth }) });

  await anchor.start();
  network.offline = true;
  vi.setSystemTime(Date.now() + 3_700_000);
  await anchor.sync().catch(() => {});
  await new Promise((resolve) => setTimeout(resolve, 100));
  network.requests.length = 0;

  for (let turn = 0; turn < 10; turn += 1) {
    await anchor.sync().catch(() => {});
  }

  await new Promise((resolve) => setTimeout(resolve, 100));

  expect(network.requests.length).toBeLessThanOrEqual(10);
  expect(anchor.session.get().status).toBe("signed-in");

  anchor.dispose();
});

test("with autoRenew false a read renews nothing, also after the tokens are gone, and a token still does", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });

  const network = answerOkta();

  const oktaAuth = createOktaAuth({
    tokenManager: { storage: "memory", autoRenew: false, autoRemove: true },
  });

  oktaAuth.tokenManager.setTokens(createTokens());

  const anchor = new Anchor({
    adapter: okta({ sdk: oktaAuth, tokens: { api: accessToken() } }),
  });

  await anchor.start();

  const session = getSignedInSession(anchor.session.get());

  vi.setSystemTime(Date.now() + 3_700_000);
  await anchor.sync().catch(() => {});
  await anchor.sync().catch(() => {});

  expect(network.requests).toEqual([]);
  await expect(session.getToken("api")).resolves.toMatchObject({
    kind: "access-token",
  });

  anchor.dispose();
});
