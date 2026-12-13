---
name: supabase-adapter
description: "Use when connecting Supabase Auth (supabase-js 2) to Anchor with
  @priemskiyyy/anchor-supabase: supabase({ sdk, user, tokens }),
  accessToken() profiles, signing in through anchor.native.auth, what
  onAuthStateChange pushes, the access token's token_type scheme, forced
  refresh, ending with the local sign-out scope instead of supabase-js's
  global default, global sign-out on purpose, and auto refresh on React
  Native. Server requests use anchor-supabase-node."
metadata:
  purpose: "Teach how the Supabase adapter maps one supabase-js client onto Anchor: sign-in stays with the client through anchor.native, every auth event is pushed, tokens come from the session that asked, and sign-out ends only this session instead of the global default."
  type: core
  library: "@priemskiyyy/anchor-supabase"
  library_version: "0.1.1"
sources:
  - src/supabase.ts
  - priemskiyyy/anchor:docs/adapters/supabase.md
requires:
  - "@priemskiyyy/anchor#anchor-runtime"
---

# Supabase

Read anchor-runtime first. `@priemskiyyy/anchor-supabase` observes the supabase-js client your application created. It never creates the client and never signs anyone in: that stays with `anchor.native`, which is your client. It supports supabase-js 2.27 or later within version 2, in browsers, React Native and Expo, and Node.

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

## Core Patterns

### Sign in through the client

```ts
import { anchor } from "src/anchor";

export const sendMagicLink = async (email: string) => {
  const { error } = await anchor.native.auth.signInWithOtp({ email });

  if (error !== null) {
    throw error;
  }
};
```

Every change reaches Anchor through `onAuthStateChange`: `SIGNED_IN`, `SIGNED_OUT`, `TOKEN_REFRESHED`, `USER_UPDATED`, `PASSWORD_RECOVERY` and `MFA_CHALLENGE_VERIFIED`; none needs `anchor.sync()`. The first state comes from `auth.getSession()`, and an error there makes it `unavailable`, never `signed-out`. A token refresh with an unchanged user publishes nothing; `USER_UPDATED` keeps the session's key and updates its user.

### Mint the session's access token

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

`getToken` reads `auth.getSession()` and checks that it still belongs to the session's user. A forced request checks first and only then calls `auth.refreshSession()`, so it never refreshes another user's session. The token's `kind` is `access-token` and its `scheme` is the session's `token_type`. A supabase-js error rejects with `TOKEN_FAILED` and that error as `cause`.

### End this session, or every session on purpose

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

`session.end()` calls `auth.signOut({ scope: "local" })` only while supabase-js still holds the session's user, which revokes this session on the server and clears it here, and answers `{ local: "completed", remote: "completed", navigation: null }`. An error rejects with `END_FAILED` and the session stays until a read says otherwise. A global sign-out stays an explicit native call.

### Mapping

The principal is `supabase` as authority (supabase-js exposes no project URL, and Anchor does not decode tokens), `session.user.id` as subject and `null` as tenant; there is no context. `user` is a frozen copy of `session.user` or your mapper's result, and `guest` is `session.user.is_anonymous`.

### React Native

On React Native, supabase-js's own `startAutoRefresh()` and `stopAutoRefresh()` around `AppState` changes stay in your application, as Supabase's guide shows; the adapter does not call them. The `appState()` hint from `@priemskiyyy/anchor-react-native` makes Anchor read again in the foreground.

## Common Mistakes

### CRITICAL: Calling `auth.signOut()` with its default scope

Wrong:

```ts
import { anchor } from "src/anchor";

export const handleSignOutPress = async () => {
  await anchor.native.auth.signOut();
};
```

Correct: `state.session.end()`, as above. supabase-js's `signOut()` defaults to the `global` scope and revokes every session of the user on every device. Source: docs/adapters/supabase.md#ending-the-session.

### HIGH: Reading `auth.getSession()` for API calls

A helper that calls `client.auth.getSession()` before each request sends whoever holds the client at that moment, including a user who signed in after the request started. Mint with `session.getToken(profile)` on the session the work belongs to. Source: docs/adapters/supabase.md#tokens.

### MEDIUM: Hard-coding `Bearer`

The token's `scheme` is the session's `token_type`. Build the header from `token.scheme ?? "Bearer"`. Source: docs/adapters/supabase.md#tokens.

### MEDIUM: Expecting the adapter to manage auto refresh on React Native

Supabase's React Native setup starts and stops auto refresh with `AppState`, so tokens refresh while the app is in the foreground. Anchor's `appState()` hint only reads again; it never calls `startAutoRefresh` or `stopAutoRefresh`, so keep those calls in the application. Source: docs/adapters/supabase.md#behavior.

## Completion

- One supabase-js client, passed as `sdk`; sign-in and other flows run through `anchor.native.auth`.
- Sign-out calls `session.end()`; `signOut({ scope: "global" })` appears only where every device must be signed out.
- API calls mint with `session.getToken(profile)` and use `token.scheme`.
- React Native apps start and stop supabase-js auto refresh with `AppState`.
