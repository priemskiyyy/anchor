import { Anchor } from "@priemskiyyy/anchor";
import type { AnchorSession, SessionState } from "@priemskiyyy/anchor";
import Auth0, { parseIdToken } from "react-native-auth0";
import { accessToken } from "src/accessToken";
import { auth0 } from "src/auth0";
import { AUTH0_DOMAIN, createFakeAuth0 } from "src/fakeAuth0.fixture";
import { beforeEach, expect, test, vi } from "vitest";

type NativeCredentials = {
  idToken: string;
  accessToken: string;
  tokenType: string;
  expiresAt: number;
  refreshToken?: string;
  scope?: string;
};

// A0Auth0, the TurboModule react-native-auth0 5.11.1 calls, over memory, answering and rejecting with the codes its NativeBridge.swift gives.
const native = vi.hoisted(() => {
  const calls: [string, ...unknown[]][] = [];

  const state: {
    configured: string | null;
    credentials: NativeCredentials | null;
    renewal: { code: string; message: string } | null;
    initialization: Promise<void>;
    keychainRefuses: boolean;
  } = {
    configured: null,
    credentials: null,
    renewal: null,
    initialization: Promise.resolve(),
    keychainRefuses: false,
  };

  const createNativeError = (code: string, message: string) =>
    Object.assign(new Error(message), { code });

  const module = {
    getBundleIdentifier: async () => "com.example.anchor",
    hasValidAuth0InstanceWithConfiguration: async (
      clientId: string,
      domain: string,
    ) => state.configured === `${clientId} ${domain}`,
    initializeAuth0WithConfiguration: async (
      clientId: string,
      domain: string,
    ) => {
      calls.push(["initializeAuth0WithConfiguration", clientId, domain]);
      await state.initialization;
      state.configured = `${clientId} ${domain}`;
    },
    hasValidCredentials: async (minTTL: number) => {
      calls.push(["hasValidCredentials", minTTL]);

      return (
        state.credentials !== null &&
        (state.credentials.refreshToken !== undefined ||
          state.credentials.expiresAt > Date.now() / 1000)
      );
    },
    getCredentials: async (
      scope: string | undefined,
      minTTL: number,
      parameters: object,
      forceRefresh: boolean,
    ) => {
      calls.push(["getCredentials", scope, minTTL, parameters, forceRefresh]);

      const credentials = state.credentials;

      if (credentials === null) {
        throw createNativeError("NO_CREDENTIALS", "No credentials were found.");
      }

      if (!forceRefresh) {
        return { ...credentials };
      }

      if (state.renewal !== null) {
        throw createNativeError(state.renewal.code, state.renewal.message);
      }

      state.credentials = {
        ...credentials,
        accessToken: `${credentials.accessToken}.renewed`,
      };

      return { ...state.credentials };
    },
    getApiCredentials: async (
      audience: string,
      scope: string | undefined,
      minTTL: number,
      parameters: object,
    ) => {
      calls.push(["getApiCredentials", audience, scope, minTTL, parameters]);

      if (state.credentials === null) {
        throw createNativeError("NO_CREDENTIALS", "No credentials were found.");
      }

      return {
        accessToken: `api.${audience}`,
        tokenType: "DPoP",
        expiresAt: 2_000_000_000,
        scope,
      };
    },
    clearApiCredentials: async (
      audience: string,
      scope: string | undefined,
    ) => {
      calls.push(["clearApiCredentials", audience, scope]);

      return true;
    },
    clearCredentials: async () => {
      calls.push(["clearCredentials"]);

      // NativeBridge.swift resolves what Auth0.swift's clear() returned: false when the keychain kept the entry.
      if (state.keychainRefuses) {
        return false;
      }

      state.credentials = null;

      return true;
    },
  };

  return { calls, state, module };
});

vi.mock("react-native", () => ({
  Platform: { OS: "ios" },
  Linking: { addEventListener: () => ({ remove: () => {} }) },
  TurboModuleRegistry: { getEnforcing: () => native.module },
}));

// Node would load the CommonJS main, which requires React Native's Flow source past the mock; the package's own ESM build keeps it replaceable.
vi.mock("react-native-auth0", () =>
  vi.importActual("react-native-auth0/lib/module/index.js"),
);

const DOMAIN = "anchor-demo.us.auth0.com";

const API = "https://api.example.com";

const encodeSegment = (value: object) =>
  Buffer.from(JSON.stringify(value)).toString("base64url");

const createIdToken = (claims: object) =>
  [
    encodeSegment({ alg: "RS256", typ: "JWT" }),
    encodeSegment(claims),
    "signature",
  ].join(".");

const storeLogin = (sub: string) => {
  native.state.credentials = {
    idToken: createIdToken({
      iss: `https://${DOMAIN}/`,
      aud: "anchor-client",
      sub,
      sid: "sid_1",
      org_id: "org_acme",
      iat: 1_700_000_000,
      exp: 2_000_000_000,
      name: "Ada Lovelace",
      email: "ada@example.com",
      email_verified: true,
    }),
    accessToken: `access.${sub}`,
    tokenType: "DPoP",
    expiresAt: 2_000_000_000,
    refreshToken: `refresh.${sub}`,
  };
};

const createAnchor = (clientId: string) => {
  const client = new Auth0({ domain: DOMAIN, clientId });

  const anchor = new Anchor({
    adapter: auth0({
      sdk: client,
      domain: DOMAIN,
      parseIdToken,
      tokens: {
        api: accessToken({ audience: API, scope: "read:projects" }),
        login: accessToken(),
      },
    }),
  });

  return { client, anchor };
};

const getSignedInSession = <TUser, TProfile extends string>(
  state: SessionState<TUser, TProfile>,
): AnchorSession<TUser, TProfile> => {
  if (state.status !== "signed-in") {
    throw new Error(`Expected a session, got ${state.status}.`);
  }

  return state.session;
};

beforeEach(() => {
  native.calls.length = 0;
  native.state.credentials = null;
  native.state.renewal = null;
  native.state.keychainRefuses = false;
  native.state.initialization = Promise.resolve();
});

const createFakeAnchor = () => {
  const fake = createFakeAuth0();

  const anchor = new Anchor({
    adapter: auth0({
      sdk: fake.sdk,
      domain: AUTH0_DOMAIN,
      parseIdToken: fake.parseIdToken,
      tokens: { api: accessToken({ audience: API, scope: "read:projects" }) },
    }),
  });

  return { fake, anchor };
};

test("a login the keychain refused to delete is not answered as ended", async () => {
  storeLogin("auth0|ada");
  native.state.keychainRefuses = true;

  const { client, anchor } = createAnchor("anchor-client-keychain");

  await anchor.start();

  const result = await getSignedInSession(anchor.session.get())
    .end()
    .catch((error: unknown) => error);

  await expect(client.credentialsManager.hasValidCredentials()).resolves.toBe(
    true,
  );
  await anchor.sync();

  const afterSync = anchor.session.get().status;

  anchor.dispose();

  expect(afterSync).toBe("signed-in");
  expect(
    result,
    "react-native-auth0 resolved false, so nothing proved that the login left the device",
  ).not.toMatchObject({ local: "completed" });
});

test("another impersonator of the same user is another session", async () => {
  const { fake, anchor } = createFakeAnchor();

  fake.login("auth0|ada", { impersonatedBy: "auth0|support_1" });
  await anchor.start();

  const first = getSignedInSession(anchor.session.get());

  fake.login("auth0|ada", { impersonatedBy: "auth0|support_2" });
  await anchor.sync();

  const second = getSignedInSession(anchor.session.get());

  anchor.dispose();

  expect(first.impersonated).toBe(true);
  expect(
    second.key,
    "the security context names the impersonator, so a change of it replaces the session",
  ).not.toBe(first.key);
});

test("an exchange in flight when the session ends leaves none of its API credentials on the device", async () => {
  const { fake, anchor } = createFakeAnchor();

  fake.login("auth0|ada");
  await anchor.start();

  const session = getSignedInSession(anchor.session.get());
  const release = fake.holdNextExchange();
  const token = session.getToken("api");

  token.catch(() => {});
  await expect
    .poll(() => fake.calls)
    .toContainEqual(["getApiCredentials", API, "read:projects"]);

  const ending = session.end();

  // An end that waits for the exchange is as good as one that clears what it left.
  setTimeout(release, 20);
  await expect(ending).resolves.toMatchObject({ local: "completed" });
  await new Promise((resolve) => {
    setTimeout(resolve, 60);
  });
  anchor.dispose();

  expect(
    fake.apiCredentials(),
    "ending clears the API credentials of every audience, and the late exchange stored the ended login's again",
  ).toEqual([]);
});
