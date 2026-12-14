---
name: clerk-adapter
description: "Use when setting up Anchor over Clerk (@clerk/clerk-js 6, or
  Clerk Expo through getClerkInstance) with @priemskiyyy/anchor-clerk:
  loading Clerk and starting Anchor, switching organizations, rendering a
  pending session's task, getting a session token or a JWT template, or
  signing out of one session in a multi-session app. Not for server
  requests (server-sessions, with anchor-clerk-node), token handling in
  general (session-tokens) or sign-out flows in general (end-session)."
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

Read anchor-runtime first. `@priemskiyyy/anchor-clerk` observes the Clerk instance your application loads: `@clerk/clerk-js` in the browser, or the instance Clerk Expo's `getClerkInstance()` returns on React Native. It supports clerk-js 6.

## Rules

- Sign in, call `setActive()`, complete session tasks and render Clerk's components through `anchor.native`, which is your instance. See [Let Clerk push every change](#let-clerk-push-every-change).
- Never call `anchor.sync()`: Clerk pushes every change. See [Let Clerk push every change](#let-clerk-push-every-change).
- Render the Clerk task for `action-required`; it is neither signed in nor signed out. See [Render a pending session's task](#render-a-pending-sessions-task).
- Key per-session data by `session.key`, which changes on every organization switch. See [Let Clerk push every change](#let-clerk-push-every-change).
- Mint with `session.getToken(profile)`, never `anchor.native.session?.getToken()`. See [Mint the session token or a JWT template](#mint-the-session-token-or-a-jwt-template).
- Sign out with `session.end()` and route the user yourself. Keep `anchor.native.signOut()` for ending every session. See [End exactly this session](#end-exactly-this-session).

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

- Start the Anchor before or after `load()`. It is `initializing` until `load()` finishes.
- A `load()` that fails, or a Clerk never loaded, makes the first state `unavailable`, never `signed-out`.
- On React Native, pass `getClerkInstance({ publishableKey })` from `@clerk/expo` as `sdk`. The Anchor is `initializing` until `<ClerkProvider>` has loaded it.

### How a session is mapped

| Session field  | Comes from                                                                     |
| -------------- | ------------------------------------------------------------------------------ |
| authority      | `https://` plus the instance's `frontendApi`, which is the `iss` of its tokens |
| subject        | `user.id`                                                                      |
| tenant         | Always `null`                                                                  |
| context        | The active organization, the Clerk session id and the impersonating actor      |
| `user`         | The default fields below, or your mapper's result                              |
| `impersonated` | `true` while the session has an `actor`                                        |

The default `user` holds these fields, with the email and phone as strings:

- `id`, `externalId` and `username`
- `firstName`, `lastName` and `fullName`
- `imageUrl`
- `primaryEmailAddress` and `primaryPhoneNumber`

## Core Patterns

### Let Clerk push every change

Use this for any change of who is signed in or in which organization: a sign-in, a `setActive()` switch, a completed task or a sign-out.

```ts
import { anchor } from "src/anchor";

export const switchOrganization = async (organizationId: string) => {
  await anchor.native.setActive({ organization: organizationId });
};
```

- These reach the Anchor through Clerk's listener: sign-ins, `setActive()` switches of session or organization, completed tasks, sign-outs and token refreshes.
- An organization switch, a new sign-in or an impersonation is a new session with a new key, because each changes the context.
- Per-session caches and connections start over, and pending token requests of the old session reject with `SESSION_CHANGED`.

### Render a pending session's task

Use this where screens are chosen from the state, so a session with an unfinished Clerk task lands on that task.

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

- A Clerk session that is `pending` is `action-required` with `currentTask.key` as `action.kind`: `choose-organization`, `reset-password` or `setup-mfa`. `action.kind` is a plain string, so the last `/onboarding` catches a task Clerk adds later.
- It cannot mint tokens (`ACTION_REQUIRED`) and can be ended.
- The task's screens and calls stay with Clerk through `anchor.native`. Completing the task is pushed like any other change.

### Mint the session token or a JWT template

Use this for every request that carries a Clerk token. Declare a `sessionToken({ template })` profile per JWT template.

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

- `session.getToken(profile)` waits for Clerk to load and checks that Clerk's active session is still this session.
- It calls that session's `getToken({ template, skipCache })`, then checks again once the token arrives, because clerk-js retries and reads the active organization on every try.
- The token's `kind` is `session-token` and its `scheme` is `Bearer`.
- A `null` from Clerk or any Clerk failure, such as its offline error, rejects with `TOKEN_FAILED`.

### End exactly this session

Use this for an ordinary sign-out button, in a single-session or a multi-session app.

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

- `session.end()` acts only while Clerk's active session is this session. It calls `signOut(callback, { sessionId })` with a callback that does nothing.
- It answers `{ local: "completed", remote: "completed", navigation: null }`. Because of that callback it never navigates: route the user yourself.
- In a multi-session app only this session is removed. `anchor.native.signOut()` ends them all.
- Offline, clerk-js drops the session from the instance but keeps it on its client, so it comes back on the next load, and the answer is `remote: "unknown"`.

## Common Mistakes

### HIGH: Calling Clerk's `signOut()` for an ordinary sign-out

Wrong:

```ts
import { anchor } from "src/anchor";

export const handleSignOutPress = () => {
  anchor.native.signOut().catch(reportError);
};
```

Correct:

```ts
import { anchor } from "src/anchor";

export const handleSignOutPress = (goToSignIn: () => void) => {
  const state = anchor.session.get();

  if (state.status !== "signed-in" && state.status !== "action-required") {
    return;
  }

  state.session
    .end()
    .then((result) => {
      if (result.local === "completed") {
        goToSignIn();
      }
    })
    .catch(reportError);
};
```

`anchor.native.signOut()` without arguments ends every session of a multi-session app. Without a callback it also navigates to the after-sign-out URL before your code can react. Source: docs/adapters/clerk.md#ending-the-session.

### HIGH: Treating `action-required` as signed in or signed out

Wrong:

```ts
import { anchor } from "src/anchor";

export const getStartScreen = () => {
  const state = anchor.session.get();

  if (state.status === "initializing") {
    return "/loading";
  }

  if (state.status === "unavailable") {
    return "/offline";
  }

  if (state.status === "signed-out") {
    return "/sign-in";
  }

  return "/projects";
};
```

Correct:

```ts
import { anchor } from "src/anchor";
import { assertNever } from "src/assertNever";

export const getStartScreen = () => {
  const state = anchor.session.get();

  if (state.status === "initializing") {
    return "/loading";
  }

  if (state.status === "unavailable") {
    return "/offline";
  }

  if (state.status === "signed-out") {
    return "/sign-in";
  }

  if (state.status === "action-required") {
    return `/onboarding/${state.action.kind}`;
  }

  if (state.status === "signed-in") {
    return "/projects";
  }

  return assertNever(state);
};
```

A pending Clerk session is neither. Sending it to the app makes every token request reject with `ACTION_REQUIRED`, and sending it to sign-in loops. `assertNever`, the helper from anchor-runtime's Setup, makes a state added later fail the build until it gets its own screen. Source: docs/adapters/clerk.md#how-a-session-is-mapped.

### HIGH: Keeping data across an organization switch

Wrong:

```ts
import type { AnchorSession } from "@priemskiyyy/anchor";
import type { ClerkSessionUser } from "@priemskiyyy/anchor-clerk";

export const getCacheKey = (session: AnchorSession<ClerkSessionUser, "api">) =>
  session.user.id;
```

Correct:

```ts
import type { AnchorSession } from "@priemskiyyy/anchor";
import type { ClerkSessionUser } from "@priemskiyyy/anchor-clerk";

export const getCacheKey = (session: AnchorSession<ClerkSessionUser, "api">) =>
  session.key;
```

Caches or connections keyed by the user id survive `setActive({ organization })` and show the previous organization's data. `session.key` changes on every organization switch. Source: docs/session-identity.md#the-security-context.

### MEDIUM: Reading the token from `instance.session` directly

`anchor.native.session?.getToken()` mints for whichever session and organization are active when it runs. Use `session.getToken(profile)`, which refuses after a switch. Source: docs/adapters/clerk.md#tokens.

### MEDIUM: Expecting the user mapper's metadata by default

The default user leaves out metadata, dates and other resources. Pass a `user` mapper that returns the plain fields you need, such as `publicMetadata`. Source: docs/adapters/clerk.md#how-a-session-is-mapped.

## Completion

- `grep -rnE "new Clerk|getClerkInstance" src` finds one instance, passed as the adapter's `sdk` and loaded with `load()` or by `<ClerkProvider>`. If it fails, pass the instance you load, not a second one.
- Sign in with a Clerk user that has a pending task: the app shows that task's screen, not the app and not sign-in. If it fails, branch on `action-required` and render `state.action.kind`.
- Switch organization: per-session data reloads for the new organization. If it fails, key caches and connections by `session.key`.
- `grep -rnE "native\.signOut|native\.session" src` finds `signOut()` only where every session must end, and no token read from `native.session`. If it fails, call `session.end()`, route from its result, and mint with `session.getToken(profile)`.
