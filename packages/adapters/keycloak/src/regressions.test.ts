// @vitest-environment jsdom
import { Anchor } from "@priemskiyyy/anchor";
import type { AnchorSession, SessionState } from "@priemskiyyy/anchor";
import Keycloak from "keycloak-js";
import { accessToken } from "src/accessToken";
import { keycloak } from "src/keycloak";
import { expect, test, vi } from "vitest";

const SERVER = "https://sso.example.com";

const encodeSegment = (value: object) =>
  Buffer.from(JSON.stringify(value)).toString("base64url");

const createToken = (claims: object) =>
  [encodeSegment({ alg: "none", typ: "JWT" }), encodeSegment(claims), ""].join(
    ".",
  );

const issueTokens = (serial: number) => {
  const issuedAt = Math.floor(Date.now() / 1000);

  const claims = {
    iss: `${SERVER}/realms/anchor`,
    sub: "ada",
    sid: "sid_1",
    azp: "anchor-client",
    iat: issuedAt,
    exp: issuedAt + 300,
  };

  return {
    access_token: createToken({ ...claims, typ: "Bearer", jti: `a${serial}` }),
    refresh_token: createToken({
      ...claims,
      typ: "Refresh",
      jti: `r${serial}`,
    }),
    id_token: createToken({ ...claims, typ: "ID", jti: `i${serial}` }),
    token_type: "Bearer",
    expires_in: 300,
  };
};

// The token endpoint is answered in-process: offline, refusing the stored refresh token, or once `hold` settles.
const answerTokenEndpoint = () => {
  const endpoint: {
    grants: string[];
    offline: boolean;
    refuseRefresh: boolean;
    hold: Promise<void> | null;
  } = { grants: [], offline: false, refuseRefresh: false, hold: null };

  vi.spyOn(globalThis, "fetch").mockImplementation(async (_input, init) => {
    const grant = String(
      new URLSearchParams(String(init?.body)).get("grant_type"),
    );

    endpoint.grants.push(grant);

    if (endpoint.offline) {
      throw new TypeError("Failed to fetch");
    }

    if (endpoint.refuseRefresh && grant === "refresh_token") {
      return Response.json({ error: "invalid_grant" }, { status: 400 });
    }

    if (endpoint.hold !== null) {
      await endpoint.hold;
    }

    return Response.json(issueTokens(endpoint.grants.length));
  });

  return endpoint;
};

const createInstance = () =>
  new Keycloak({ url: SERVER, realm: "anchor", clientId: "anchor-client" });

const getStoredTokens = () => {
  const { access_token, refresh_token, id_token } = issueTokens(0);

  return {
    token: access_token,
    refreshToken: refresh_token,
    idToken: id_token,
    checkLoginIframe: false,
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

const findIframe = (title: string) => {
  const iframe = document.querySelector(`iframe[title="${title}"]`);

  return iframe instanceof HTMLIFrameElement ? iframe : null;
};

// What the page inside one of keycloak-js's hidden iframes posts to its parent.
const answerIframe = async (
  title: string,
  getData: (iframe: HTMLIFrameElement) => string,
) => {
  await expect.poll(() => findIframe(title)).not.toBe(null);

  const iframe = findIframe(title);

  if (iframe === null) {
    throw new Error(`keycloak-js opened no ${title} iframe.`);
  }

  window.dispatchEvent(
    new MessageEvent("message", {
      data: getData(iframe),
      origin: location.origin,
      source: iframe.contentWindow,
    }),
  );
};

test("a refresh still running when the session ends does not sign the user back in", async () => {
  const endpoint = answerTokenEndpoint();
  const instance = createInstance();
  const initialized = instance.init(getStoredTokens());

  const anchor = new Anchor({
    adapter: keycloak({
      sdk: instance,
      initialized,
      tokens: { api: accessToken() },
    }),
  });

  await anchor.start();

  let release = () => {};

  endpoint.hold = new Promise((resolve) => {
    release = resolve;
  });

  const session = getSignedInSession(anchor.session.get());

  session.getToken("api", { forceRefresh: true }).catch(() => {});
  await expect.poll(() => endpoint.grants).toHaveLength(2);
  await expect(session.end()).resolves.toMatchObject({ local: "completed" });
  expect(anchor.session.get()).toEqual({ status: "signed-out" });

  release();
  await new Promise((resolve) => setTimeout(resolve, 30));

  expect(
    { status: anchor.session.get().status, token: instance.token },
    "the user signed out and nobody signed in since",
  ).toEqual({ status: "signed-out", token: undefined });

  anchor.dispose();
});

test("an offline start with stored tokens finds the session on a sync once the network is back", async () => {
  const endpoint = answerTokenEndpoint();

  endpoint.offline = true;

  const instance = createInstance();
  const initialized = instance.init(getStoredTokens());

  const anchor = new Anchor({
    adapter: keycloak({ sdk: instance, initialized }),
  });

  await anchor.start();
  endpoint.offline = false;
  await anchor.sync().catch(() => {});

  expect(instance.authenticated).toBe(true);
  expect(
    anchor.session.get().status,
    "keycloak-js holds the stored session, counts it authenticated and can never be initialized again",
  ).toBe("signed-in");

  anchor.dispose();
});

test("init() that drops stale stored tokens and then finds the session through check-sso is never signed out on the way", async () => {
  const endpoint = answerTokenEndpoint();

  endpoint.refuseRefresh = true;

  const instance = createInstance();

  const initialized = instance.init({
    ...getStoredTokens(),
    useNonce: false,
    onLoad: "check-sso",
    silentCheckSsoRedirectUri: `${location.origin}/silent-check-sso.html`,
  });

  const anchor = new Anchor({
    adapter: keycloak({ sdk: instance, initialized }),
  });

  const statuses: string[] = [];

  anchor.session.subscribe(() => statuses.push(anchor.session.get().status));

  const started = anchor.start();

  await answerIframe("keycloak-3p-check-iframe", () => "supported");
  await answerIframe(
    "keycloak-silent-check-sso",
    ({ src }) =>
      `${location.origin}/silent-check-sso.html#state=${new URL(src).searchParams.get("state")}&code=code_1`,
  );
  await initialized;
  await started;

  expect(anchor.session.get().status).toBe("signed-in");
  expect(
    statuses,
    "init() was still restoring the session, and a slow restore is initializing, never signed-out",
  ).toEqual(["signed-in"]);

  anchor.dispose();
});

test("init() that fails because Keycloak refused the stored tokens is signed out, not unavailable", async () => {
  const endpoint = answerTokenEndpoint();

  endpoint.refuseRefresh = true;

  const instance = createInstance();

  const initialized = instance.init({
    ...getStoredTokens(),
    useNonce: false,
    checkLoginIframe: false,
  });

  const anchor = new Anchor({
    adapter: keycloak({ sdk: instance, initialized }),
  });

  await anchor.start();

  expect(anchor.session.get()).toEqual({ status: "signed-out" });

  anchor.dispose();
});
