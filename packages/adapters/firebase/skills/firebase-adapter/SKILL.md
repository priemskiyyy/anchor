---
name: firebase-adapter
description: "Use when connecting Firebase Auth (the modular firebase JS SDK)
  to Anchor with @priemskiyyy/anchor-firebase: firebase({ sdk, user, tokens
  }), idToken() profiles, signing in through anchor.native, what
  onIdTokenChanged observes and what needs anchor.sync() (updateProfile),
  anonymous users and linking, ID token errors (INTERACTION_REQUIRED for
  auth/user-token-expired), ending with no remote step, and custom claims.
  React Native Firebase has its own package, anchor-firebase-react-native."
metadata:
  purpose: "Teach how the Firebase adapter maps one Firebase Auth instance onto Anchor: sign-in stays with the SDK through anchor.native, onIdTokenChanged reports most changes but not profile edits, the ID token is minted per session, and signing out has no remote step."
  type: core
  library: "@priemskiyyy/anchor-firebase"
  library_version: "0.1.1"
sources:
  - src/firebase.ts
  - src/types/FirebaseSessionUser.ts
  - priemskiyyy/anchor:docs/adapters/firebase.md
requires:
  - "@priemskiyyy/anchor#anchor-runtime"
---

# Firebase

Read anchor-runtime first. `@priemskiyyy/anchor-firebase` observes the modular `Auth` instance your application initialized. It never initializes Firebase and never signs anyone in: that stays with `anchor.native`, which is your `Auth`. It supports `firebase` 10.3 or newer, below 13.

## Setup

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

export const anchor = new Anchor({
  adapter: firebase({ sdk: getAuth(app), tokens: { api: idToken() } }),
});
```

| Option   | Default                          | What it does                                                     |
| -------- | -------------------------------- | ---------------------------------------------------------------- |
| `sdk`    | required                         | The `Auth` that `getAuth(app)` or `initializeAuth(app)` returned |
| `user`   | a snapshot of the profile fields | `(user) => TUser`, mapping the Firebase `User` to plain data     |
| `tokens` | none                             | Token profiles, each `idToken()`                                 |

The app's options must include `projectId`: without it `start()` rejects with `START_FAILED` and an `INVALID_CONFIGURATION` cause, because the authority is built from it.

## Core Patterns

### Sign in through the SDK

```ts
import { anchor } from "src/anchor";
import { GoogleAuthProvider, signInWithPopup } from "firebase/auth";

export const signInWithGoogle = async () => {
  await signInWithPopup(anchor.native, new GoogleAuthProvider());
};
```

The sign-in reaches Anchor through `onIdTokenChanged`, as do sign-outs, account linking and token refreshes; none of them needs `anchor.sync()`. The first read awaits `authStateReady()`, so a user still being restored from persistence is `initializing`, never `signed-out`.

### Read again after a profile change

```ts
import { anchor } from "src/anchor";
import { updateProfile } from "firebase/auth";

export const renameUser = async (displayName: string) => {
  const user = anchor.native.currentUser;

  if (user === null) {
    return;
  }

  await updateProfile(user, { displayName });
  await anchor.sync();
};
```

`updateProfile` fires no token change, so the session's `user` keeps the old name until the next token change or `anchor.sync()`.

### Map the user to your own shape

```ts
import { firebase, idToken } from "@priemskiyyy/anchor-firebase";
import { getAuth } from "firebase/auth";

export const mappedAdapter = firebase({
  sdk: getAuth(),
  user: (user) => ({ id: user.uid, name: user.displayName ?? "Guest" }),
  tokens: { api: idToken() },
});
```

Without a mapper, the session's `user` is `{ uid, email, emailVerified, displayName, photoURL, phoneNumber }`. The principal is `https://securetoken.google.com/<projectId>` as authority, `user.uid` as subject and `user.tenantId` (the Identity Platform tenant) or `null` as tenant. `guest` is `user.isAnonymous`. Linking an anonymous user to an account keeps its `uid` but ends its guest session, so Anchor replaces the session and gives it a new key.

### Tokens and endings

`session.getToken(profile)` checks that `auth.currentUser` is still the session's user, then calls `getIdToken(forceRefresh)`; the token is `{ kind: "id-token", scheme: "Bearer" }`. An expired credential (`auth/user-token-expired`) rejects with `INTERACTION_REQUIRED`: sign the user in again. Any other failure rejects with `TOKEN_FAILED` and the Firebase error as `cause`.

`session.end()` calls `signOut()` only while `auth.currentUser` is the session's user and answers `{ local: "completed", remote: "not-applicable", navigation: null }`. The client cannot revoke refresh tokens: revoke them everywhere with the Admin SDK's `revokeRefreshTokens` on your server. Requests on a server are read by `@priemskiyyy/anchor-firebase-node`.

## Common Mistakes

### HIGH: Returning the Firebase `User` from the mapper

Wrong:

```ts
import { firebase } from "@priemskiyyy/anchor-firebase";
import { getAuth } from "firebase/auth";

export const adapter = firebase({ sdk: getAuth(), user: (user) => user });
```

Correct: return plain data, as in the mapper above. The `User` is a live SDK object, not plain data, so the session keeps that mutable reference instead of a frozen copy, and its fields can change without Anchor publishing a new state. Source: docs/adapters/firebase.md#options.

### HIGH: Expecting a profile edit to appear on its own

After `updateProfile`, `session.user.displayName` stays the old value until a token change. Call `anchor.sync()` after the edit. Source: docs/adapters/firebase.md#behavior.

### MEDIUM: Reading claims from `currentUser` for a session

`anchor.native.currentUser?.getIdTokenResult()` reads whoever is signed in when it runs. For work tied to a session, mint with `session.getToken(profile)` and let your backend verify the claims, or check that `anchor.native.currentUser` matches the session on both `uid === session.principal.subject` and `tenantId === session.principal.tenant` before using the result. Source: docs/adapters/firebase.md#what-anchor-does-not-normalize.

### MEDIUM: Reporting `remote: "not-applicable"` as a failed sign-out

Firebase's client has no remote sign-out, so every completed ending answers `remote: "not-applicable"`. The device is signed out; use `revokeRefreshTokens` on the server when other devices must be signed out. Source: docs/adapters/firebase.md#ending-the-session.

### MEDIUM: Using this package with `@react-native-firebase/auth`

React Native Firebase has its own API and its own adapter, `@priemskiyyy/anchor-firebase-react-native`. This package serves the Firebase JS SDK, in browsers and on React Native. Source: docs/adapters.md#client-adapters.

## Completion

- Firebase is initialized with a `projectId`, and the adapter gets the `Auth` instance.
- Sign-in and other flows run through `anchor.native`; `anchor.sync()` follows `updateProfile`.
- A custom `user` mapper returns plain data.
- Remote sign-out everywhere happens on the server with the Admin SDK.
