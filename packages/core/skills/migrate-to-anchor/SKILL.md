---
name: migrate-to-anchor
description: "Use when moving an application from reading its auth SDK
  directly to @priemskiyyy/anchor: replacing auth listeners such as
  onAuthStateChanged, token getters such as getIdToken or getTokenSilently,
  and SDK sign-out calls, choosing the Anchor adapter for the SDK in use
  (Firebase, Supabase, Auth0, Clerk, Better Auth, Microsoft Entra ID, Cognito,
  WorkOS, Auth.js, OpenID Connect, Keycloak, Okta, React Native SDKs or your
  own backend), or switching an Anchor application to another identity
  provider. Not for writing a new adapter (write-adapter)."
metadata:
  purpose: "Teach how to replace scattered provider SDK reads with one Anchor, pick the adapter for the SDK the application already uses, and check what really changes when the provider changes, so the result keeps one source of truth for who is signed in."
  type: lifecycle
  library: "@priemskiyyy/anchor"
  library_version: "0.1.1"
sources:
  - priemskiyyy/anchor:docs/migrating-between-providers.md
  - priemskiyyy/anchor:docs/adapters.md
  - priemskiyyy/anchor:docs/index.md
requires:
  - anchor-runtime
  - session-tokens
  - end-session
---

# Moving to Anchor

Read anchor-runtime, session-tokens and end-session first. Anchor does not replace the auth SDK: the SDK still signs users in, through `anchor.native`. What moves to Anchor is every place that asks who is signed in, gets a token, or signs out.

## Rules

- Keep the SDK for sign-in and other provider flows, called through `anchor.native`. See [Setup](#setup).
- Replace every auth listener with the session state, and map the old `null` only to `signed-out`. See [Replace an auth listener with the session state](#replace-an-auth-listener-with-the-session-state).
- Take every token from the session that asked, never from the SDK's current user. See [Replace token getters with session tokens](#replace-token-getters-with-session-tokens).
- Sign out with `session.end()` and open the page its result names. See [Replace sign-out calls with an ending](#replace-sign-out-calls-with-an-ending).
- Pick the adapter for the SDK the application already uses. See [Choose the adapter for the SDK you already use](#choose-the-adapter-for-the-sdk-you-already-use).
- When switching providers, work through all seven steps. See [Switch an Anchor application to another provider](#switch-an-anchor-application-to-another-provider).

## Setup

Find the reads to replace:

```sh
grep -rnE "currentUser|onAuthStateChanged|onIdTokenChanged|onAuthStateChange|getIdToken|getSession\(|getTokenSilently|signOut\(" src
```

Then create one Anchor over the SDK instance the application already creates, with the profile names the API calls need:

```ts
// src/anchor.ts
import { Anchor } from "@priemskiyyy/anchor";
import { firebase, idToken } from "@priemskiyyy/anchor-firebase";
import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";

const app = initializeApp({
  apiKey: "demo-key",
  authDomain: "acme.firebaseapp.com",
  projectId: "acme",
});

export const auth = getAuth(app);

export const anchor = new Anchor({
  adapter: firebase({ sdk: auth, tokens: { api: idToken() } }),
});

anchor.start().catch(reportError);
```

## Core Patterns

### Replace an auth listener with the session state

Use this when code calls `onAuthStateChanged`, `onAuthStateChange` or a similar SDK listener.

Before:

```ts
import { auth } from "src/anchor";
import { onAuthStateChanged } from "firebase/auth";

let signedIn = false;

onAuthStateChanged(auth, (user) => {
  signedIn = user !== null;
});
```

After:

```ts
import { anchor } from "src/anchor";

export const watchSession = (render: (status: string) => void) => {
  render(anchor.session.get().status);

  return anchor.session.subscribe(() => {
    render(anchor.session.get().status);
  });
};
```

- `user | null` has two values, and the session state has five. Map the old `null` branch to `signed-out` only.
- Give `initializing` and `unavailable` their own UI, or a slow restore or an outage reads as a sign-out.
- In components, replace the listener with the binding's `useSession()`.

### Replace token getters with session tokens

Use this when code calls `getIdToken`, `getTokenSilently` or another SDK token getter.

Before:

```ts
import { auth } from "src/anchor";

export const getAuthorization = async () => {
  const token = await auth.currentUser?.getIdToken();

  return token === undefined ? null : `Bearer ${token}`;
};
```

After:

```ts
import type { AnchorSession } from "@priemskiyyy/anchor";

export const getAuthorization = async <TUser>(
  session: AnchorSession<TUser, "api">,
  signal: AbortSignal,
) => {
  const token = await session.getToken("api", { signal });

  return `${token.scheme ?? "Bearer"} ${token.value}`;
};
```

- The old getter mints for whoever `currentUser` is when it runs.
- The session's `getToken` mints only for the session that asked, and rejects with `SESSION_CHANGED` after a switch.

### Replace sign-out calls with an ending

Use this when a sign-out flow calls the SDK's own sign-out.

Before:

```ts
import { auth } from "src/anchor";
import { signOut } from "firebase/auth";

export const handleSignOutPress = () => {
  signOut(auth).catch(reportError);
};
```

After:

```ts
import { anchor } from "src/anchor";

export const handleSignOutPress = () => {
  const state = anchor.session.get();

  if (state.status !== "signed-in" && state.status !== "action-required") {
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

- Every SDK sign-out in a sign-out flow becomes `state.session.end()`: `signOut(auth)`, `supabase.auth.signOut()` and `client.logout()` alike.
- Open `result.navigation.url` when it is not `null`.
- Keep the SDK's broader sign-outs only where the product means them (end-session skill).

### Choose the adapter for the SDK you already use

Use this when picking the Anchor package for an application's SDK.

| SDK                               | Package                                     | Observes                             | Profiles                               | Ending opens a page |
| --------------------------------- | ------------------------------------------- | ------------------------------------ | -------------------------------------- | ------------------- |
| `firebase` (web, or JS SDK on RN) | `@priemskiyyy/anchor-firebase`              | push                                 | `idToken()`                            | no                  |
| `@react-native-firebase/auth`     | `@priemskiyyy/anchor-firebase-react-native` | push                                 | `idToken()`                            | no                  |
| `@supabase/supabase-js`           | `@priemskiyyy/anchor-supabase`              | push                                 | `accessToken()`                        | no                  |
| `@auth0/auth0-spa-js`             | `@priemskiyyy/anchor-auth0`                 | nothing: `sync()` after a login      | `accessToken({ audience, scope })`     | yes                 |
| `react-native-auth0`              | `@priemskiyyy/anchor-auth0-react-native`    | nothing: `sync()` after a login      | `accessToken({ audience, scope })`     | no                  |
| `better-auth` client, also Expo   | `@priemskiyyy/anchor-better-auth`           | push                                 | opt-in `sessionToken()`, or the cookie | no                  |
| `@clerk/clerk-js`, Clerk Expo     | `@priemskiyyy/anchor-clerk`                 | push                                 | `sessionToken({ template })`           | no                  |
| `@azure/msal-browser`             | `@priemskiyyy/anchor-msal`                  | invalidation                         | `accessToken({ scopes })`              | no                  |
| `aws-amplify` v6                  | `@priemskiyyy/anchor-amplify`               | Hub events                           | `accessToken()`, `idToken()`           | no                  |
| `@workos-inc/authkit-js`          | `@priemskiyyy/anchor-workos`                | invalidation via `workosRefreshes()` | `accessToken()`                        | no                  |
| `next-auth` 4 client              | `@priemskiyyy/anchor-authjs`                | other tabs; `sync()` in the same tab | none: the cookie                       | no                  |
| `oidc-client-ts`                  | `@priemskiyyy/anchor-oidc`                  | push                                 | `accessToken()`                        | yes                 |
| `keycloak-js`                     | `@priemskiyyy/anchor-keycloak`              | push                                 | `accessToken()`                        | yes                 |
| `@okta/okta-auth-js`              | `@priemskiyyy/anchor-okta`                  | push                                 | `accessToken()`                        | yes                 |
| your own backend client           | `@priemskiyyy/anchor-http`                  | nothing: `sync()` after a flow       | one function per profile               | no                  |

- A provider that speaks OpenID Connect, such as Zitadel, Authentik or Cognito's hosted UI, is served by the OIDC adapter.
- Server-side request reads use `@priemskiyyy/anchor-server` with the server adapter below (server-sessions skill).

| Client adapter                    | Server adapter            |
| --------------------------------- | ------------------------- |
| `@priemskiyyy/anchor-better-auth` | `anchor-better-auth-node` |
| `@priemskiyyy/anchor-firebase`    | `anchor-firebase-node`    |
| `@priemskiyyy/anchor-supabase`    | `anchor-supabase-node`    |
| `@priemskiyyy/anchor-clerk`       | `anchor-clerk-node`       |
| `@priemskiyyy/anchor-workos`      | `anchor-workos-node`      |
| `@priemskiyyy/anchor-authjs`      | none                      |

### Switch an Anchor application to another provider

Use this when an application that already runs on Anchor moves to another identity provider.

Code above the adapter does not change: the session state, `getToken(profile)`, `end()` and `useSession()` stay as they are. Check what does:

1. Install the new adapter and SDK, create the SDK as its page shows, and give the new adapter the profile names the code already uses.
2. Make the API accept the new provider's tokens. Auth.js sends the session cookie instead, and so does Better Auth without its opt-in `sessionToken()` profile: with no profile declared, the types reject every `getToken` call.
3. Map stored per-principal data: the authority and subject change, so the same person is a new principal. `session.key` needs nothing.
4. Add `anchor.sync()` after native sign-in and sign-out calls when moving to an adapter that observes nothing: Auth0, react-native-auth0, HTTP, or Auth.js in the same tab.
5. Handle `result.navigation` for Auth0, OIDC, Keycloak and Okta, and `INTERACTION_REQUIRED` where the new adapter's page lists it.
6. Render `action-required` if the new provider blocks sessions, such as Clerk session tasks or an HTTP backend's `action`.
7. Swap the server adapter, so the principal on the page and in the browser still agree.

## Common Mistakes

### HIGH: Keeping direct SDK reads beside Anchor

Wrong:

```ts
import { auth } from "src/anchor";

export const guardDashboard = () => {
  if (auth.currentUser === null) {
    location.assign("/sign-in");
  }
};
```

Correct:

```ts
import { anchor } from "src/anchor";

export const guardDashboard = () => {
  if (anchor.session.get().status === "signed-out") {
    location.assign("/sign-in");
  }
};
```

A route guard that still checks `auth.currentUser` while components read `useSession()` has two sources of truth. They disagree during a restore, an account switch or an outage. Source: docs/index.md#what-anchor-is.

### HIGH: Collapsing the state to a boolean

Wrong:

```ts
import { anchor } from "src/anchor";

export const getScreen = () => {
  const isSignedIn = anchor.session.get().status === "signed-in";

  return isSignedIn ? "dashboard" : "sign-in";
};
```

Correct:

```ts
import type { SessionState } from "@priemskiyyy/anchor";
import { anchor } from "src/anchor";

const screens = {
  initializing: "loading",
  "signed-out": "sign-in",
  "signed-in": "dashboard",
  "action-required": "finish-sign-in",
  unavailable: "retry",
} satisfies Record<SessionState<unknown, string>["status"], string>;

export const getScreen = () => screens[anchor.session.get().status];
```

A boolean used as "not signed in, show the login page" treats `initializing`, `unavailable` and `action-required` as signed out. The `satisfies Record` lookup names a screen for every state, so a state added later fails the build. Source: docs/session-state.md#the-five-states.

### HIGH: Keeping an SDK token getter in the API client

Wrong:

```ts
import { auth } from "src/anchor";

export const getProjects = async () => {
  const token = await auth.currentUser?.getIdToken();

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
  signal: AbortSignal,
) => {
  const token = await session.getToken("api", { signal });

  return fetch("https://api.example.com/projects", {
    headers: { authorization: `${token.scheme ?? "Bearer"} ${token.value}` },
    signal,
  });
};
```

`auth.currentUser.getIdToken()` or `client.getTokenSilently()` inside a shared API client mints for whoever is signed in when the request runs. Source: docs/token-profiles.md.

### MEDIUM: Assuming the old provider's token shape

After a switch, `Bearer` may become `DPoP` (Auth0, OIDC, Okta) or no scheme at all (Amplify's ID token). An ID token may become an access token for an audience. Use `token.scheme ?? "Bearer"` and update the backend's verification. Source: docs/migrating-between-providers.md#tokens.

### MEDIUM: Forgetting that principals change with the provider

Preferences stored under the `authority` and `subject` from Firebase are not found under Auth0's issuer and `sub`. Your backend owns the mapping: Anchor links no accounts. Source: docs/migrating-between-providers.md#principals.

## Completion

- Rerun the Setup grep: provider calls remain only in sign-in and other flows Anchor does not normalize, through `anchor.native`. If a read, a token getter or a sign-out remains, replace it with the matching pattern above.
- Load the app offline, then on a throttled network: it shows a loading state and then a retry, never the sign-in screen. If it shows sign-in, branch on all five states and send only `signed-out` to sign in.
- Run `grep -rnE "getIdToken|getTokenSilently" src`: nothing matches. If something does, pass the session and call `session.getToken(profile)`.
- After a provider switch, tick off the seven steps, sign in, and compare the principal on a server-rendered page with the one in the browser. If they differ, swap the server adapter to match the client's.
