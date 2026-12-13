---
name: clerk-adapter
description: "Use when connecting Clerk (@clerk/clerk-js 6, or Clerk Expo
  through getClerkInstance) to Anchor with @priemskiyyy/anchor-clerk:
  clerk({ sdk, user, tokens }), sessionToken({ template }) profiles, load()
  and start order, setActive() and organization switches as new sessions,
  pending sessions as action-required with choose-organization,
  reset-password or setup-mfa, impersonation, ending exactly one session
  without navigating, multi-session sign-out, and offline endings. Server
  requests use anchor-clerk-node."
metadata:
  purpose: "Teach how the Clerk adapter maps a loaded Clerk instance onto Anchor: every change is pushed, a pending session is action-required until its task is done, organization switches replace the session, and ending signs out exactly one session id without Clerk's navigation."
  type: core
  library: "@priemskiyyy/anchor-clerk"
  library_version: "0.1.1"
sources:
  - src/clerk.ts
  - priemskiyyy/anchor:docs/adapters/clerk.md
requires:
  - "@priemskiyyy/anchor#anchor-runtime"
---

# Clerk

Read anchor-runtime first. `@priemskiyyy/anchor-clerk` observes the Clerk instance your application loads: `@clerk/clerk-js` in the browser, or the instance Clerk Expo's `getClerkInstance()` returns on React Native. Signing in, `setActive()`, session tasks and Clerk's components stay with `anchor.native`, which is your instance. It supports clerk-js 6.

## Setup

```ts
// src/anchor.ts
import { Anchor } from "@priemskiyyy/anchor";
import { clerk, sessionToken } from "@priemskiyyy/anchor-clerk";
import { Clerk } from "@clerk/clerk-js";

const instance = new Clerk("pk_test_example");

export const anchor = new Anchor({
  adapter: clerk({
    sdk: instance,
    tokens: {
      api: sessionToken(),
      supabase: sessionToken({ template: "supabase" }),
    },
  }),
});

anchor.start().catch(reportError);
await instance.load();
```

| Option   | Default                          | What it does                                                         |
| -------- | -------------------------------- | -------------------------------------------------------------------- |
| `sdk`    | required                         | The Clerk instance you load, or the one `getClerkInstance()` returns |
| `user`   | a snapshot of the profile fields | `(user) => TUser`, mapping the Clerk user to plain data              |
| `tokens` | none                             | Token profiles, each `sessionToken({ template? })`                   |

Start Anchor before or after `load()`: it is `initializing` until `load()` finishes. A `load()` that fails, or a Clerk never loaded, makes the first state `unavailable`, never `signed-out`. On React Native, pass `getClerkInstance({ publishableKey })` from `@clerk/expo` as `sdk`; Anchor is `initializing` until `<ClerkProvider>` has loaded it.

## Core Patterns

### Let Clerk push every change

```ts
import { anchor } from "src/anchor";

export const switchOrganization = async (organizationId: string) => {
  await anchor.native.setActive({ organization: organizationId });
};
```

Sign-ins, `setActive()` switches of session or organization, completed tasks, sign-outs and token refreshes reach Anchor through Clerk's listener; nothing needs `anchor.sync()`. The context is the active organization, the Clerk session id and the impersonating actor, so an organization switch, a new sign-in or an impersonation is a new session with a new key: per-session caches and connections start over, and pending token requests of the old session reject with `SESSION_CHANGED`.

### Render a pending session's task

```ts
import { anchor } from "src/anchor";

export const getTaskScreen = () => {
  const state = anchor.session.get();

  if (state.status !== "action-required") {
    return null;
  }

  if (state.action.kind === "choose-organization") {
    return "/onboarding/organization";
  }

  if (state.action.kind === "reset-password") {
    return "/onboarding/password";
  }

  if (state.action.kind === "setup-mfa") {
    return "/onboarding/mfa";
  }

  return "/onboarding";
};
```

A Clerk session that is `pending` is `action-required` with `currentTask.key` as `action.kind`: `choose-organization`, `reset-password` or `setup-mfa`. It cannot mint tokens (`ACTION_REQUIRED`) and can be ended. The task's screens and calls stay with Clerk through `anchor.native`; completing the task is pushed like any other change.

### Mint the session token or a JWT template

`session.getToken(profile)` waits for Clerk to load, checks that Clerk's active session is still this session, calls that session's `getToken({ template, skipCache })`, and checks again once the token arrives, because clerk-js retries and reads the active organization on every try. The token's `kind` is `session-token` and its `scheme` is `Bearer`. A `null` from Clerk or any Clerk failure, such as its offline error, rejects with `TOKEN_FAILED`.

### End exactly this session

```ts
import { anchor } from "src/anchor";

export const signOut = async (goToSignIn: () => void) => {
  const state = anchor.session.get();

  if (state.status !== "signed-in" && state.status !== "action-required") {
    return;
  }

  const result = await state.session.end();

  if (result.local === "completed") {
    goToSignIn();
  }
};

export const signOutOfEverySession = () => anchor.native.signOut();
```

`session.end()` acts only while Clerk's active session is this session, calls `signOut(callback, { sessionId })` with a callback that does nothing, and answers `{ local: "completed", remote: "completed", navigation: null }`. Because of that callback it never navigates: route the user yourself. In a multi-session application only this session is removed; `anchor.native.signOut()` ends them all. Offline, clerk-js drops the session from the instance but keeps it on its client, so it comes back on the next load, and the answer is `remote: "unknown"`.

### Mapping

The principal is `https://` plus the instance's `frontendApi` (the `iss` of its tokens) as authority, `user.id` as subject and `null` as tenant. `user` is `{ id, externalId, username, firstName, lastName, fullName, imageUrl, primaryEmailAddress, primaryPhoneNumber }` with the email and phone as strings, or your mapper's result. `impersonated` is `true` while the session has an `actor`.

## Common Mistakes

### HIGH: Calling Clerk's `signOut()` for an ordinary sign-out

`anchor.native.signOut()` without arguments ends every session of a multi-session app, and without a callback it navigates to the after-sign-out URL before your code can react. Call `session.end()` and route from its result. Source: docs/adapters/clerk.md#ending-the-session.

### HIGH: Treating `action-required` as signed in or signed out

A pending Clerk session is neither: sending it to the app makes every token request reject with `ACTION_REQUIRED`, and sending it to sign-in loops. Render the task for `state.action.kind`. Source: docs/adapters/clerk.md#how-a-session-is-mapped.

### HIGH: Keeping data across an organization switch

Caches or connections keyed by the user id survive `setActive({ organization })` and show the previous organization's data. Key them by `session.key`, which changes on every organization switch. Source: docs/session-identity.md#the-security-context.

### MEDIUM: Reading the token from `instance.session` directly

`anchor.native.session?.getToken()` mints for whichever session and organization are active when it runs. Use `session.getToken(profile)`, which refuses after a switch. Source: docs/adapters/clerk.md#tokens.

### MEDIUM: Expecting the user mapper's metadata by default

The default user leaves out metadata, dates and other resources. Pass a `user` mapper that returns the plain fields you need, such as `publicMetadata`. Source: docs/adapters/clerk.md#how-a-session-is-mapped.

## Completion

- The Clerk instance is loaded with `load()` or by `<ClerkProvider>`, and the same instance is the adapter's `sdk`.
- Screens render `action-required` with the Clerk task named in `action.kind`.
- Per-session data is keyed by `session.key`, so organization switches start over.
- Sign-out calls `session.end()` and routes the user from its result; `anchor.native.signOut()` appears only where every session must end.
