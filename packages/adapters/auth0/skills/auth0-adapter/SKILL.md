---
name: auth0-adapter
description: "Use when setting up Anchor over the Auth0 SPA SDK (auth0-spa-js
  2) in a browser with @priemskiyyy/anchor-auth0: handling the login
  redirect, signing in with a popup or a redirect, getting an access token
  for an API audience, handling a required login, signing out through
  Auth0's logout page, or keeping several tabs in step. Not for
  react-native-auth0, which has its own package
  (anchor-auth0-react-native), token handling in general (session-tokens)
  or sign-out flows in general (end-session)."
metadata:
  purpose: "Teach how the Auth0 adapter maps auth0-spa-js onto Anchor: the SDK emits nothing so every native login is followed by anchor.sync(), tokens are minted per audience for the session that asked, a required login surfaces as INTERACTION_REQUIRED, and the Auth0 session ends only when the browser opens the logout page."
  type: core
  library: "@priemskiyyy/anchor-auth0"
  library_version: "0.3.1"
sources:
  - src/auth0.ts
  - priemskiyyy/anchor:docs/adapters/auth0.md
requires:
  - "@priemskiyyy/anchor#anchor-runtime"
---

# Auth0

Read anchor-runtime first. `@priemskiyyy/anchor-auth0` reads the auth0-spa-js client your application created. It supports auth0-spa-js 2.4 or later within version 2, in browsers.

## Rules

- Handle the login redirect before `anchor.start()`, so the first read sees the login. See [Setup](#setup).
- Follow every native call that changes the session with `await anchor.sync()`: auth0-spa-js emits no events, so the adapter observes nothing. See [Sync after every native login](#sync-after-every-native-login).
- Declare one `accessToken()` profile per API audience and mint with `session.getToken(profile)`, never `getTokenSilently()`. See [Handle a required login](#handle-a-required-login).
- Answer `INTERACTION_REQUIRED` with `loginWithRedirect()` or `loginWithPopup()` through `anchor.native`; Anchor never starts a login itself. See [Handle a required login](#handle-a-required-login).
- Sign out with `session.end()` and open `result.navigation.url`. Keep `anchor.native.logout()` for federated logout. See [Open the logout page](#open-the-logout-page).
- Add the `crossTab()` hint, because each tab keeps its own login. See [Setup](#setup).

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

- Handling the redirect callback before `start()` lets the first read see the login.
- auth0-spa-js keeps each tab's login in that tab's cache and tells no other tab.
- `crossTab()` posts when this tab opens signed in and when its session changes status or key, and the other tabs then read their own client again.

### How a session is mapped

| Session field  | Comes from                                                                                  |
| -------------- | ------------------------------------------------------------------------------------------- |
| authority      | The ID token's `iss`                                                                        |
| subject        | The ID token's `sub`                                                                        |
| tenant         | Always `null`                                                                               |
| context        | The `org_id`, `sid` and `act` claims                                                        |
| `user`         | `sub`, `name`, `nickname`, `picture`, `email` and `email_verified`, or your mapper's result |
| `impersonated` | `true` when the token carries an `act` claim                                                |

A subject looks like `auth0|42`. Another organization, a new Auth0 session (a new `sid`) or another impersonator (another `act`) is a new session with a new key.

## Core Patterns

### Sync after every native login

Use this whenever a native call can change who is signed in: a popup login, an organization switch or any other call through `anchor.native`.

```ts
import { anchor } from "src/anchor";

export const signInWithPopup = async () => {
  await anchor.native.loginWithPopup();
  await anchor.sync();
};

export const signInWithRedirect = () => anchor.native.loginWithRedirect();
```

- A read answers from `getIdTokenClaims()`. No cached ID token is `signed-out`.
- A redirect login comes back through the callback handled in `src/main.ts`.
- A popup login, an organization switch or any other native call is seen only after `anchor.sync()`.

### Handle a required login

Use this where a token request can find that Auth0 needs the user first.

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

- `getToken` checks that the cached ID token still belongs to the session, then calls `getTokenSilently` with the profile's audience and scope.
- It checks again once the token arrives, because the silent iframe mints for whoever Auth0's cookie names now. A login in another tab meanwhile rejects with `SESSION_CHANGED`.
- When Auth0 refuses and auth0-spa-js signs itself out, the session becomes `signed-out` by itself.
- These Auth0 errors reject with `INTERACTION_REQUIRED`: `login_required`, `consent_required`, `interaction_required`, `mfa_required` and `missing_refresh_token`. Any other failure rejects with `TOKEN_FAILED` and the Auth0 error as `cause`.
- `forceRefresh: true` maps to `cacheMode: "off"`. The token's `scheme` is the `token_type` Auth0 answers, `Bearer` or `DPoP`; with DPoP the request also needs a proof, which stays with auth0-spa-js through `anchor.native`.

### Open the logout page

Use this for an ordinary sign-out button.

```ts
import { anchor } from "src/anchor";

export const handleSignOutPress = () => {
  const state = anchor.session.get();

  if (state.status !== "signed-in") {
    return;
  }

  state.session
    .end()
    .then((result) => {
      if (result.navigation !== null) {
        location.assign(result.navigation.url);
      }
    })
    .catch(reportError);
};
```

- `session.end()` clears the client's cache only while it still holds the session's ID token.
- It answers `{ local: "completed", remote: "unknown", navigation: { url } }` with Auth0's `/v2/logout` page. The Auth0 session survives until the browser opens it.
- Federated logout (`logoutParams.federated`) stays with `anchor.native.logout()`.

## Common Mistakes

### CRITICAL: Logging in without `anchor.sync()`

Wrong:

```ts
import { anchor } from "src/anchor";

export const signIn = async () => {
  await anchor.native.loginWithPopup();
};
```

Correct:

```ts
import { anchor } from "src/anchor";

export const signIn = async () => {
  await anchor.native.loginWithPopup();
  await anchor.sync();
};
```

auth0-spa-js emits nothing, so the state stays `signed-out` until something reads again. Source: docs/adapters/auth0.md#capabilities.

### HIGH: Ignoring `result.navigation`

Wrong:

```ts
import { anchor } from "src/anchor";

export const handleSignOutPress = () => {
  const state = anchor.session.get();

  if (state.status !== "signed-in") {
    return;
  }

  state.session.end().catch(reportError);
};
```

Correct:

```ts
import { anchor } from "src/anchor";

export const handleSignOutPress = () => {
  const state = anchor.session.get();

  if (state.status !== "signed-in") {
    return;
  }

  state.session
    .end()
    .then((result) => {
      if (result.navigation !== null) {
        location.assign(result.navigation.url);
      }
    })
    .catch(reportError);
};
```

Without opening the logout page, the Auth0 session cookie survives, and the next silent login signs the same user straight back in. Source: docs/adapters/auth0.md#ending-the-session.

### HIGH: Calling `client.logout()` for an ordinary sign-out

Wrong:

```ts
import { anchor } from "src/anchor";

export const handleSignOutPress = () => {
  anchor.native.logout().catch(reportError);
};
```

Correct:

```ts
import { anchor } from "src/anchor";

export const handleSignOutPress = () => {
  const state = anchor.session.get();

  if (state.status !== "signed-in") {
    return;
  }

  state.session
    .end()
    .then((result) => {
      if (result.navigation !== null) {
        location.assign(result.navigation.url);
      }
    })
    .catch(reportError);
};
```

`anchor.native.logout()` navigates away with no answer and logs out whichever user the cache holds. `session.end()` checks the session first and hands the page back; keep `logout()` for federated logout. Source: docs/adapters/auth0.md#ending-the-session.

### HIGH: Calling `getTokenSilently` directly for API requests

Wrong:

```ts
import { anchor } from "src/anchor";

export const getProjects = async () => {
  const token = await anchor.native.getTokenSilently({
    authorizationParams: { audience: "https://api.example.com" },
  });

  return fetch("https://api.example.com/projects", {
    headers: { authorization: `Bearer ${token}` },
  });
};
```

Correct:

```ts
import type { AnchorSession } from "@priemskiyyy/anchor";

export const getProjects = async <TUser>(
  session: AnchorSession<TUser, "api">,
) => {
  const token = await session.getToken("api");

  return fetch("https://api.example.com/projects", {
    headers: { authorization: `${token.scheme ?? "Bearer"} ${token.value}` },
  });
};
```

A direct `getTokenSilently()` mints for whoever Auth0's cookie names when it runs, so a login in another tab can hand the previous user's request a token of the new user. `session.getToken(profile)` checks the session before and after. Source: docs/adapters/auth0.md#tokens.

### MEDIUM: One `accessToken()` for several APIs

Each audience is a separate profile: `tokens: { api: accessToken({ audience: "https://api.example.com" }), billing: accessToken({ audience: "https://billing.example.com" }) }`. A token for one audience is refused by the other API. Source: docs/token-profiles.md.

## Completion

- Open the app on a URL with `?code=` after a redirect login: the first state shown is `signed-in`, never a flash of `signed-out`. If it fails, call `handleRedirectCallback()` before `anchor.start()` in `src/main.ts`.
- `grep -rnE "loginWithPopup|getTokenSilently|\.logout\(" src` finds every popup login followed by `await anchor.sync()`, no `getTokenSilently`, and `logout()` only for federated logout. If it fails, add the sync, mint with `session.getToken(profile)`, and sign out with `session.end()`.
- Make a token request after the Auth0 session expired: the app starts `loginWithRedirect()` or `loginWithPopup()` through `anchor.native` on `INTERACTION_REQUIRED`. If it fails, catch the code as in Handle a required login.
- Click sign-out: the browser visits Auth0's `/v2/logout` page and returns to `returnTo`, and the next load is `signed-out`. If it fails, open `result.navigation.url` after `session.end()` and add `returnTo` to the Allowed Logout URLs.
