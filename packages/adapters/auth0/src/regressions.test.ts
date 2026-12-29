// @vitest-environment jsdom
import { Auth0Client } from "@auth0/auth0-spa-js";
import { Anchor } from "@priemskiyyy/anchor";
import type { AnchorSession, SessionState } from "@priemskiyyy/anchor";
import { accessToken } from "src/accessToken";
import { auth0 } from "src/auth0";
import { afterEach, expect, test, vi } from "vitest";

const DOMAIN = "anchor-demo.us.auth0.com";

const API = "https://api.example.com";

type Claims = { sub: string; sid?: string; act?: { sub: string } };

type Grant = (parameters: URLSearchParams) => Promise<Response>;

const encodeSegment = (value: object) =>
  Buffer.from(JSON.stringify(value)).toString("base64url");

const createIdToken = (claims: Claims) => {
  const issuedAt = Math.floor(Date.now() / 1000);

  return [
    encodeSegment({ alg: "RS256", typ: "JWT" }),
    encodeSegment({
      iss: `https://${DOMAIN}/`,
      aud: "anchor-client",
      iat: issuedAt,
      exp: issuedAt + 3600,
      jti: `id.${issued}`,
      ...claims,
    }),
    "signature",
  ].join(".");
};

let issued = 0;

const grantTokens = (claims: Claims) => {
  issued += 1;

  return Response.json({
    access_token: `access.${claims.act?.sub ?? claims.sub}.${issued}`,
    refresh_token: `refresh.${issued}`,
    id_token: createIdToken(claims),
    token_type: "Bearer",
    expires_in: 3600,
  });
};

// The token endpoint is answered in-process, so the real client runs every grant without a tenant.
const serveTokenEndpoint = () => {
  const endpoint: { grant: Grant } = {
    grant: async () =>
      Response.json({ error: "server_error" }, { status: 500 }),
  };

  vi.spyOn(globalThis, "fetch").mockImplementation(async (_input, init) =>
    endpoint.grant(new URLSearchParams(String(init?.body))),
  );

  return endpoint;
};

const createClient = (useRefreshTokens: boolean) =>
  new Auth0Client({
    domain: DOMAIN,
    clientId: "anchor-client",
    cacheLocation: "localstorage",
    useRefreshTokens,
    useFormData: true,
    authorizationParams: { audience: API },
  });

const login = (client: Auth0Client) =>
  client.loginWithCustomTokenExchange({
    subject_token: "made-up-subject-token",
    subject_token_type: "urn:example:legacy-session",
  });

const createAnchor = (client: Auth0Client) =>
  new Anchor({
    adapter: auth0({
      sdk: client,
      tokens: { api: accessToken({ audience: API }) },
    }),
  });

const getSignedInSession = <TUser, TProfile extends string>(
  state: SessionState<TUser, TProfile>,
): AnchorSession<TUser, TProfile> => {
  if (state.status !== "signed-in") {
    throw new Error(`Expected a session, got ${state.status}.`);
  }

  return state.session;
};

const wait = (milliseconds: number) =>
  new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  document.body.replaceChildren();
});

test("a silent login Auth0 refuses, after which auth0-spa-js signs itself out, does not leave the session shown as signed in", async () => {
  const endpoint = serveTokenEndpoint();

  endpoint.grant = async () => grantTokens({ sub: "auth0|ada", sid: "sid_1" });

  const client = createClient(false);

  await login(client);

  const anchor = createAnchor(client);

  await anchor.start();

  const session = getSignedInSession(anchor.session.get());

  const refused = session
    .getToken("api", { forceRefresh: true })
    .catch((error: unknown) => error);

  await expect.poll(() => document.querySelector("iframe")).not.toBe(null);

  // The client takes its iframe away in a timer it starts at the answer. The test runs that timer itself, or it fires when the page of this file is gone.
  vi.useFakeTimers({ toFake: ["setTimeout"] });
  window.dispatchEvent(
    new MessageEvent("message", {
      origin: `https://${DOMAIN}`,
      data: {
        type: "authorization_response",
        response: {
          error: "login_required",
          error_description: "Login required",
        },
      },
    }),
  );
  vi.runAllTimers();
  vi.useRealTimers();
  expect(document.querySelector("iframe")).toBe(null);

  await expect(refused).resolves.toMatchObject({
    code: "INTERACTION_REQUIRED",
  });
  await expect(client.isAuthenticated()).resolves.toBe(false);
  await wait(50);

  const { status } = anchor.session.get();

  anchor.dispose();

  expect(
    status,
    "the client dropped the session inside the adapter's own getTokenSilently(), which no caller can know to sync after",
  ).toBe("signed-out");
});

test("a refresh Auth0 refuses because the user is blocked, after which auth0-spa-js signs itself out, does not leave the session shown as signed in", async () => {
  const endpoint = serveTokenEndpoint();

  endpoint.grant = async () => grantTokens({ sub: "auth0|ada", sid: "sid_1" });

  const client = createClient(true);

  await login(client);

  const anchor = createAnchor(client);

  await anchor.start();
  endpoint.grant = async () =>
    Response.json(
      { error: "invalid_grant", error_description: "user is blocked" },
      { status: 403 },
    );

  await expect(
    getSignedInSession(anchor.session.get()).getToken("api", {
      forceRefresh: true,
    }),
  ).rejects.toMatchObject({ code: "TOKEN_FAILED" });
  await expect(client.isAuthenticated()).resolves.toBe(false);
  await wait(50);

  const { status } = anchor.session.get();

  anchor.dispose();

  expect(
    status,
    "the client signed the blocked user out, so the application may not go on showing them",
  ).toBe("signed-out");
});

test("a refresh in flight when the session ends does not bring it back into the client", async () => {
  const endpoint = serveTokenEndpoint();

  endpoint.grant = async () => grantTokens({ sub: "auth0|ada", sid: "sid_1" });

  const client = createClient(true);

  await login(client);

  const anchor = createAnchor(client);

  await anchor.start();

  const session = getSignedInSession(anchor.session.get());

  let release = () => {};

  const answered = new Promise<void>((resolve) => {
    release = resolve;
  });

  const requested = new Promise<void>((resolve) => {
    endpoint.grant = async () => {
      resolve();
      await answered;

      return grantTokens({ sub: "auth0|ada", sid: "sid_1" });
    };
  });

  const token = session.getToken("api", { forceRefresh: true });

  token.catch(() => {});
  await requested;

  const ending = session.end();

  // An end that waits for the refresh is as good as one that clears what it left.
  setTimeout(release, 50);
  await expect(ending).resolves.toMatchObject({ local: "completed" });
  await expect(token).rejects.toMatchObject({ code: "SESSION_CHANGED" });
  await wait(100);
  await anchor.sync();

  const { status } = anchor.session.get();

  anchor.dispose();

  expect(
    status,
    "the late refresh saved the ended session's ID token again, and any sync() or page load answers it",
  ).toBe("signed-out");
});

// Ada's refresh hangs, she signs out, and somebody signs in on the same page before Auth0 has answered it.
const playLateRefresh = async (
  next: Claims,
  { isRefused = false, isEndedAgain = false } = {},
) => {
  const endpoint = serveTokenEndpoint();

  endpoint.grant = async () => grantTokens({ sub: "auth0|ada", sid: "sid_1" });

  const client = createClient(true);

  await login(client);

  const anchor = createAnchor(client);

  await anchor.start();

  let release = () => {};

  const answered = new Promise<void>((resolve) => {
    release = resolve;
  });

  const requested = new Promise<void>((resolve) => {
    endpoint.grant = async () => {
      resolve();
      await answered;

      return isRefused
        ? Response.json({ error: "invalid_grant" }, { status: 403 })
        : grantTokens({ sub: "auth0|ada", sid: "sid_1" });
    };
  });

  const session = getSignedInSession(anchor.session.get());

  session.getToken("api", { forceRefresh: true }).catch(() => {});
  await requested;
  await session.end();

  endpoint.grant = async () => grantTokens(next);
  await login(client);
  await anchor.sync();

  const current = getSignedInSession(anchor.session.get());
  const { subject } = current.principal;

  if (isEndedAgain) {
    await current.end();
  }

  release();
  await wait(100);

  const state = anchor.session.get();
  const isAuthenticated = await client.isAuthenticated();

  anchor.dispose();

  return { subject, state, isAuthenticated };
};

test.each(["sid_1", "sid_2"])(
  "the same user, who signed in again with %s while a refresh of the ended session still ran, stays signed in",
  async (sid) => {
    const { subject, state, isAuthenticated } = await playLateRefresh({
      sub: "auth0|ada",
      sid,
    });

    expect(subject).toBe("auth0|ada");
    expect(getSignedInSession(state).principal.subject).toBe("auth0|ada");
    expect(isAuthenticated).toBe(true);
  },
);

test.each(["sid_1", "sid_2"])(
  "the same user, who signed in again with %s and signed out again before the refresh of the first session ended, stays signed out",
  async (sid) => {
    const { state, isAuthenticated } = await playLateRefresh(
      { sub: "auth0|ada", sid },
      { isEndedAgain: true },
    );

    expect({ status: state.status, isAuthenticated }).toEqual({
      status: "signed-out",
      isAuthenticated: false,
    });
  },
);

test.each([
  { sub: "auth0|ada", sid: "sid_1" },
  { sub: "auth0|ada", sid: "sid_2" },
  { sub: "auth0|grace", sid: "sid_2" },
])(
  "$sub, who signed in with $sid before the refresh of the ended session was refused, stays signed in",
  async (next) => {
    const { state, isAuthenticated } = await playLateRefresh(next, {
      isRefused: true,
    });

    expect(getSignedInSession(state).principal.subject).toBe(next.sub);
    expect(isAuthenticated).toBe(true);
  },
);

test("another user, whose login a refresh of the ended session replaced in the client, is not shown any longer", async () => {
  const { subject, state, isAuthenticated } = await playLateRefresh({
    sub: "auth0|grace",
    sid: "sid_2",
  });

  expect(subject).toBe("auth0|grace");
  expect(
    { status: state.status, isAuthenticated },
    "the client holds nobody, and never the user who signed out",
  ).toEqual({ status: "signed-out", isAuthenticated: false });
});

test("another impersonator of the same user is another session", async () => {
  const endpoint = serveTokenEndpoint();

  endpoint.grant = async () =>
    grantTokens({ sub: "auth0|ada", act: { sub: "auth0|support_1" } });

  const client = createClient(false);

  await login(client);

  const anchor = createAnchor(client);

  await anchor.start();

  const first = getSignedInSession(anchor.session.get());

  endpoint.grant = async () =>
    grantTokens({ sub: "auth0|ada", act: { sub: "auth0|support_2" } });
  await login(client);

  const token = await first.getToken("api").catch((error: unknown) => error);

  await anchor.sync();

  const second = getSignedInSession(anchor.session.get());

  anchor.dispose();

  expect(first.impersonated).toBe(true);
  expect(
    second.key,
    "the security context names the impersonator, so a change of it replaces the session",
  ).not.toBe(first.key);
  expect(token).toMatchObject({ code: "SESSION_CHANGED" });
});
