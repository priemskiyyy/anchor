---
name: end-session
description: "Use when signing a user out with Anchor (@priemskiyyy/anchor):
  a sign-out button or flow calling session.end(), reading its EndResult
  (local, remote, navigation), opening the provider's logout page when the
  result names one, clearing per-user data only after the ending completed,
  handling END_FAILED and UNSUPPORTED, or signing out every device or the
  identity provider through anchor.native. Not for tokens (session-tokens)
  or disposing an Anchor (anchor-runtime)."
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

A session in `action-required` can be ended too. `end()` rejects with `END_FAILED` when the provider refused, so the handler reports it instead of leaving an unhandled rejection. When `local` is `completed` and the session is still current, Anchor publishes `signed-out` itself; the adapter's answer is the evidence. Every binding re-renders from that state, so route the user from `signed-out`, not from the click.

## Core Patterns

### Read what the ending proved

```ts
import type { EndResult } from "@priemskiyyy/anchor";

export const describeEnding = ({ local, remote, navigation }: EndResult) => {
  if (local !== "completed") {
    return "This device may still be signed in.";
  }

  if (navigation !== null) {
    return "Signed out here. Finishing with your identity provider.";
  }

  return remote === "completed"
    ? "Signed out here and on the server."
    : "Signed out on this device.";
};
```

| Field        | Values                                   | Meaning                                                                                         |
| ------------ | ---------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `local`      | `completed`, `not-applicable`, `unknown` | Whether this application, on this device, no longer holds the session                           |
| `remote`     | `completed`, `not-applicable`, `unknown` | Whether the provider's server ended it too; `not-applicable` when the provider has no such step |
| `navigation` | `{ url }` or `null`                      | A page the application must open to finish; Anchor never opens it                               |

A partial success is an answer, not an error: `{ local: "completed", remote: "unknown" }` means the device is signed out and the server's session may outlive it until it expires. Auth0, OpenID Connect, Keycloak and Okta answer a `navigation` page; their own session survives until the browser visits it.

### Handle failure and stale references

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

- `END_FAILED`: the adapter threw; the SDK's error is `error.cause`, and the session becomes usable again until a read says otherwise.
- `UNSUPPORTED`: the adapter has no `end` (an HTTP adapter without an `end` function).
- `DISPOSED`: the Anchor was disposed.
- A session that is no longer current resolves `{ local: "not-applicable", remote: "not-applicable", navigation: null }` without calling the adapter, so a stale reference can never sign out the next user.
- A second `end()` while one runs joins it. While it runs, the session's pending token requests reject with `SESSION_CHANGED` and new ones are refused.

### Clear per-user data once the device is signed out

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

Take what identifies the user from the session before ending it: after a completed ending the state is `signed-out` and carries no principal. Clear only when `local` is `completed`; after `END_FAILED` or `unknown` the user may still be signed in.

### Sign out more broadly through the SDK, on purpose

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

Signing out every device, revoking every session or ending a federated login are provider operations with their own consequences, so they stay explicit native calls: Supabase `auth.signOut({ scope: "global" })`, Amplify `anchor.native.auth.signOut({ global: true })`, Clerk `anchor.native.signOut()` for every session of a multi-session app, Better Auth `anchor.native.revokeOtherSessions()`, Microsoft Entra ID `anchor.native.logoutRedirect()`, react-native-auth0 `anchor.native.webAuth.clearSession()`, and Firebase's Admin SDK `revokeRefreshTokens` on your server. A session ended this way reaches Anchor by push where the adapter observes, and after `anchor.sync()` where it does not.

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

if (state.status === "signed-in") {
  await state.session.end();
}
```

Several SDK defaults reach further than this session: supabase-js's `signOut()` defaults to the `global` scope and signs the user out on every device, Clerk's `signOut()` ends every session of a multi-session app and navigates, and Keycloak's `logout()` navigates away. `session.end()` uses each SDK's narrowest call. Source: docs/ending-a-session.md#what-each-adapter-answers.

### HIGH: Ignoring `result.navigation`

With Auth0, OpenID Connect, Keycloak and Okta the provider's session survives until the browser opens `result.navigation.url`, so the next login silently signs the same user back in. Open the page when it is not `null`. Source: docs/ending-a-session.md#the-result.

### HIGH: Clearing data before the ending, or regardless of its result

Clearing caches or stored values before `end()` resolves, or after it rejected, leaves a signed-in user with no data, and reading the principal from `anchor.session.get()` after the ending finds `signed-out`. Capture the principal, await `end()`, then clear when `local` is `completed`. Source: docs/silo.md#signing-out.

### HIGH: Disposing the Anchor to sign out

`anchor.dispose()` signs nobody out and leaves the Anchor unusable; the next sign-in is never observed. Use `session.end()`. Source: docs/ending-a-session.md#what-happens.

### MEDIUM: Treating `remote: "unknown"` as a failure

Firebase answers `remote: "not-applicable"` and several adapters answer `remote: "unknown"` by design. When `local` is `completed` the device is signed out; do not show an error or retry. Only `local` speaks for the device: Amplify answers `local: "unknown"` when its `signOut()` returned without signing the device out. Source: docs/ending-a-session.md#the-result.

### MEDIUM: An unhandled `end()` in a click handler

`end()` can reject with `END_FAILED`. Catch it, as Setup does, rather than leaving an unhandled rejection, and show that sign-out did not complete, so the user does not believe they signed out. Source: docs/errors.md.

## Completion

- Every sign-out calls `end()` on the session taken from the current state, never the SDK's default sign-out.
- A non-null `result.navigation.url` is opened.
- Per-user data is cleared only after `local` is `completed`, with the principal captured before the ending.
- Broader sign-outs are explicit `anchor.native` calls, followed by `anchor.sync()` on adapters that observe nothing.
