---
name: firebase-adapter
description: "Use when setting up Anchor over Firebase Auth (the modular
  firebase JS SDK) with @priemskiyyy/anchor-firebase: signing in through
  the SDK, updating the user's profile, mapping the Firebase user,
  anonymous users and account linking, getting an ID token, reading custom
  claims, or signing out on this device. Not for @react-native-firebase/auth
  (anchor-firebase-react-native), server requests (server-sessions, with
  anchor-firebase-node), token handling in general (session-tokens) or
  sign-out flows in general (end-session)."
metadata:
  purpose: "Teach how the Firebase adapter maps one Firebase Auth instance onto Anchor: sign-in stays with the SDK through anchor.native, onIdTokenChanged reports most changes but not profile edits, the ID token is minted per session, and signing out has no remote step."
  type: core
  library: "@priemskiyyy/anchor-firebase"
  library_version: "0.3.2"
sources:
  - src/firebase.ts
  - src/types/FirebaseSessionUser.ts
  - priemskiyyy/anchor:docs/adapters/firebase.md
requires:
  - "@priemskiyyy/anchor#anchor-runtime"
---

# Firebase

Read anchor-runtime first. `@priemskiyyy/anchor-firebase` observes the modular `Auth` instance your application initialized. It supports `firebase` 10.3 or newer, below 14.

## Rules

- Initialize Firebase with a `projectId`; the authority is built from it. See [Setup](#setup).
- Sign in, link accounts and sign out through `anchor.native`, which is your `Auth`. The adapter never initializes Firebase and never signs anyone in. See [Sign in through the SDK](#sign-in-through-the-sdk).
- Call `await anchor.sync()` after `updateProfile`, which fires no token change. See [Read again after a profile change](#read-again-after-a-profile-change).
- Return plain data from a `user` mapper, never the Firebase `User`. See [Map the user to your own shape](#map-the-user-to-your-own-shape).
- Mint with `session.getToken(profile)` and verify claims on your backend. See [Get an ID token for your backend](#get-an-id-token-for-your-backend).
- Revoke refresh tokens on your server when other devices must be signed out; the client has no remote sign-out. See [Sign out on this device](#sign-out-on-this-device).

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

The app's options must include `projectId`. Without it `start()` rejects with `START_FAILED` and an `INVALID_CONFIGURATION` cause, because the authority is built from it.

### How a session is mapped

| Session field | Comes from                                                                                            |
| ------------- | ----------------------------------------------------------------------------------------------------- |
| authority     | `https://securetoken.google.com/<projectId>`                                                          |
| subject       | `user.uid`                                                                                            |
| tenant        | `user.tenantId`, the Identity Platform tenant, or `null`                                              |
| `user`        | `uid`, `email`, `emailVerified`, `displayName`, `photoURL` and `phoneNumber`, or your mapper's result |
| `guest`       | `user.isAnonymous`                                                                                    |

Linking an anonymous user to an account keeps its `uid` but ends its guest session, so the Anchor replaces the session and gives it a new key.

## Core Patterns

### Sign in through the SDK

Use this for every sign-in method, account link or sign-out that Firebase offers.

```ts
import { anchor } from "src/anchor";
import { GoogleAuthProvider, signInWithPopup } from "firebase/auth";

export const signInWithGoogle = async () => {
  await signInWithPopup(anchor.native, new GoogleAuthProvider());
};
```

- The sign-in reaches the Anchor through `onIdTokenChanged`, as do sign-outs, account linking and token refreshes. None of them needs `anchor.sync()`.
- The first read awaits `authStateReady()`, so a user still being restored from persistence is `initializing`, never `signed-out`.

### Read again after a profile change

Use this after `updateProfile` or any other edit that changes the user without changing the token.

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

- `updateProfile` fires no token change, so the session's `user` keeps the old name until the next token change or `anchor.sync()`.

### Map the user to your own shape

Use this when the app needs other user fields than the default snapshot.

```ts
import { firebase, idToken } from "@priemskiyyy/anchor-firebase";
import { getAuth } from "firebase/auth";

export const mappedAdapter = firebase({
  sdk: getAuth(),
  user: (user) => ({ id: user.uid, name: user.displayName ?? "Guest" }),
  tokens: { api: idToken() },
});
```

- Without a mapper, the session's `user` is the default snapshot in the mapping table.

### Get an ID token for your backend

Use this for every request your backend authorizes with the Firebase ID token.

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

- `session.getToken(profile)` checks that `auth.currentUser` is still the session's user, then calls `getIdToken(forceRefresh)`.
- The token is `{ kind: "id-token", scheme: "Bearer" }`.
- A refused refresh token (`auth/invalid-refresh-token`) rejects with `INTERACTION_REQUIRED`: sign the user in again.
- For an expired credential or a disabled account Firebase signs the user out itself: the state is `signed-out` and the token rejects with `SESSION_CHANGED`.
- Any other failure rejects with `TOKEN_FAILED` and the Firebase error as `cause`.

### Sign out on this device

Use this for an ordinary sign-out button.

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

- `session.end()` calls `signOut()` only while `auth.currentUser` is the session's user.
- It answers `{ local: "completed", remote: "not-applicable", navigation: null }`. With no page to open, the handler only reports a rejected ending; `signed-out` arrives through the push.
- The client cannot revoke refresh tokens. Revoke them everywhere with the Admin SDK's `revokeRefreshTokens` on your server.
- Requests on a server are read by `@priemskiyyy/anchor-firebase-node`.

## Common Mistakes

### HIGH: Returning the Firebase `User` from the mapper

Wrong:

```ts
import { firebase } from "@priemskiyyy/anchor-firebase";
import { getAuth } from "firebase/auth";

export const adapter = firebase({ sdk: getAuth(), user: (user) => user });
```

Correct:

```ts
import { firebase } from "@priemskiyyy/anchor-firebase";
import { getAuth } from "firebase/auth";

export const adapter = firebase({
  sdk: getAuth(),
  user: (user) => ({ id: user.uid, name: user.displayName ?? "Guest" }),
});
```

The `User` is a live SDK object, not plain data, so the session keeps that mutable reference instead of a frozen copy. Its fields can change without the Anchor publishing a new state. Source: docs/adapters/firebase.md#options.

### HIGH: Expecting a profile edit to appear on its own

Wrong:

```ts
import { anchor } from "src/anchor";
import { updateProfile } from "firebase/auth";

export const renameUser = async (displayName: string) => {
  const user = anchor.native.currentUser;

  if (user === null) {
    return;
  }

  await updateProfile(user, { displayName });
};
```

Correct:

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

After `updateProfile`, `session.user.displayName` stays the old value until a token change. Source: docs/adapters/firebase.md#behavior.

### MEDIUM: Reading claims from `currentUser` for a session

`anchor.native.currentUser?.getIdTokenResult()` reads whoever is signed in when it runs. For work tied to a session, use one of these:

- Mint with `session.getToken(profile)` and let your backend verify the claims.
- Check that `anchor.native.currentUser` matches the session before using the result: `uid === session.principal.subject` and `tenantId === session.principal.tenant`.

Source: docs/adapters/firebase.md#what-anchor-does-not-normalize.

### MEDIUM: Reporting `remote: "not-applicable"` as a failed sign-out

Firebase's client has no remote sign-out, so every completed ending answers `remote: "not-applicable"`. The device is signed out; use `revokeRefreshTokens` on the server when other devices must be signed out. Source: docs/adapters/firebase.md#ending-the-session.

### MEDIUM: Using this package with `@react-native-firebase/auth`

React Native Firebase has its own API and its own adapter, `@priemskiyyy/anchor-firebase-react-native`. This package serves the Firebase JS SDK, in browsers and on React Native. Source: docs/adapters.md#client-adapters.

## Completion

- Start the app: the state leaves `initializing` and `start()` does not reject with `START_FAILED`. If it fails with an `INVALID_CONFIGURATION` cause, add `projectId` to the Firebase options, and pass the same `Auth` as `sdk`.
- `grep -rn "updateProfile" src` finds every call followed by `await anchor.sync()`. If it fails, add the sync after the edit.
- `tsc` passes, and a custom `user` mapper returns an object literal of plain fields, never `user` itself. If it fails, pick the fields the app needs into a new object.
- `grep -rn "revokeRefreshTokens" src` finds no client code, and sign-out everywhere runs on the server with the Admin SDK. If it fails, move it to your backend.
