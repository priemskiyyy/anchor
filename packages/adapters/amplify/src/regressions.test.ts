import { Anchor } from "@priemskiyyy/anchor";
import { Amplify } from "aws-amplify";
import * as auth from "aws-amplify/auth";
import { cognitoUserPoolsTokenProvider } from "aws-amplify/auth/cognito";
import { defaultStorage, Hub } from "aws-amplify/utils";
import { accessToken } from "src/accessToken";
import { amplify } from "src/amplify";
import { createFakeAmplifyAuth } from "src/fakeAmplifyAuth.fixture";
import { afterEach, expect, test, vi } from "vitest";

const USER_POOL_ID = "us-east-1_AnchorPool";

const CLIENT_ID = "anchorclient123";

const JSON_HEADERS = { "content-type": "application/x-amz-json-1.1" };

const FAILURE_EVENTS_BEFORE_DISPOSE = 12;

const encodeSegment = (value: object) =>
  Buffer.from(JSON.stringify(value)).toString("base64url");

const createJwt = (claims: object) =>
  [
    encodeSegment({ alg: "RS256", kid: "anchor" }),
    encodeSegment(claims),
    "signature",
  ].join(".");

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const configure = () =>
  Amplify.configure({
    Auth: {
      Cognito: { userPoolId: USER_POOL_ID, userPoolClientId: CLIENT_ID },
    },
  });

const signInWithPassword = () =>
  auth.signIn({
    username: "ada",
    password: "correct horse battery staple",
    options: { authFlowType: "USER_PASSWORD_AUTH" },
  });

// Cognito signs in with tokens that live five minutes, and answers a refresh as the test says.
const answerCognito = (refresh: () => Response) => {
  const calls: string[] = [];

  vi.spyOn(globalThis, "fetch").mockImplementation(async (_input, init) => {
    const operation = (
      new Headers(init?.headers).get("x-amz-target") ?? ""
    ).replace("AWSCognitoIdentityProviderService.", "");

    calls.push(operation);

    if (operation === "RevokeToken") {
      return new Response("{}", { status: 200, headers: JSON_HEADERS });
    }

    if (operation === "GetTokensFromRefreshToken") {
      return refresh();
    }

    const issuedAt = Math.floor(Date.now() / 1000);

    const claims = {
      iss: `https://cognito-idp.us-east-1.amazonaws.com/${USER_POOL_ID}`,
      sub: "7c1f-ada",
      origin_jti: "origin-1",
      auth_time: issuedAt,
      iat: issuedAt,
      exp: issuedAt + 300,
    };

    return new Response(
      JSON.stringify({
        AuthenticationResult: {
          AccessToken: createJwt({
            ...claims,
            token_use: "access",
            client_id: CLIENT_ID,
            username: "ada",
          }),
          IdToken: createJwt({
            ...claims,
            token_use: "id",
            aud: CLIENT_ID,
            "cognito:username": "ada",
          }),
          RefreshToken: "refresh-1",
          ExpiresIn: 300,
          TokenType: "Bearer",
        },
        ChallengeParameters: {},
      }),
      { status: 200, headers: JSON_HEADERS },
    );
  });

  return calls;
};

test("one read of an expired session refreshes once while Cognito cannot be reached, instead of reading again for the failure the read itself caused", async () => {
  const fake = createFakeAmplifyAuth();

  const anchor = new Anchor({
    adapter: amplify({ sdk: fake.sdk, tokens: { api: accessToken() } }),
  });

  const failed: string[] = [];

  fake.signIn("ada");
  fake.expire();
  fake.failures.refresh = Object.assign(
    new Error("A network error has occurred."),
    { name: "NetworkError" },
  );

  fake.sdk.hub.listen("auth", ({ payload }) => {
    failed.push(payload.event);

    // Without this the loop runs on microtasks alone and the test never ends.
    if (failed.length !== FAILURE_EVENTS_BEFORE_DISPOSE) {
      return;
    }

    anchor.dispose();
  });

  await anchor.start();
  await new Promise((resolve) => setTimeout(resolve, 20));

  expect(
    failed.length,
    "a read's own tokenRefresh_failure must not ask for another read, or a dead server is asked for ever",
  ).toBeLessThanOrEqual(2);
});

test("the real Amplify offline with an expired stored session is asked to refresh for one read, not for ever", async () => {
  vi.useFakeTimers();
  configure();

  const calls = answerCognito(() => {
    throw new TypeError("Failed to fetch");
  });

  await auth.signOut({ global: false });
  await signInWithPassword();

  await vi.advanceTimersByTimeAsync(3_600_000);
  calls.length = 0;

  const anchor = new Anchor({
    adapter: amplify({
      sdk: { auth, hub: Hub },
      tokens: { api: accessToken() },
    }),
  });

  const started = anchor.start();

  await vi.advanceTimersByTimeAsync(60_000);
  await started;

  const requests = calls.length;

  anchor.dispose();
  await vi.advanceTimersByTimeAsync(10_000);

  // Amplify's own retry sends three requests for one refresh.
  expect(
    requests,
    "nobody asked again: a minute offline must cost the first read's refresh and at most one more",
  ).toBeLessThanOrEqual(6);
});

test("the real Amplify with an expired session it cannot refresh, from the hosted UI's implicit grant, is read once and leaves the event loop alone", async () => {
  vi.useFakeTimers();
  configure();
  answerCognito(() => {
    throw new TypeError("Failed to fetch");
  });

  await auth.signOut({ global: false });

  const issuedAt = Math.floor(Date.now() / 1000) - 7_200;

  const claims = {
    iss: `https://cognito-idp.us-east-1.amazonaws.com/${USER_POOL_ID}`,
    sub: "7c1f-ada",
    iat: issuedAt,
    exp: issuedAt + 3_600,
  };

  const storage = new Map<string, string>();
  const prefix = `CognitoIdentityServiceProvider.${CLIENT_ID}`;

  storage.set(`${prefix}.LastAuthUser`, "ada");
  storage.set(`${prefix}.ada.accessToken`, createJwt(claims));
  storage.set(`${prefix}.ada.idToken`, createJwt(claims));
  cognitoUserPoolsTokenProvider.setKeyValueStorage({
    getItem: async (key) => storage.get(key) ?? null,
    setItem: async (key, value) => {
      storage.set(key, value);
    },
    removeItem: async (key) => {
      storage.delete(key);
    },
    clear: async () => storage.clear(),
  });

  const anchor = new Anchor({
    adapter: amplify({ sdk: { auth, hub: Hub } }),
  });

  const events: string[] = [];

  const stop = Hub.listen("auth", ({ payload }) => {
    events.push(payload.event);

    if (events.length !== FAILURE_EVENTS_BEFORE_DISPOSE) {
      return;
    }

    anchor.dispose();
  });

  await anchor.start();
  await vi.advanceTimersByTimeAsync(1);
  stop();

  expect(
    events.length,
    "an implicit grant has no refresh token, so every read fails without a request: a read per failure never yields to the event loop and freezes the page",
  ).toBeLessThanOrEqual(2);
});

const startSignedIn = async () => {
  const anchor = new Anchor({
    adapter: amplify({ sdk: { auth, hub: Hub } }),
  });

  await anchor.start();

  const state = anchor.session.get();

  if (state.status !== "signed-in") {
    throw new Error(`Expected a session, got ${state.status}.`);
  }

  return { anchor, session: state.session };
};

test("the real Amplify cannot end an expired session offline, because it has to refresh the tokens to say whose they are, and its own signOut() can", async () => {
  vi.useFakeTimers();
  configure();
  answerCognito(() => {
    throw new TypeError("Failed to fetch");
  });
  await signInWithPassword();

  const { anchor, session } = await startSignedIn();

  await vi.advanceTimersByTimeAsync(3_600_000);

  const rejection = expect(session.end()).rejects.toMatchObject({
    code: "END_FAILED",
    cause: { name: "NetworkError" },
  });

  await vi.advanceTimersByTimeAsync(9_000);
  await rejection;

  expect(anchor.session.get()).toMatchObject({
    status: "signed-in",
    session: { key: session.key },
  });

  await anchor.native.auth.signOut({ global: false });

  expect(anchor.session.get()).toEqual({ status: "signed-out" });

  anchor.dispose();
});

test("the real Amplify throws for a logout page it may not open after it signed this device out, so the ending is complete here", async () => {
  Amplify.configure({
    Auth: {
      Cognito: {
        userPoolId: USER_POOL_ID,
        userPoolClientId: CLIENT_ID,
        loginWith: {
          oauth: {
            domain: "anchor.auth.us-east-1.amazoncognito.com",
            scopes: ["openid"],
            redirectSignIn: ["https://elsewhere.example.com/"],
            redirectSignOut: ["https://elsewhere.example.com/"],
            responseType: "code",
          },
        },
      },
    },
  });
  answerCognito(() => new Response("{}", { status: 200 }));
  await signInWithPassword();
  await defaultStorage.setItem(
    `CognitoIdentityServiceProvider.${CLIENT_ID}.oauthSignIn`,
    "true,false",
  );
  vi.stubGlobal("window", {
    location: {
      origin: "https://app.example.com",
      hostname: "app.example.com",
      pathname: "/",
    },
  });

  const { anchor, session } = await startSignedIn();

  await expect(session.end()).resolves.toEqual({
    local: "completed",
    remote: "unknown",
    navigation: null,
  });
  await expect(auth.getCurrentUser()).rejects.toMatchObject({
    name: "UserUnAuthenticatedException",
  });
  expect(anchor.session.get()).toEqual({ status: "signed-out" });

  anchor.dispose();
});

test("the real Amplify throws for credentials it could not clear without saying signedOut, and holds nobody any more, so the ending is complete here", async () => {
  configure();
  answerCognito(() => new Response("{}", { status: 200 }));
  await signInWithPassword();
  Amplify.configure(Amplify.getConfig(), {
    Auth: {
      tokenProvider: cognitoUserPoolsTokenProvider,
      credentialsProvider: {
        getCredentialsAndIdentityId: async () => undefined,
        clearCredentialsAndIdentityId: async () => {
          throw new Error("The keychain is locked.");
        },
      },
    },
  });

  const events: string[] = [];

  const stop = Hub.listen("auth", ({ payload }) => {
    events.push(payload.event);
  });

  const { anchor, session } = await startSignedIn();

  await expect(session.end()).resolves.toEqual({
    local: "completed",
    remote: "unknown",
    navigation: null,
  });
  stop();

  expect(events).not.toContain("signedOut");
  expect(anchor.session.get()).toEqual({ status: "signed-out" });

  anchor.dispose();
});
