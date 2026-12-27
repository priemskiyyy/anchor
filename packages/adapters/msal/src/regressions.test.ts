// @vitest-environment jsdom
// @vitest-environment-options {"url": "https://app.example.com/"}
import { PublicClientApplication } from "@azure/msal-browser";
import { Anchor } from "@priemskiyyy/anchor";
import type { AnchorSession, SessionState } from "@priemskiyyy/anchor";
import { accessToken } from "src/accessToken";
import { msal } from "src/msal";
import { afterEach, expect, test, vi } from "vitest";

const HOME_TENANT = "8f0b5f2e-6c7d-4d0f-9e33-5b6a2f6c1a11";

const CLIENT_ID = "3fa1d2c4-5b6e-4f70-8a91-b2c3d4e5f607";

const AUTHORITY = `https://login.microsoftonline.com/${HOME_TENANT}`;

const GUEST_TENANT = "2d6e8a41-7b3c-4f5e-a1d2-c3b4a5968778";

const SCOPE = "api://anchor/read";

const ADA_OID = "00000000-0000-0000-66f3-3332eca7ea81";

const GUEST_OID = "7c1e4d92-3a5b-4c6d-8e7f-9a0b1c2d3e4f";

const encodeSegment = (value: object) =>
  Buffer.from(JSON.stringify(value)).toString("base64url");

const createJwt = (claims: object) =>
  [
    encodeSegment({ alg: "RS256", typ: "JWT", kid: "anchor" }),
    encodeSegment(claims),
    "signature",
  ].join(".");

const getAuthority = (tenant: string) =>
  `https://login.microsoftonline.com/${tenant}`;

const issueTokens = (tenant: string, serial: number) => {
  const issuedAt = Math.floor(Date.now() / 1000);

  return {
    token_type: "Bearer",
    scope: `${SCOPE} openid profile offline_access`,
    expires_in: 3600,
    ext_expires_in: 3600,
    access_token: `access.${tenant}.${serial}`,
    refresh_token: `refresh.ada.${serial}`,
    id_token: createJwt({
      aud: CLIENT_ID,
      iss: `${getAuthority(tenant)}/v2.0`,
      iat: issuedAt,
      nbf: issuedAt,
      exp: issuedAt + 3600,
      name: "Ada Lovelace",
      oid: tenant === HOME_TENANT ? ADA_OID : GUEST_OID,
      preferred_username: "ada@contoso.example",
      sid: `sid.${tenant}`,
      sub: `pairwise.${tenant}`,
      tid: tenant,
      ver: "2.0",
    }),
    // The home account is the same whichever tenant issues the token.
    client_info: encodeSegment({ uid: ADA_OID, utid: HOME_TENANT }),
  };
};

// Microsoft Entra ID is answered in-process: each tenant's endpoints issue that tenant's tokens.
const answerEntra = () => {
  const entra: { grants: string[] } = { grants: [] };

  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = new URL(String(input));
    const tenant = url.pathname.split("/")[1] ?? "";

    if (url.pathname.endsWith("/openid-configuration")) {
      return Response.json({
        issuer: `${getAuthority(tenant)}/v2.0`,
        authorization_endpoint: `${getAuthority(tenant)}/oauth2/v2.0/authorize`,
        token_endpoint: `${getAuthority(tenant)}/oauth2/v2.0/token`,
        end_session_endpoint: `${getAuthority(tenant)}/oauth2/v2.0/logout`,
        jwks_uri: `${getAuthority(tenant)}/discovery/v2.0/keys`,
      });
    }

    const body = new URLSearchParams(String(init?.body));

    entra.grants.push(`${body.get("grant_type")} ${tenant}`);

    return Response.json(issueTokens(tenant, entra.grants.length));
  });

  return entra;
};

const createClient = () =>
  new PublicClientApplication({
    auth: {
      clientId: CLIENT_ID,
      authority: AUTHORITY,
      redirectUri: "https://app.example.com/",
    },
    cache: { cacheLocation: "sessionStorage" },
  });

const signIn = async (client: PublicClientApplication) => {
  const { account } = await client.acquireTokenByCode({
    code: "code.ada",
    scopes: [SCOPE],
  });

  return account;
};

const getSignedInSession = <TUser, TProfile extends string>(
  state: SessionState<TUser, TProfile>,
): AnchorSession<TUser, TProfile> => {
  if (state.status !== "signed-in") {
    throw new Error(`Expected a session, got ${state.status}.`);
  }

  return state.session;
};

const tokens = { api: accessToken({ scopes: [SCOPE] }) };

afterEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

test("a guest tenant's session never mints a token of the home tenant when its cached one is refreshed", async () => {
  answerEntra();

  const client = createClient();

  await client.initialize();

  // The way MSAL documents to reach a guest tenant: a silent request for the home account at that tenant's authority.
  const guest = await client.acquireTokenSilent({
    account: await signIn(client),
    scopes: [SCOPE],
    authority: getAuthority(GUEST_TENANT),
    forceRefresh: true,
  });

  client.setActiveAccount(guest.account);

  const anchor = new Anchor({ adapter: msal({ sdk: client, tokens }) });

  await anchor.start();

  const session = getSignedInSession(anchor.session.get());

  expect(session.principal.tenant).toBe(GUEST_TENANT);
  await expect(session.getToken("api")).resolves.toMatchObject({
    value: guest.accessToken,
  });

  const minted = await session
    .getToken("api", { forceRefresh: true })
    .then(({ value }) => value.split(".")[1])
    .catch(() => "refused");

  expect(minted, "the token must be the session's own").toBe(GUEST_TENANT);

  anchor.dispose();
});

test("a login redirect the user cancelled does not keep a later login out", async () => {
  answerEntra();

  const client = createClient();

  // What handleRedirectPromise() rejects with when the user comes back with #error=access_denied.
  const initialized = client.initialize().then(() => {
    throw new Error("access_denied: the user cancelled the login.");
  });

  const anchor = new Anchor({ adapter: msal({ sdk: client, initialized }) });

  await anchor.start();
  expect(anchor.session.get().status).toBe("unavailable");

  client.setActiveAccount(await signIn(client));
  await anchor.sync().catch(() => {});

  expect(
    anchor.session.get().status,
    "MSAL is initialized and holds an active account, so the next read must find it",
  ).toBe("signed-in");

  anchor.dispose();
});

test("a forced token asked for beside a plain one is refreshed, never the cached one", async () => {
  const entra = answerEntra();
  const client = createClient();

  await client.initialize();
  client.setActiveAccount(await signIn(client));

  const anchor = new Anchor({ adapter: msal({ sdk: client, tokens }) });

  await anchor.start();

  const session = getSignedInSession(anchor.session.get());

  const [plain, forced] = await Promise.all([
    session.getToken("api"),
    session.getToken("api", { forceRefresh: true }),
  ]);

  expect(
    forced.value,
    "a forced request asks MSAL for a fresh token instead of a cached one",
  ).not.toBe(plain.value);
  expect(entra.grants).toHaveLength(2);

  anchor.dispose();
});

// Azure AD B2C names no tenant in its ID tokens, and MSAL takes the policy instead. Only the authority the application configured exists.
test.each(["tfp", "acr"])(
  "a user of Azure AD B2C, whose policy MSAL takes for the tenant from the %s claim, has no tenant, and gets a cached and a fresh token",
  async (claim) => {
    const authority =
      "https://contoso.b2clogin.com/contoso.onmicrosoft.com/b2c_1_signin";

    let grants = 0;

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);

      if (!url.toLowerCase().startsWith(authority)) {
        return new Response(null, { status: 404 });
      }

      if (url.includes("/openid-configuration")) {
        return Response.json({
          issuer: `https://contoso.b2clogin.com/${HOME_TENANT}/v2.0/`,
          authorization_endpoint: `${authority}/oauth2/v2.0/authorize`,
          token_endpoint: `${authority}/oauth2/v2.0/token`,
          end_session_endpoint: `${authority}/oauth2/v2.0/logout`,
          jwks_uri: `${authority}/discovery/v2.0/keys`,
        });
      }

      const issuedAt = Math.floor(Date.now() / 1000);

      grants += 1;

      return Response.json({
        token_type: "Bearer",
        scope: `${SCOPE} openid profile offline_access`,
        expires_in: 3600,
        access_token: `access.${grants}`,
        refresh_token: `refresh.${grants}`,
        id_token: createJwt({
          aud: CLIENT_ID,
          iss: `https://contoso.b2clogin.com/${HOME_TENANT}/v2.0/`,
          iat: issuedAt,
          nbf: issuedAt,
          exp: issuedAt + 3600,
          sub: ADA_OID,
          oid: ADA_OID,
          name: "Ada Lovelace",
          [claim]: "B2C_1_signin",
        }),
        client_info: encodeSegment({
          uid: `${ADA_OID}-b2c_1_signin`,
          utid: HOME_TENANT,
        }),
      });
    });

    const client = new PublicClientApplication({
      auth: {
        clientId: CLIENT_ID,
        authority,
        knownAuthorities: ["contoso.b2clogin.com"],
        redirectUri: "https://app.example.com/",
      },
      cache: { cacheLocation: "sessionStorage" },
    });

    await client.initialize();
    client.setActiveAccount(await signIn(client));

    expect(client.getActiveAccount()?.tenantId).toBe("B2C_1_signin");

    const anchor = new Anchor({ adapter: msal({ sdk: client, tokens }) });

    await anchor.start();

    const session = getSignedInSession(anchor.session.get());

    expect(session.principal).toEqual({
      authority: "contoso.b2clogin.com",
      subject: `${ADA_OID}-b2c_1_signin.${HOME_TENANT}`,
      tenant: null,
    });
    await expect(session.getToken("api")).resolves.toMatchObject({
      value: "access.1",
    });
    await expect(
      session.getToken("api", { forceRefresh: true }),
    ).resolves.toMatchObject({ value: "access.2" });

    anchor.dispose();
  },
);
