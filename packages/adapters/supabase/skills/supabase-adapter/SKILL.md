---
name: supabase-adapter
description: "Use when setting up Anchor over Supabase Auth (supabase-js 2)
  with @priemskiyyy/anchor-supabase: signing in through the client,
  calling your API or edge functions with the session's access token,
  signing out of this session or of every device on purpose, mapping the
  Supabase user, or keeping tokens fresh on React Native. Not for server
  requests (server-sessions, with anchor-supabase-node), token handling in
  general (session-tokens) or sign-out flows in general (end-session)."
metadata:
  purpose: "Teach how the Supabase adapter maps one supabase-js client onto Anchor: sign-in stays with the client through anchor.native, every auth event is pushed, tokens come from the session that asked, and sign-out ends only this session instead of the global default."
  type: core
  library: "@priemskiyyy/anchor-supabase"
  library_version: "0.3.2"
sources:
  - src/supabase.ts
  - priemskiyyy/anchor:docs/adapters/supabase.md
requires:
  - "@priemskiyyy/anchor#anchor-runtime"
---

# Supabase

Read anchor-runtime first. `@priemskiyyy/anchor-supabase` observes the supabase-js client your application created. It supports supabase-js 2.27 or later within version 2, in browsers, React Native and Expo, and Node.

## Rules

- Sign in and run other auth flows through `anchor.native.auth`, which is your client. The adapter never creates the client and never signs anyone in. See [Sign in through the client](#sign-in-through-the-client).
- Never call `anchor.sync()` after an auth event: every change is pushed. See [Sign in through the client](#sign-in-through-the-client).
- Mint with `session.getToken(profile)` and send `token.scheme`; never read `auth.getSession()` for API calls. See [Mint the session's access token](#mint-the-sessions-access-token).
- Sign out with `session.end()`, which uses the local scope. Call `signOut({ scope: "global" })` only to sign out every device. See [End this session or every session on purpose](#end-this-session-or-every-session-on-purpose).
- On React Native, keep supabase-js auto refresh in the app and add the foreground hint. See [Setup](#setup).

## Setup

```ts
// src/anchor.ts
import { Anchor } from "@priemskiyyy/anchor";
import { accessToken, supabase } from "@priemskiyyy/anchor-supabase";
import { createClient } from "@supabase/supabase-js";

const client = createClient("https://acme.supabase.co", "public-anon-key");

export const anchor = new Anchor({
  adapter: supabase({ sdk: client, tokens: { api: accessToken() } }),
});
```

| Option   | Default            | What it does                                               |
| -------- | ------------------ | ---------------------------------------------------------- |
| `sdk`    | required           | The client `createClient()` returned                       |
| `user`   | the session's user | `(user) => TUser`, mapping the Supabase user to plain data |
| `tokens` | none               | Token profiles, each `accessToken()`                       |

On React Native:

- supabase-js's own `startAutoRefresh()` and `stopAutoRefresh()` around `AppState` changes stay in your application, as Supabase's guide shows. The adapter does not call them.
- The hint `({ sync }) => pulse.on("foreground", () => sync())` over a Pulse from `@priemskiyyy/pulse` makes the Anchor read again in the foreground (react-session skill).

### How a session is mapped

| Session field | Comes from                                                                                   |
| ------------- | -------------------------------------------------------------------------------------------- |
| authority     | `supabase`, because supabase-js exposes no project URL and the Anchor does not decode tokens |
| subject       | `session.user.id`                                                                            |
| tenant        | Always `null`                                                                                |
| context       | None                                                                                         |
| `user`        | A frozen copy of `session.user`, or your mapper's result                                     |
| `guest`       | `session.user.is_anonymous`                                                                  |

## Core Patterns

### Sign in through the client

Use this for every sign-in method supabase-js offers: magic links, passwords, OAuth or anonymous sign-in.

```ts
import { anchor } from "src/anchor";

export const sendMagicLink = async (email: string) => {
  const { error } = await anchor.native.auth.signInWithOtp({ email });

  if (error !== null) {
    throw error;
  }
};
```

- Every change reaches the Anchor through `onAuthStateChange`. The events are `SIGNED_IN`, `SIGNED_OUT`, `TOKEN_REFRESHED`, `USER_UPDATED`, `PASSWORD_RECOVERY` and `MFA_CHALLENGE_VERIFIED`.
- The first state comes from `auth.getSession()`. An error there makes it `unavailable`, never `signed-out`.
- A first read that takes longer than the Anchor's timeout is `unavailable` too, and the session appears as soon as supabase-js answers.
- A token refresh with an unchanged user publishes nothing. `USER_UPDATED` keeps the session's key and updates its user.

### Mint the session's access token

Use this for every request to your API or a Supabase edge function.

```ts
import type { AnchorSession } from "@priemskiyyy/anchor";

export const callEdgeFunction = async <TUser>(
  session: AnchorSession<TUser, "api">,
) => {
  const token = await session.getToken("api");

  return fetch("https://acme.supabase.co/functions/v1/report", {
    headers: { authorization: `${token.scheme ?? "Bearer"} ${token.value}` },
  });
};
```

- `getToken` reads `auth.getSession()` and checks that it still belongs to the session's user.
- A forced request checks first and only then calls `auth.refreshSession()`, so it never refreshes another user's session.
- The token's `kind` is `access-token` and its `scheme` is the session's `token_type`.
- A refresh refused because the session is over rejects with `INTERACTION_REQUIRED`: sign the user in again. The state can stay `signed-in` until the access token expires.
- Any other supabase-js error rejects with `TOKEN_FAILED` and that error as `cause`.

### End this session or every session on purpose

Use this for a sign-out button, and for a separate "sign out everywhere" action.

```ts
import { anchor } from "src/anchor";

export const signOut = async () => {
  const state = anchor.session.get();

  if (state.status === "signed-in") {
    await state.session.end();
  }
};

export const signOutEverywhere = async () => {
  await anchor.native.auth.signOut({ scope: "global" });
};
```

- `session.end()` calls `auth.signOut({ scope: "local" })` only while supabase-js still holds the session's user. That revokes this session on the server and clears it here.
- It answers `{ local: "completed", remote: "completed", navigation: null }`.
- When Supabase cannot be reached, supabase-js still clears the session here, and the answer has `remote: "unknown"`. Treat that as signed out on this device.
- `END_FAILED` means supabase-js still holds the session, and it stays. That includes offline once the access token has expired, because supabase-js has to refresh it first.
- A global sign-out stays an explicit native call.

## Common Mistakes

### CRITICAL: Calling `auth.signOut()` with its default scope

Wrong:

```ts
import { anchor } from "src/anchor";

export const handleSignOutPress = async () => {
  await anchor.native.auth.signOut();
};
```

Correct:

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

supabase-js's `signOut()` defaults to the `global` scope and revokes every session of the user on every device. Source: docs/adapters/supabase.md#ending-the-session.

### HIGH: Reading `auth.getSession()` for API calls

Wrong:

```ts
import { anchor } from "src/anchor";

export const callEdgeFunction = async () => {
  const { data } = await anchor.native.auth.getSession();

  if (data.session === null) {
    return null;
  }

  return fetch("https://acme.supabase.co/functions/v1/report", {
    headers: {
      authorization: `${data.session.token_type} ${data.session.access_token}`,
    },
  });
};
```

Correct:

```ts
import type { AnchorSession } from "@priemskiyyy/anchor";

export const callEdgeFunction = async <TUser>(
  session: AnchorSession<TUser, "api">,
) => {
  const token = await session.getToken("api");

  return fetch("https://acme.supabase.co/functions/v1/report", {
    headers: { authorization: `${token.scheme ?? "Bearer"} ${token.value}` },
  });
};
```

A helper that reads the client before each request sends whoever holds the client at that moment, including a user who signed in after the request started. Mint on the session the work belongs to. Source: docs/adapters/supabase.md#tokens.

### MEDIUM: Hard-coding `Bearer`

The token's `scheme` is the session's `token_type`. Build the header from `token.scheme ?? "Bearer"`. Source: docs/adapters/supabase.md#tokens.

### MEDIUM: Expecting the adapter to manage auto refresh on React Native

Supabase's React Native setup starts and stops auto refresh with `AppState`, so tokens refresh while the app is in the foreground. The Anchor's foreground hint only reads again. It never calls `startAutoRefresh` or `stopAutoRefresh`, so keep those calls in the application. Source: docs/adapters/supabase.md#behavior.

## Completion

- `grep -rn "createClient" src` finds one supabase-js client, passed as `sdk`, and sign-in flows call `anchor.native.auth`. If it fails, pass that one client to the adapter.
- `grep -rn "auth.signOut" src` finds only `signOut({ scope: "global" })` behind a "sign out everywhere" action. If it fails, call `session.end()` for an ordinary sign-out.
- `grep -rnE "getSession|Bearer " src` finds no token read for API calls and no hard-coded scheme. If it fails, mint with `session.getToken(profile)` and build the header from `token.scheme`.
- On React Native, background the app and return: tokens keep refreshing and the state reads again. If it fails, start and stop supabase-js auto refresh with `AppState` and add the foreground hint.
