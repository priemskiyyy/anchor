---
name: migrate-to-anchor
description: "Use when moving an application from reading an auth SDK
  directly (auth.currentUser, onAuthStateChanged, onAuthStateChange,
  getIdToken, getTokenSilently, signOut) to Anchor (@priemskiyyy/anchor),
  when choosing which Anchor adapter package fits the SDK in use (Firebase,
  Supabase, Auth0, Clerk, Better Auth, Microsoft Entra ID, Cognito, WorkOS,
  Auth.js, OpenID Connect, Keycloak, Okta, React Native SDKs, your own
  backend), or when switching an Anchor application from one provider to
  another: principals, token profiles, observation, endings and the server
  side."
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

`user | null` has two values; the session state has five. Map the old `null` branch to `signed-out` only, and give `initializing` and `unavailable` their own UI, or a slow restore or an outage reads as a sign-out. In components, replace the listener with the binding's `useSession()`.

### Replace token getters with the session's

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

The old getter mints for whoever `currentUser` is when it runs. The session's `getToken` mints only for the session that asked and rejects with `SESSION_CHANGED` after a switch.

### Replace sign-out calls with `session.end()`

Every `signOut(auth)`, `supabase.auth.signOut()` or `client.logout()` in a sign-out flow becomes `state.session.end()`, followed by opening `result.navigation.url` when it is not `null`. Keep the SDK's broader sign-outs only where the product means them (end-session).

### Choose the adapter for the SDK you already use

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

A provider that speaks OpenID Connect (Zitadel, Authentik, Cognito's hosted UI) is served by the OIDC adapter. Server-side request reads use `@priemskiyyy/anchor-server` with `anchor-better-auth-node`, `anchor-firebase-node`, `anchor-supabase-node`, `anchor-clerk-node` or `anchor-workos-node` (server-sessions skill); Auth.js has none.

### Switch an Anchor application to another provider

Code above the adapter (`anchor.session`, `getToken(profile)`, `end()`, `useSession()`) does not change. Check what does:

1. Install the new adapter and SDK, create the SDK as its page shows, and give the new adapter the profile names the code already uses.
2. Make the API accept the new provider's tokens (or the session cookie for Auth.js, and for Better Auth without its opt-in `sessionToken()` profile: with no profile declared, the types reject every `getToken` call).
3. Map stored per-principal data: the authority and subject change, so the same person is a new principal. `session.key` needs nothing.
4. Add `anchor.sync()` after native sign-in and sign-out calls when moving to an adapter that observes nothing (Auth0, react-native-auth0, HTTP, Auth.js in the same tab).
5. Handle `result.navigation` (Auth0, OIDC, Keycloak, Okta) and `INTERACTION_REQUIRED` where the new adapter's page lists it.
6. Render `action-required` if the new provider blocks sessions (Clerk session tasks, an HTTP backend's `action`).
7. Swap the server adapter, so the principal on the page and in the browser still agree.

## Common Mistakes

### HIGH: Keeping direct SDK reads beside Anchor

A route guard that still checks `auth.currentUser` while components read `useSession()` has two sources of truth that disagree during a restore, an account switch or an outage. After the migration, the grep above should only find sign-in flows through `anchor.native`. Source: docs/index.md#what-anchor-is.

### HIGH: Collapsing the state to a boolean

`const isSignedIn = state.status === "signed-in"` used as "not signed in, show the login page" treats `initializing`, `unavailable` and `action-required` as signed out. Branch on all five. Source: docs/session-state.md#the-five-states.

### HIGH: Keeping an SDK token getter in the API client

`auth.currentUser.getIdToken()` or `client.getTokenSilently()` inside a shared API client mints for whoever is signed in when the request runs. Pass the session and call `session.getToken(profile)`. Source: docs/token-profiles.md.

### MEDIUM: Assuming the old provider's token shape

After a switch, `Bearer` may become `DPoP` (Auth0, OIDC, Okta) or no scheme (Amplify's ID token), and an ID token may become an access token for an audience. Use `token.scheme ?? "Bearer"` and update the backend's verification. Source: docs/migrating-between-providers.md#tokens.

### MEDIUM: Forgetting that principals change with the provider

Preferences stored under `authority`/`subject` from Firebase are not found under Auth0's issuer and `sub`. Your backend owns the mapping; Anchor links no accounts. Source: docs/migrating-between-providers.md#principals.

## Completion

- The grep finds provider calls only in sign-in and other flows Anchor does not normalize, through `anchor.native`.
- Every screen branches on the five states; only `signed-out` shows sign-in.
- Every API call takes its token from a session object.
- After a provider switch, the checklist's seven steps are done and the server adapter matches the client's.
