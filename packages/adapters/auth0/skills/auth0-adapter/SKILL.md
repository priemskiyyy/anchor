---
name: auth0-adapter
description: "Use when connecting Auth0 in the browser (auth0-spa-js 2) to
  Anchor with @priemskiyyy/anchor-auth0: auth0({ sdk, user, tokens, returnTo
  }), accessToken({ audience, scope }) profiles, handleRedirectCallback and
  loginWithPopup through anchor.native followed by anchor.sync(),
  INTERACTION_REQUIRED from login_required or consent_required, Bearer or
  DPoP schemes, organizations and the session context, opening Auth0's
  logout page from result.navigation, and the crossTab() hint.
  react-native-auth0 has its own package, anchor-auth0-react-native."
metadata:
  purpose: "Teach how the Auth0 adapter maps auth0-spa-js onto Anchor: the SDK emits nothing so every native login is followed by anchor.sync(), tokens are minted per audience for the session that asked, a required login surfaces as INTERACTION_REQUIRED, and the Auth0 session ends only when the browser opens the logout page."
  type: core
  library: "@priemskiyyy/anchor-auth0"
  library_version: "0.1.1"
sources:
  - src/auth0.ts
  - priemskiyyy/anchor:docs/adapters/auth0.md
requires:
  - "@priemskiyyy/anchor#anchor-runtime"
---

# Auth0

Read anchor-runtime first. `@priemskiyyy/anchor-auth0` reads the auth0-spa-js client your application created. auth0-spa-js emits no events, so the adapter observes nothing: after every native call that changes the session, call `anchor.sync()`. It supports auth0-spa-js 2.4 or later within version 2, in browsers.

## Setup

```ts
// src/anchor.ts
import { Anchor } from "@priemskiyyy/anchor";
import { accessToken, auth0 } from "@priemskiyyy/anchor-auth0";
import { crossTab } from "@priemskiyyy/anchor-browser";
import { createAuth0Client } from "@auth0/auth0-spa-js";

const client = await createAuth0Client({
  domain: "acme.eu.auth0.com",
  clientId: "dashboard-client-id",
  authorizationParams: { redirect_uri: location.origin },
});

export const anchor = new Anchor({
  adapter: auth0({
    sdk: client,
    tokens: {
      api: accessToken({
        audience: "https://api.example.com",
        scope: "read:projects",
      }),
    },
    returnTo: location.origin,
  }),
  hints: [crossTab({ name: "dashboard" })],
});
```

```ts
// src/main.ts
import { anchor } from "src/anchor";

if (new URLSearchParams(location.search).has("code")) {
  await anchor.native.handleRedirectCallback();
  history.replaceState(null, "", location.pathname);
}

anchor.start().catch(reportError);
```

| Option     | Default                          | What it does                                                                     |
| ---------- | -------------------------------- | -------------------------------------------------------------------------------- |
| `sdk`      | required                         | The client `createAuth0Client()` returned                                        |
| `user`     | a snapshot of the profile claims | `(claims) => TUser`, mapping the ID token claims to plain data                   |
| `tokens`   | none                             | Token profiles, each `accessToken({ audience, scope })`, one per API             |
| `returnTo` | Auth0's default                  | Where the logout page sends the browser back to; one of your Allowed Logout URLs |

Handling the redirect callback before `start()` lets the first read see the login. auth0-spa-js keeps each tab's login in that tab's cache and tells no other tab, so `crossTab()` posts after this tab's session changes status or key and makes the other tabs read their own client again.

## Core Patterns

### Sync after every native login

```ts
import { anchor } from "src/anchor";

export const signInWithPopup = async () => {
  await anchor.native.loginWithPopup();
  await anchor.sync();
};

export const signInWithRedirect = () => anchor.native.loginWithRedirect();
```

A read answers from `getIdTokenClaims()`: no cached ID token is `signed-out`. A redirect login comes back through the callback handled in `src/main.ts`; a popup login, an organization switch or any other native call is seen only after `anchor.sync()`.

### Handle a required login

```ts
import { AnchorError } from "@priemskiyyy/anchor";
import type { AnchorSession } from "@priemskiyyy/anchor";
import { anchor } from "src/anchor";

export const getApiToken = async <TUser>(
  session: AnchorSession<TUser, "api">,
) => {
  try {
    return await session.getToken("api");
  } catch (error) {
    if (error instanceof AnchorError && error.code === "INTERACTION_REQUIRED") {
      await anchor.native.loginWithRedirect();
    }

    throw error;
  }
};
```

`getToken` checks that the cached ID token still belongs to the session, calls `getTokenSilently` with the profile's audience and scope, and checks again once the token arrives, because the silent iframe mints for whoever Auth0's cookie names now: a login in another tab meanwhile rejects with `SESSION_CHANGED`. `login_required`, `consent_required`, `interaction_required`, `mfa_required` and `missing_refresh_token` reject with `INTERACTION_REQUIRED`; Anchor never starts a login itself. `forceRefresh: true` maps to `cacheMode: "off"`. Other failures reject with `TOKEN_FAILED` and the Auth0 error as `cause`.

The token's `scheme` is the `token_type` Auth0 answers, `Bearer` or `DPoP`. With DPoP the request also needs a proof, which stays with auth0-spa-js through `anchor.native`.

### Open the logout page

```ts
import { anchor } from "src/anchor";

export const signOut = async () => {
  const state = anchor.session.get();

  if (state.status !== "signed-in") {
    return;
  }

  const result = await state.session.end();

  if (result.navigation !== null) {
    location.assign(result.navigation.url);
  }
};
```

`session.end()` clears the client's cache only while it still holds the session's ID token and answers `{ local: "completed", remote: "unknown", navigation: { url } }` with Auth0's `/v2/logout` page. The Auth0 session survives until the browser opens it. Federated logout (`logoutParams.federated`) stays with `anchor.native.logout()`.

### Mapping

The principal is the ID token's `iss` as authority and `sub` (such as `auth0|42`) as subject, with `null` tenant. The context is `org_id` and `sid`, so another organization or a new Auth0 session (a new `sid`) is a new session with a new key. `user` is `{ sub, name, nickname, picture, email, email_verified }` or your mapper's result, and `impersonated` is `true` when the token carries an `act` claim.

## Common Mistakes

### CRITICAL: Logging in without `anchor.sync()`

Wrong:

```ts
import { anchor } from "src/anchor";

export const signIn = async () => {
  await anchor.native.loginWithPopup();
};
```

Correct: `await anchor.sync()` after the popup resolves, as above. auth0-spa-js emits nothing, so the state stays `signed-out` until something reads again. Source: docs/adapters/auth0.md#capabilities.

### HIGH: Ignoring `result.navigation`

Without opening the logout page, the Auth0 session cookie survives and the next silent login signs the same user straight back in. Source: docs/adapters/auth0.md#ending-the-session.

### HIGH: Calling `client.logout()` for an ordinary sign-out

`anchor.native.logout()` navigates away with no answer and logs out whichever user the cache holds. `session.end()` checks the session first and hands the page back. Keep `logout()` for federated logout. Source: docs/adapters/auth0.md#ending-the-session.

### HIGH: Calling `getTokenSilently` directly for API requests

A direct `getTokenSilently()` mints for whoever Auth0's cookie names when it runs, so a login in another tab can hand the previous user's request a token of the new user. `session.getToken(profile)` checks the session before and after. Source: docs/adapters/auth0.md#tokens.

### MEDIUM: One `accessToken()` for several APIs

Each audience is a separate profile: `tokens: { api: accessToken({ audience: "https://api.example.com" }), billing: accessToken({ audience: "https://billing.example.com" }) }`. A token for one audience is refused by the other API. Source: docs/token-profiles.md.

## Completion

- The redirect callback is handled before `start()`, and every popup or other native call is followed by `anchor.sync()`.
- `INTERACTION_REQUIRED` leads to `loginWithRedirect` or `loginWithPopup` through `anchor.native`.
- Sign-out calls `session.end()` and opens `result.navigation.url`.
