---
name: end-session
description: "Use when adding a sign-out button or flow with
  @priemskiyyy/anchor: signing the user out with session.end(), telling the
  user what the sign-out achieved, finishing the identity provider's logout
  page, clearing the user's data after sign-out, handling a sign-out the
  provider refused, or signing out every device on purpose. Not for tokens
  (session-tokens) or disposing the Anchor (anchor-runtime)."
metadata:
  purpose: "Teach that session.end() ends exactly this session in this application and reports what it proved, so sign-out flows read the result, finish provider logout pages, and keep broader sign-outs as explicit provider calls instead of SDK defaults that sign out every device."
  type: core
  library: "@priemskiyyy/anchor"
  library_version: "0.1.1"
sources:
  - src/types/EndResult.ts
  - src/types/EndStep.ts
  - priemskiyyy/anchor:docs/ending-a-session.md
requires:
  - anchor-runtime
---

# Ending a session

Read anchor-runtime first. `session.end()` ends this session in this application. Each adapter calls its SDK's narrowest sign-out, and only while the SDK still holds this session's identity. It never signs out every device or the identity provider's own session behind your back, and it answers what it proved.

## Rules

- Sign out with `end()` on the session taken from the current state, never with the SDK's default sign-out. See [Setup](#setup).
- Route the user from the `signed-out` state, not from the click. See [Setup](#setup).
- Open `result.navigation.url` whenever it is not `null`. See [Read what the ending proved](#read-what-the-ending-proved).
- Catch `END_FAILED` and show that sign-out did not complete. See [Handle a failed or stale ending](#handle-a-failed-or-stale-ending).
- Capture the principal before the ending, and clear per-user data only once `local` is `completed`. See [Clear user data once the device is signed out](#clear-user-data-once-the-device-is-signed-out).
- Keep sign-outs broader than this session as explicit `anchor.native` calls. See [Sign out more broadly through the SDK on purpose](#sign-out-more-broadly-through-the-sdk-on-purpose).

## Setup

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

- A session in `action-required` can be ended too.
- `end()` rejects with `END_FAILED` when the sign-out failed and this device may still hold the session, so the handler reports it instead of leaving an unhandled rejection.
- When `local` is `completed` and the session is still current, Anchor publishes `signed-out` itself. The adapter's answer is the evidence.
- Every binding re-renders from that state, so route the user from `signed-out`, not from the click.

## Core Patterns

### Read what the ending proved

Use this when the UI tells the user what a sign-out achieved.

```ts
import type { EndResult, EndStep } from "@priemskiyyy/anchor";

const unfinishedEndings = {
  "not-applicable":
    "This session was no longer current, so nobody was signed out.",
  unknown: "This device may still be signed in.",
} satisfies Record<Exclude<EndStep, "completed">, string>;

const serverEndings = {
  completed: "Signed out here and on the server.",
  "not-applicable": "Signed out here. The provider keeps no server session.",
  unknown: "Signed out here. The server's session may last until it expires.",
} satisfies Record<EndStep, string>;

export const describeEnding = ({ local, remote, navigation }: EndResult) => {
  if (local !== "completed") {
    return unfinishedEndings[local];
  }

  if (navigation !== null) {
    return "Signed out here. Finishing with your identity provider.";
  }

  return serverEndings[remote];
};
```

| Field        | Values                                   | Meaning                                                                                                |
| ------------ | ---------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `local`      | `completed`, `not-applicable`, `unknown` | Whether this application, on this device, no longer holds the session                                  |
| `remote`     | `completed`, `not-applicable`, `unknown` | Whether the provider's server ended it too. It is `not-applicable` when the provider has no such step. |
| `navigation` | `{ url }` or `null`                      | A page the application must open to finish. Anchor never opens it.                                     |

- A partial success is an answer, not an error. `{ local: "completed", remote: "unknown" }` means the device is signed out, and the server's session may outlive it until it expires. Supabase, Clerk and Better Auth on React Native answer it when their server cannot be reached.
- Auth0, OpenID Connect, Keycloak and Okta answer a `navigation` page. Their own session survives until the browser visits it.

### Handle a failed or stale ending

Use this when a sign-out must survive a provider that refuses, or a session reference that is no longer current.

```ts
import { AnchorError } from "@priemskiyyy/anchor";
import type { AnchorSession } from "@priemskiyyy/anchor";

export const endSession = async <TUser, TProfile extends string>(
  session: AnchorSession<TUser, TProfile>,
) => {
  try {
    return await session.end();
  } catch (error) {
    if (error instanceof AnchorError && error.code === "END_FAILED") {
      console.warn("The provider refused to sign out", error.cause);

      return null;
    }

    throw error;
  }
};
```

| `end()` rejects with | When                                                                                                                   |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `END_FAILED`         | The adapter threw. The SDK's error is `error.cause`, and the session becomes usable again until a read says otherwise. |
| `UNSUPPORTED`        | The adapter has no `end`, such as an HTTP adapter without an `end` function.                                           |
| `DISPOSED`           | The Anchor was disposed.                                                                                               |

- A session that is no longer current resolves `{ local: "not-applicable", remote: "not-applicable", navigation: null }` without calling the adapter. So a stale reference can never sign out the next user.
- A second `end()` while one runs joins it. While it runs, the session's pending token requests reject with `SESSION_CHANGED`, and new ones are refused.

### Clear user data once the device is signed out

Use this when a sign-out must also remove caches or stored values that belong to the user.

```ts
import type { AnchorSession, Principal } from "@priemskiyyy/anchor";

export const signOutAndForget = async <TUser, TProfile extends string>(
  session: AnchorSession<TUser, TProfile>,
  clearUserData: (principal: Principal) => Promise<void>,
) => {
  const { principal } = session;
  const result = await session.end();

  if (result.local !== "completed") {
    return result;
  }

  await clearUserData(principal);

  return result;
};
```

- Take what identifies the user from the session before ending it. After a completed ending the state is `signed-out` and carries no principal.
- Clear only when `local` is `completed`. After `END_FAILED` or `unknown`, the user may still be signed in.

### Sign out more broadly through the SDK on purpose

Use this when the user asks to sign out every device, revoke every session or end a federated login.

```ts
import { Anchor } from "@priemskiyyy/anchor";
import { supabase } from "@priemskiyyy/anchor-supabase";
import { createClient } from "@supabase/supabase-js";

export const anchor = new Anchor({
  adapter: supabase({
    sdk: createClient("https://acme.supabase.co", "public-anon-key"),
  }),
});

export const signOutEverywhere = async () => {
  await anchor.native.auth.signOut({ scope: "global" });
};
```

| SDK                | Broader sign-out                                                    |
| ------------------ | ------------------------------------------------------------------- |
| Supabase           | `anchor.native.auth.signOut({ scope: "global" })`                   |
| Amplify            | `anchor.native.auth.signOut({ global: true })`                      |
| Clerk              | `anchor.native.signOut()`, for every session of a multi-session app |
| Better Auth        | `anchor.native.revokeOtherSessions()`                               |
| Microsoft Entra ID | `anchor.native.logoutRedirect()`                                    |
| react-native-auth0 | `anchor.native.webAuth.clearSession()`                              |
| Firebase           | The Admin SDK's `revokeRefreshTokens`, on your server               |

- These are provider operations with their own consequences, so they stay explicit native calls.
- A session ended this way reaches Anchor by push where the adapter observes, and after `anchor.sync()` where it does not.

## Common Mistakes

### CRITICAL: Calling the SDK's default sign-out for an ordinary sign-out

Wrong:

```ts
import { createClient } from "@supabase/supabase-js";

const client = createClient("https://acme.supabase.co", "public-anon-key");

await client.auth.signOut();
```

Correct:

```ts
import { anchor } from "src/anchor";

const state = anchor.session.get();

if (state.status === "signed-in" || state.status === "action-required") {
  const result = await state.session.end();

  if (result.navigation !== null) {
    location.assign(result.navigation.url);
  }
}
```

Several SDK defaults reach further than this session:

- supabase-js's `signOut()` defaults to the `global` scope and signs the user out on every device.
- Clerk's `signOut()` ends every session of a multi-session app and navigates.
- Keycloak's `logout()` navigates away.

`session.end()` uses each SDK's narrowest call. Source: docs/ending-a-session.md#what-each-adapter-answers.

### HIGH: Ignoring `result.navigation`

Wrong:

```ts
import type { AnchorSession } from "@priemskiyyy/anchor";

export const signOut = async <TUser, TProfile extends string>(
  session: AnchorSession<TUser, TProfile>,
) => {
  await session.end();
};
```

Correct:

```ts
import type { AnchorSession } from "@priemskiyyy/anchor";

export const signOut = async <TUser, TProfile extends string>(
  session: AnchorSession<TUser, TProfile>,
) => {
  const result = await session.end();

  if (result.navigation !== null) {
    location.assign(result.navigation.url);
  }
};
```

With Auth0, OpenID Connect, Keycloak and Okta, the provider's session survives until the browser opens `result.navigation.url`. So the next login silently signs the same user back in. Source: docs/ending-a-session.md#the-result.

### HIGH: Clearing data before the ending, or regardless of its result

Wrong:

```ts
import type { AnchorSession, Principal } from "@priemskiyyy/anchor";

export const signOut = async <TUser, TProfile extends string>(
  session: AnchorSession<TUser, TProfile>,
  clearUserData: (principal: Principal) => Promise<void>,
) => {
  await clearUserData(session.principal);
  await session.end();
};
```

Correct:

```ts
import type { AnchorSession, Principal } from "@priemskiyyy/anchor";

export const signOut = async <TUser, TProfile extends string>(
  session: AnchorSession<TUser, TProfile>,
  clearUserData: (principal: Principal) => Promise<void>,
) => {
  const { principal } = session;
  const result = await session.end();

  if (result.local === "completed") {
    await clearUserData(principal);
  }
};
```

Clearing caches or stored values before `end()` resolves, or after it rejected, leaves a signed-in user with no data. Reading the principal from `anchor.session.get()` after the ending finds `signed-out`, so capture it first. Source: docs/silo.md#signing-out.

### HIGH: Disposing the Anchor to sign out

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

`anchor.dispose()` signs nobody out and leaves the Anchor unusable. The next sign-in is never observed. Source: docs/ending-a-session.md#what-happens.

### MEDIUM: Treating `remote: "unknown"` as a failure

Firebase answers `remote: "not-applicable"`, and several adapters answer `remote: "unknown"` by design. When `local` is `completed` the device is signed out: do not show an error or retry. Only `local` speaks for the device. Amplify answers `local: "unknown"` when its `signOut()` returned without signing the device out, and react-native-auth0 when the device still holds the login after it was deleted. Source: docs/ending-a-session.md#the-result.

### MEDIUM: An unhandled `end()` in a click handler

`end()` can reject with `END_FAILED`. Catch it, as Setup does, rather than leaving an unhandled rejection. Show that sign-out did not complete, so the user does not believe they signed out. Source: docs/errors.md.

## Completion

- Run `grep -rnE "signOut|logout|clearSession|revoke" src`: every hit is a deliberate broader sign-out through `anchor.native`. If one serves an ordinary sign-out button, replace it with `end()` on the session from the current state.
- With Auth0, OpenID Connect, Keycloak or Okta, sign out and then sign in again: the identity provider asks for credentials. If it signs the same user straight back in, open `result.navigation.url` when it is not `null`.
- In a test, fail the ending (test-sessions skill): the user's data is still there and the UI says sign-out did not complete. If the data is gone, capture the principal first and clear only once `local` is `completed`.
- With an adapter that observes nothing, run a broader native sign-out: the signed-out screen appears without a reload. If it does not, add `await anchor.sync()` after the native call.
