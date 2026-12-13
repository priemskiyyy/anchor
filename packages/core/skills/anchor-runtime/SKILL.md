---
name: anchor-runtime
description: "Use when creating or driving an Anchor session runtime
  (@priemskiyyy/anchor): new Anchor({ adapter, timeout, hints }), start,
  sync, dispose, anchor.native for sign-in and other provider calls, reading
  the five session states (initializing, signed-out, signed-in,
  action-required, unavailable), observing anchor.session with get and
  subscribe outside components, reading the session again on visibility,
  online, other tabs or app foregrounding with hints from
  @priemskiyyy/anchor-browser, or writing a hint of your own. Not for tokens
  (session-tokens), sign-out (end-session) or components (the framework
  skills)."
metadata:
  purpose: "Teach the lifecycle of one Anchor: who creates, starts and disposes it, how code outside components observes anchor.session through subscriptions instead of copied values, what each session state proves, and when the provider must be read again."
  type: core
  library: "@priemskiyyy/anchor"
  library_version: "0.1.1"
sources:
  - src/utils/Anchor.ts
  - src/types/SessionState.ts
  - src/types/SyncHint.ts
  - priemskiyyy/anchor:docs/session-state.md
  - priemskiyyy/anchor:docs/getting-started.md
  - priemskiyyy/anchor:docs/browser-lifecycle.md
  - priemskiyyy/anchor:docs/errors.md
  - priemskiyyy/anchor:packages/browser/src/crossTab.ts
requires: []
---

# The Anchor runtime

`new Anchor({ adapter })` gives the application one typed, reactive view of the current session over the provider SDK it already set up. Anchor never signs anyone in: the SDK does, through `anchor.native`. Anchor observes the SDK, publishes the session state, and binds tokens and endings to the session they were asked of.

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

```ts
// src/main.ts
import { anchor } from "src/anchor";

anchor.start().catch(reportError);
```

Constructing an Anchor, and creating its adapter, reads nothing, subscribes to nothing and touches no SDK, so it is safe at module scope and in a module a server imports. `start()` opens the adapter and resolves once the first state is known, whatever it is. Concurrent and later calls return the same promise. It rejects only with `START_FAILED` (the adapter or a hint could not open; a later `start()` tries again) or `DISPOSED`.

| Option    | Meaning                                                                                                                                         |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `adapter` | One provider adapter over the SDK you created, such as `firebase({ sdk })`                                                                      |
| `timeout` | Milliseconds one adapter call may take, 10000 by default; a whole number from 1 to 2147483647 or the constructor throws `INVALID_CONFIGURATION` |
| `hints`   | Reasons to read the provider again, installed by `start()` and removed by `dispose()`                                                           |

Create one Anchor per browser tab or app, at module scope. A server reads each request with `@priemskiyyy/anchor-server` instead (server-sessions skill).

## Core Patterns

### Branch on all five states

```ts
import { anchor } from "src/anchor";

const describeSession = () => {
  const state = anchor.session.get();

  if (state.status === "initializing") {
    return "Restoring your session";
  }

  if (state.status === "unavailable") {
    return `The sign-in service cannot be reached (${state.error.code})`;
  }

  if (state.status === "signed-out") {
    return "Signed out";
  }

  if (state.status === "action-required") {
    return `One more step: ${state.action.kind}`;
  }

  return `Signed in as ${state.session.principal.subject}`;
};
```

| `status`          | Carries                       | What it proves                                                                                  |
| ----------------- | ----------------------------- | ----------------------------------------------------------------------------------------------- |
| `initializing`    | nothing                       | The first resolution has not finished. It never comes back once left.                           |
| `signed-out`      | nothing                       | The provider positively said there is no session, or this app's `end()` completed locally.      |
| `signed-in`       | `session`                     | The session: `key`, `principal`, `user`, `guest`, `impersonated`, `getToken`, `end`.            |
| `action-required` | `session`, `action: { kind }` | The provider blocks the session on a step; it cannot mint tokens and can be ended.              |
| `unavailable`     | `error`, an `AnchorError`     | The first resolution failed (`READ_FAILED`, `TIMEOUT`, `INVALID_ANSWER`). It is not a sign-out. |

Only `signed-out` justifies a sign-in screen. Show a loading state for `initializing` and a retry for `unavailable`.

### Observe the session with a subscription

```ts
import { anchor } from "src/anchor";

export const trackSessionStatus = (track: (status: string) => void) => {
  track(anchor.session.get().status);

  return anchor.session.subscribe(() => {
    track(anchor.session.get().status);
  });
};
```

`get()` answers the current state synchronously: a frozen object that keeps its reference until something in it changes. `subscribe(listener)` calls the listener after every later change, never at once, and returns the function that stops it, so read `get()` first when the current value matters. The listener receives no argument; read `get()` inside it. A state that stays structurally equal, such as a token refresh for the same user, notifies nobody. A listener that throws is isolated and rethrown in a microtask. In components, use the binding (react-session, vue-session, solid-session, svelte-session); it subscribes for you.

### Read again after a native call the adapter cannot hear

```ts
import { anchor } from "src/anchor";
import { GoogleAuthProvider, signInWithPopup } from "firebase/auth";

export const signInWithGoogle = async () => {
  await signInWithPopup(anchor.native, new GoogleAuthProvider());
};

export const handleRetryPress = () => {
  anchor.sync().catch((error: unknown) => {
    console.warn("The session could not be read", error);
  });
};
```

`anchor.native` is the SDK you passed to the adapter, typed as your own, available before `start()`. Sign-in, account linking, MFA and every other provider flow go through it. Most adapters observe their SDK and hear such calls themselves, as Firebase's `onIdTokenChanged` does here. The adapters whose SDK emits nothing (Auth0, react-native-auth0, HTTP, and Auth.js within the same tab) need `await anchor.sync()` after every native call that changes the session; each adapter's page says which kind it is.

`sync()` reads the provider again and resolves once a read that started after the call settles. It rejects with `NOT_STARTED` before `start()`, `DISPOSED` after `dispose()`, and the read's error (`READ_FAILED`, `TIMEOUT`, `INVALID_ANSWER`) when its read fails, unless a newer push superseded that read, which resolves it. A failed read after the first resolution leaves the state as it was; while the state is `unavailable`, the next successful read replaces it, so a retry button is `sync()`. Bursts collapse: at most one read runs and one waits.

### Read again when the page wakes up

```ts
import { Anchor } from "@priemskiyyy/anchor";
import { auth0 } from "@priemskiyyy/anchor-auth0";
import { crossTab, online, visibility } from "@priemskiyyy/anchor-browser";
import { createAuth0Client } from "@auth0/auth0-spa-js";

const client = await createAuth0Client({
  domain: "acme.eu.auth0.com",
  clientId: "dashboard-client-id",
});

export const anchor = new Anchor({
  adapter: auth0({ sdk: client }),
  hints: [visibility(), online(), crossTab({ name: "dashboard" })],
});
```

`visibility()` reads when the document becomes visible, `online()` when the browser comes back online, and `crossTab({ name })` when another tab of the same `name` posts that its session changed status or key. A hint is only a reason to read: the read that follows asks the provider, and the cross-tab message is the string `invalidate`, carrying no token, key or user. Without `document` and `window`, `visibility()` and `online()` install nothing, and `crossTab()` installs nothing where there is no `BroadcastChannel` (Node has one), so the same Anchor runs in tests and on a server. Use `crossTab()` where the SDK keeps tabs apart (auth0-spa-js's memory cache, a cookie session behind the HTTP adapter); Firebase, Supabase and Better Auth already tell their own tabs. On React Native, pass `appState({ sdk: AppState })` from `@priemskiyyy/anchor-react-native` (react-session skill).

### Write a hint of your own

```ts
import type { SyncHint } from "@priemskiyyy/anchor";

export const focus =
  (): SyncHint =>
  ({ sync }) => {
    window.addEventListener("focus", sync);

    return () => window.removeEventListener("focus", sync);
  };
```

A hint receives `{ sync, session }`. `sync()` never throws; a failed read lands in `anchor.diagnostics`. `session` is an observable of `{ status, key }` only. A hint that throws while it installs fails `start()` with `START_FAILED`. There is no background refresh scheduler: the SDK refreshes its own tokens.

### Dispose only where the Anchor's owner goes away

```ts
/// <reference types="vite/client" />
import { anchor } from "src/anchor";

if (import.meta.hot !== undefined) {
  import.meta.hot.dispose(() => {
    anchor.dispose();
  });
}
```

`dispose()` is synchronous and idempotent. It removes the adapter's listeners and the hints, rejects every pending start, read, token request and ending with `DISPOSED`, and leaves `anchor.session` at its last value. It never ends the session and never touches the SDK otherwise. Every later `start`, `sync`, `getToken` and `end` rejects with `DISPOSED`, so a disposed Anchor is finished: dispose in tests, on hot module replacement and when the application shuts down, never on sign-out or in a component. Members are arrow fields, so a destructured `sync` stays bound.

## Common Mistakes

### CRITICAL: Treating `initializing` or `unavailable` as signed out

Wrong:

```ts
import { anchor } from "src/anchor";

if (anchor.session.get().status !== "signed-in") {
  location.assign("/sign-in");
}
```

Correct:

```ts
import { anchor } from "src/anchor";

const stop = anchor.session.subscribe(() => {
  if (anchor.session.get().status === "signed-out") {
    location.assign("/sign-in");
  }
});
```

Right after `start()` the state is `initializing` while the SDK restores a stored session, and a provider that cannot be reached is `unavailable`. Redirecting or clearing user data on either signs real users out on a slow network. Source: docs/session-state.md.

### HIGH: Copying the session once instead of subscribing

Wrong:

```ts
import { anchor } from "src/anchor";

const state = anchor.session.get();
const userId =
  state.status === "signed-in" ? state.session.principal.subject : null;

export const getUserId = () => userId;
```

Correct:

```ts
import { anchor } from "src/anchor";

export const getUserId = () => {
  const state = anchor.session.get();

  return state.status === "signed-in" ? state.session.principal.subject : null;
};
```

A value copied at module load is `initializing`'s and never changes after a sign-in, sign-out or account switch. Read `get()` at the moment of the decision, or subscribe when something must update. Source: docs/session-state.md#observing-it.

### HIGH: Expecting `subscribe` to replay

`anchor.session.subscribe(listener)` never calls the listener with the current state. Code that initializes only inside the listener stays empty until the next change. Read `get()`, then subscribe. Source: src/types/ObservableValue.ts.

### HIGH: Forgetting `sync()` after a native call

With Auth0, react-native-auth0, the HTTP adapter or Auth.js in the same tab, a login through `anchor.native` changes nothing in Anchor until `await anchor.sync()`. Adding `sync()` after a native call on an adapter that observes is harmless. Source: docs/getting-started.md#sign-in-with-your-sdk.

### HIGH: Disposing on sign-out or in a component

Wrong:

```ts
import { anchor } from "src/anchor";

export const handleSignOutPress = () => {
  anchor.dispose();
};
```

`dispose()` signs nobody out, every later Anchor operation rejects with `DISPOSED`, and the next user's sign-in through `anchor.native` is never observed. React Strict Mode's simulated unmount would dispose an Anchor disposed in an effect cleanup. Sign out with `session.end()` (end-session skill) and leave disposal to the Anchor's owner. Source: docs/session-state.md#dispose.

### HIGH: Creating the Anchor inside a component or per call

A `new Anchor(...)` in a component body or a helper creates a new, never-started Anchor each time and loses every subscription. Create it once at module scope and hand it to the binding's provider. Source: docs/getting-started.md#create-an-anchor.

### MEDIUM: Blocking the page on `start()` or leaving it unhandled

In a browser, render at once: the bindings render `initializing` until the first state is known. Awaiting `start()` is right in a test, a script or a CLI. A fire-and-forget `start()` needs a `catch`, because it rejects with `START_FAILED`. Source: docs/react.md#set-it-up.

### MEDIUM: Polling `sync()` on a timer

A `setInterval(() => anchor.sync())` adds provider reads without adding evidence: the SDK refreshes its own tokens. Use `visibility()`, `online()`, `crossTab()` or `appState()`, which read only at moments a change could have happened. Source: docs/browser-lifecycle.md.

## Completion

- After `start()` resolves, `anchor.session.get().status` is not `initializing`.
- Every subscription created outside a component is stopped by its owner.
- Only `signed-out` leads to a sign-in screen; `unavailable` shows a retry that calls `sync()`.
- With an adapter that observes nothing, every native call that changes the session is followed by `await anchor.sync()`.
- `dispose()` appears only in tests, hot module replacement or application shutdown.
