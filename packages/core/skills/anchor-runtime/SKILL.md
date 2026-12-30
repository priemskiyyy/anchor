---
name: anchor-runtime
description: "Use when setting up Anchor over the auth SDK an app already uses
  with @priemskiyyy/anchor: creating and starting the Anchor, showing the
  right screen while the session restores, is signed out, needs a step or
  cannot be reached, following the session outside components, reading the
  session again after a sign-in through the SDK, when the tab wakes up, comes
  online or another tab signs out, writing a custom hint, or disposing the
  Anchor in tests and hot reload. Not for tokens (session-tokens), sign-out
  (end-session) or components (react-session and the other framework skills)."
metadata:
  purpose: "Teach the lifecycle of one Anchor: who creates, starts and disposes it, how code outside components observes anchor.session through subscriptions instead of copied values, what each session state proves, and when the provider must be read again."
  type: core
  library: "@priemskiyyy/anchor"
  library_version: "0.3.1"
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

## Rules

- Create one Anchor at module scope, and start it at the app entry without awaiting it. See [Setup](#setup).
- Branch on all five states, end with `assertNever`, and send the user to sign in only on `signed-out`. See [Branch on all five states](#branch-on-all-five-states).
- Outside components, read `anchor.session.get()` first and then subscribe; inside components, use the binding. See [Observe the session outside components](#observe-the-session-outside-components).
- Run sign-in and every other provider flow through `anchor.native`, then `await anchor.sync()` when the adapter observes nothing. See [Read again after a native call the adapter cannot hear](#read-again-after-a-native-call-the-adapter-cannot-hear).
- Read the provider again at wake-up moments with hints, never on a timer. See [Read again when the page wakes up](#read-again-when-the-page-wakes-up).
- Dispose the Anchor only in tests, on hot module replacement or at shutdown. See [Dispose the Anchor only when its owner goes away](#dispose-the-anchor-only-when-its-owner-goes-away).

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

Code that renders or acts per state covers every state and ends with `assertNever`, so a state added later fails the build until it gets its own branch:

```ts
// src/assertNever.ts
export const assertNever = (value: never): never => {
  throw new Error(`Unhandled: ${JSON.stringify(value)}`);
};
```

- Constructing an Anchor and its adapter reads nothing, subscribes to nothing and touches no SDK. So it is safe at module scope, and in a module a server imports.
- `start()` opens the adapter and resolves once the first state is known, whatever it is. Concurrent and later calls return the same promise.
- `start()` rejects only with `START_FAILED` or `DISPOSED`. `START_FAILED` means the adapter or a hint could not open, and a later `start()` tries again.
- Create one Anchor per browser tab or app. A server reads each request with `@priemskiyyy/anchor-server` instead (server-sessions skill).

| Option    | Default  | Meaning                                                                                                                        |
| --------- | -------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `adapter` | required | One provider adapter over the SDK you created, such as `firebase({ sdk })`                                                     |
| `timeout` | 10000    | Milliseconds one adapter call may take: a whole number from 1 to 2147483647, or the constructor throws `INVALID_CONFIGURATION` |
| `hints`   | none     | Reasons to read the provider again, installed by `start()` and removed by `dispose()`                                          |

## Core Patterns

### Branch on all five states

Use this when code outside a component decides what to show or do for the current session.

```ts
import { anchor } from "src/anchor";
import { assertNever } from "src/assertNever";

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

  if (state.status === "signed-in") {
    return `Signed in as ${state.session.principal.subject}`;
  }

  return assertNever(state);
};
```

| `status`          | Carries                       | What it proves                                                                                  |
| ----------------- | ----------------------------- | ----------------------------------------------------------------------------------------------- |
| `initializing`    | nothing                       | The first resolution has not finished. It never comes back once left.                           |
| `signed-out`      | nothing                       | The provider positively said there is no session, or this app's `end()` completed locally.      |
| `signed-in`       | `session`                     | The session: `key`, `principal`, `user`, `guest`, `impersonated`, `getToken`, `end`.            |
| `action-required` | `session`, `action: { kind }` | The provider blocks the session on a step; it cannot mint tokens and can be ended.              |
| `unavailable`     | `error`, an `AnchorError`     | Nobody can say who is there (`READ_FAILED`, `TIMEOUT`, `INVALID_ANSWER`). It is not a sign-out. |

- Only `signed-out` justifies a sign-in screen.
- Show a loading state for `initializing` and a retry for `unavailable`.

### Observe the session outside components

Use this when a module outside the component tree must follow the session, such as analytics or a realtime client.

```ts
import { anchor } from "src/anchor";

export const trackSessionStatus = (track: (status: string) => void) => {
  track(anchor.session.get().status);

  return anchor.session.subscribe(() => {
    track(anchor.session.get().status);
  });
};
```

- `get()` answers the current state synchronously: a frozen object that keeps its reference until something in it changes. A state that stays structurally equal, such as a token refresh for the same user, notifies nobody.
- `subscribe(listener)` calls the listener after every later change, never at once, and returns the function that stops it. So read `get()` first when the current value matters.
- The listener receives no argument: read `get()` inside it. A listener that throws is isolated and rethrown in a microtask.
- In components, use the binding (react-session, vue-session, solid-session, svelte-session). It subscribes for you.

### Read again after a native call the adapter cannot hear

Use this when the app signs in, links an account or runs any other provider flow.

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

| `sync()` rejects with                        | When                                                                        |
| -------------------------------------------- | --------------------------------------------------------------------------- |
| `NOT_STARTED`                                | It is called before `start()`                                               |
| `DISPOSED`                                   | It is called after `dispose()`                                              |
| `READ_FAILED`, `TIMEOUT` or `INVALID_ANSWER` | Its read fails, unless a newer push superseded that read, which resolves it |

- `anchor.native` is the SDK you passed to the adapter, typed as your own and available before `start()`. Sign-in, account linking, MFA and every other provider flow go through it.
- Most adapters observe their SDK and hear such calls themselves, as Firebase's `onIdTokenChanged` does here. Auth0, react-native-auth0, HTTP, and Auth.js within the same tab emit nothing, so they need `await anchor.sync()` after every native call that changes the session. Each adapter's page says which kind it is.
- `sync()` reads the provider again and resolves once a read that started after the call settles. Bursts collapse: at most one read runs and one waits.
- A failed read after the first resolution leaves the state as it was. Only when the answer names another person than the one shown and cannot be used, because the `user` mapper threw, does the state become `unavailable`. While the state is `unavailable`, the next successful read replaces it, so a retry button is `sync()`.

### Read again when the page wakes up

Use this when the SDK cannot tell the app about changes made while the tab slept, was offline or another tab signed in or out.

```ts
import { Anchor } from "@priemskiyyy/anchor";
import { auth0 } from "@priemskiyyy/anchor-auth0";
import { crossTab, online } from "@priemskiyyy/anchor-browser";
import { Pulse } from "@priemskiyyy/pulse";
import { browser } from "@priemskiyyy/pulse/browser";
import { createAuth0Client } from "@auth0/auth0-spa-js";

const pulse = new Pulse({ adapter: browser() });

pulse.start();

const client = await createAuth0Client({
  domain: "acme.eu.auth0.com",
  clientId: "dashboard-client-id",
});

export const anchor = new Anchor({
  adapter: auth0({ sdk: client }),
  hints: [
    ({ sync }) => pulse.on("foreground", () => sync()),
    online(),
    crossTab({ name: "dashboard" }),
  ],
});
```

| Hint                          | Reads again when                                                                                     | Does nothing when               |
| ----------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------- |
| `pulse.on("foreground", ...)` | The page was hidden and is shown again                                                               | The Pulse was not started       |
| `online()`                    | The browser comes back online                                                                        | There is no document and window |
| `crossTab({ name })`          | Another tab of the same name opens signed in, changes its session's status or key, or signs out late | There is no `BroadcastChannel`  |

- A hint is only a reason to read: the read that follows asks the provider. The cross-tab message is the string `invalidate`, carrying no token, key or user.
- Node has a `BroadcastChannel`, and the other two hints do nothing there, so the same Anchor runs in tests and on a server.
- Use `crossTab()` where the SDK keeps tabs apart: auth0-spa-js's memory cache, or a cookie session behind the HTTP adapter. Firebase, Supabase and Better Auth already tell their own tabs.
- Start the Pulse once, at the entry of the application.
- On React Native, the hint is the same line over a Pulse with the `reactNative` adapter (react-session skill).

### Write a hint of your own

Use this when the app knows a moment the session may have changed that no built-in hint covers.

```ts
import type { SyncHint } from "@priemskiyyy/anchor";

export const focus =
  (): SyncHint =>
  ({ sync }) => {
    window.addEventListener("focus", sync);

    return () => window.removeEventListener("focus", sync);
  };
```

- A hint receives `{ sync, session, onLateEnd }`. Its `session` is an observable of `{ status, key }` only. `onLateEnd?.(listener)` hears a sign-out that lands after Anchor stopped waiting for it, and answers its removal.
- Its `sync()` never throws: a failed read lands in `anchor.diagnostics`.
- A hint that throws while it installs fails `start()` with `START_FAILED`.
- There is no background refresh scheduler: the SDK refreshes its own tokens.

### Dispose the Anchor only when its owner goes away

Use this in tests, on hot module replacement and at application shutdown, never on sign-out or in a component.

```ts
/// <reference types="vite/client" />
import { anchor } from "src/anchor";

if (import.meta.hot !== undefined) {
  import.meta.hot.dispose(() => {
    anchor.dispose();
  });
}
```

- `dispose()` is synchronous and idempotent. It removes the adapter's listeners and the hints, and leaves `anchor.session` at its last value.
- It rejects every pending start, read, token request and ending with `DISPOSED`. Every later start, read, token request and ending rejects with `DISPOSED` too, so a disposed Anchor is finished.
- It never ends the session and never touches the SDK otherwise.
- Members are arrow fields, so a destructured `sync` stays bound.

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

Wrong:

```ts
import { anchor } from "src/anchor";

export const showStatus = (render: (status: string) => void) =>
  anchor.session.subscribe(() => {
    render(anchor.session.get().status);
  });
```

Correct:

```ts
import { anchor } from "src/anchor";

export const showStatus = (render: (status: string) => void) => {
  render(anchor.session.get().status);

  return anchor.session.subscribe(() => {
    render(anchor.session.get().status);
  });
};
```

`anchor.session.subscribe(listener)` never calls the listener with the current state. Code that initializes only inside the listener stays empty until the next change. Source: src/types/ObservableValue.ts.

### HIGH: Forgetting `sync()` after a native call

Wrong:

```ts
import { Anchor } from "@priemskiyyy/anchor";
import { auth0 } from "@priemskiyyy/anchor-auth0";
import { createAuth0Client } from "@auth0/auth0-spa-js";

const client = await createAuth0Client({
  domain: "acme.eu.auth0.com",
  clientId: "dashboard-client-id",
});
const anchor = new Anchor({ adapter: auth0({ sdk: client }) });

export const signIn = async () => {
  await anchor.native.loginWithPopup();
};
```

Correct:

```ts
import { Anchor } from "@priemskiyyy/anchor";
import { auth0 } from "@priemskiyyy/anchor-auth0";
import { createAuth0Client } from "@auth0/auth0-spa-js";

const client = await createAuth0Client({
  domain: "acme.eu.auth0.com",
  clientId: "dashboard-client-id",
});
const anchor = new Anchor({ adapter: auth0({ sdk: client }) });

export const signIn = async () => {
  await anchor.native.loginWithPopup();
  await anchor.sync();
};
```

With Auth0, react-native-auth0, the HTTP adapter or Auth.js in the same tab, a login through `anchor.native` changes nothing in Anchor until `await anchor.sync()`. Adding `sync()` after a native call on an adapter that observes is harmless. Source: docs/getting-started.md#sign-in-with-your-sdk.

### HIGH: Disposing on sign-out or in a component

Wrong:

```ts
import { anchor } from "src/anchor";

export const handleSignOutPress = () => {
  anchor.dispose();
};
```

Correct:

```ts
import { anchor } from "src/anchor";

export const handleSignOutPress = () => {
  const state = anchor.session.get();

  if (state.status !== "signed-in" && state.status !== "action-required") {
    return;
  }

  state.session.end().catch(reportError);
};
```

`dispose()` signs nobody out, every later Anchor operation rejects with `DISPOSED`, and the next user's sign-in through `anchor.native` is never observed. React Strict Mode's simulated unmount would dispose an Anchor disposed in an effect cleanup, so sign out with `session.end()` (end-session skill) and leave disposal to the Anchor's owner. Source: docs/session-state.md#dispose.

### HIGH: Creating the Anchor inside a component or per call

Wrong:

```ts
import { Anchor } from "@priemskiyyy/anchor";
import { firebase } from "@priemskiyyy/anchor-firebase";
import { getAuth } from "firebase/auth";

export const getStatus = () => {
  const anchor = new Anchor({ adapter: firebase({ sdk: getAuth() }) });

  return anchor.session.get().status;
};
```

Correct:

```ts
import { anchor } from "src/anchor";

export const getStatus = () => anchor.session.get().status;
```

A `new Anchor(...)` in a component body or a helper creates a new, never-started Anchor each time and loses every subscription. Create it once at module scope and hand it to the binding's provider. Source: docs/getting-started.md#create-an-anchor.

### MEDIUM: Blocking the page on `start()` or leaving it unhandled

In a browser, render at once: the bindings render `initializing` until the first state is known. Awaiting `start()` is right in a test, a script or a CLI. A fire-and-forget `start()` needs a catch, because it rejects with `START_FAILED`: write `anchor.start().catch(reportError)`. Source: docs/react.md#set-it-up.

### MEDIUM: Polling `sync()` on a timer

A `setInterval(() => anchor.sync())` adds provider reads without adding evidence: the SDK refreshes its own tokens. Use the hints instead, which read only at moments a change could have happened. In a browser these are the return to the foreground of a Pulse, `online()` and `crossTab()`. On React Native it is the return to the foreground. Source: docs/browser-lifecycle.md.

## Completion

- In a test over the mock adapter, `await anchor.start()` and then read `anchor.session.get().status`: it is not `initializing`. If it is, the first read never settled; settle or fail it (test-sessions skill), or check the adapter's `read`.
- Run `grep -rn "session.subscribe" src`: every hit outside a component keeps its stop function, and its owner calls it when it goes away. If one discards it inside code that runs more than once, keep the stop function and call it on teardown.
- Load the app with the network offline: it shows the retry for `unavailable`, and its button calls `sync()`. If it shows the sign-in screen, the code treats `unavailable` or `initializing` as signed out; branch on `signed-out` only.
- With an adapter that observes nothing, sign in through `anchor.native`: the signed-in screen appears without a reload. If it does not, add `await anchor.sync()` after the native call.
- Run `grep -rn "dispose()" src`: hits appear only in tests, the hot module replacement block or shutdown code. Otherwise, remove the call and sign out with `session.end()`.
