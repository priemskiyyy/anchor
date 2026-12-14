---
name: session-tokens
description: "Use when calling an API with a token from an Anchor session
  (@priemskiyyy/anchor): declaring token profiles on the adapter,
  session.getToken(profile, { signal, forceRefresh }), retrying a 401 with a
  forced refresh, handling SESSION_CHANGED, INTERACTION_REQUIRED,
  ACTION_REQUIRED and TOKEN_FAILED, giving an API client, a query or a
  realtime connection the token of its own session, or scoping caches and
  stored data by session.key or by the principal. Not for sign-out
  (end-session) or for creating the Anchor (anchor-runtime)."
metadata:
  purpose: "Teach that tokens are asked of the session object they belong to, at the moment a request needs one, so work started for one user can never complete with another user's token, and that per-session caches are keyed by session.key while durable per-user data is keyed by the principal."
  type: core
  library: "@priemskiyyy/anchor"
  library_version: "0.1.1"
sources:
  - src/types/AnchorSession.ts
  - src/types/GetTokenOptions.ts
  - src/types/Token.ts
  - priemskiyyy/anchor:docs/token-profiles.md
  - priemskiyyy/anchor:docs/session-identity.md
  - priemskiyyy/anchor:docs/errors.md
requires:
  - anchor-runtime
---

# Tokens and per-session work

Read anchor-runtime first. A signed-in session carries `getToken(profile, options)`. The token it mints belongs to that session: if the user signs out, or someone else signs in, while the request runs, it rejects with `SESSION_CHANGED` instead of resolving for whoever is signed in now.

## Setup

Declare the profiles on the adapter. The names are yours, and they type `getToken`:

```ts
// src/anchor.ts
import { Anchor } from "@priemskiyyy/anchor";
import { accessToken, auth0 } from "@priemskiyyy/anchor-auth0";
import { createAuth0Client } from "@auth0/auth0-spa-js";

const client = await createAuth0Client({
  domain: "acme.eu.auth0.com",
  clientId: "dashboard-client-id",
});

export const anchor = new Anchor({
  adapter: auth0({
    sdk: client,
    tokens: {
      api: accessToken({ audience: "https://api.example.com" }),
      billing: accessToken({
        audience: "https://billing.example.com",
        scope: "read:invoices",
      }),
    },
  }),
});
```

`session.getToken("api")` and `session.getToken("billing")` type-check; any other name is a type error, and at runtime a rejection with `INVALID_CONFIGURATION`. Each adapter has its own profile helpers (`idToken()` for Firebase, `accessToken()` for Supabase, `sessionToken({ template })` for Clerk, one function per profile for HTTP); Better Auth and Auth.js use the session cookie and declare none by default.

## Core Patterns

### Ask the session for a token when the request runs

```ts
import type { AnchorSession } from "@priemskiyyy/anchor";
import { z } from "zod";

const projectsSchema = z.array(z.object({ id: z.string(), name: z.string() }));

export const getProjects = async <TUser>(
  session: AnchorSession<TUser, "api">,
  signal: AbortSignal,
) => {
  const token = await session.getToken("api", { signal });

  const response = await fetch("https://api.example.com/projects", {
    headers: { authorization: `${token.scheme ?? "Bearer"} ${token.value}` },
    signal,
  });

  return projectsSchema.parse(await response.json());
};
```

A token is `{ value, kind, scheme }`. `kind` is `access-token`, `id-token`, `session-token` or the adapter's own; `scheme` is what the provider names, such as `Bearer` or `DPoP`, or `null`. Anchor never decodes a token, never attaches it to a request and keeps none once the request settles: caching and refresh are the SDK's, so asking again is cheap. Concurrent callers of the same session, profile and `forceRefresh` share one request.

Pass the session object from the state you branched on (`state.session`, a binding's `RegisteredSession`, a route loader's argument) to the code that needs tokens, as `getProjects` takes it.

### Retry a refused token once with a forced refresh

```ts
import type { AnchorSession } from "@priemskiyyy/anchor";

export const fetchWithToken = async <TUser>(
  session: AnchorSession<TUser, "api">,
  url: string,
  signal: AbortSignal,
) => {
  const token = await session.getToken("api", { signal });
  const response = await fetch(url, {
    headers: { authorization: `${token.scheme ?? "Bearer"} ${token.value}` },
    signal,
  });

  if (response.status !== 401) {
    return response;
  }

  const fresh = await session.getToken("api", { signal, forceRefresh: true });

  return fetch(url, {
    headers: { authorization: `${fresh.scheme ?? "Bearer"} ${fresh.value}` },
    signal,
  });
};
```

`forceRefresh: true` asks the SDK to skip its cache. A forced request never joins a normal one and is never joined by one. An adapter whose SDK cannot honor it rejects with `UNSUPPORTED`.

### Handle each rejection by code

```ts
import { AnchorError } from "@priemskiyyy/anchor";
import type { AnchorSession, Token } from "@priemskiyyy/anchor";

export const getApiToken = async <TUser>(
  session: AnchorSession<TUser, "api">,
  showSignInAgain: () => void,
): Promise<Token | null> => {
  try {
    return await session.getToken("api");
  } catch (error) {
    if (!(error instanceof AnchorError)) {
      throw error;
    }

    if (error.code === "SESSION_CHANGED" || error.code === "ABORTED") {
      return null;
    }

    if (error.code === "INTERACTION_REQUIRED") {
      showSignInAgain();

      return null;
    }

    throw error;
  }
};
```

| Code                                           | Meaning                                                                             | Do                                                       |
| ---------------------------------------------- | ----------------------------------------------------------------------------------- | -------------------------------------------------------- |
| `SESSION_CHANGED`                              | The session was replaced, ended or is ending, or the SDK already holds someone else | Drop the work; the new session starts its own            |
| `ABORTED`                                      | This caller's `signal` aborted; it carries no cause                                 | Nothing                                                  |
| `INTERACTION_REQUIRED`                         | The provider needs the user first (Auth0 `login_required`, MSAL interaction)        | Start the SDK's login or consent through `anchor.native` |
| `ACTION_REQUIRED`                              | The state is `action-required`                                                      | Let the user finish `state.action.kind`                  |
| `UNSUPPORTED`                                  | The adapter cannot mint, or cannot honor `forceRefresh`                             | Fix the setup                                            |
| `TOKEN_FAILED`                                 | Any other failure; the SDK's error is `error.cause`                                 | Report, retry later                                      |
| `TIMEOUT`, `DISPOSED`, `INVALID_CONFIGURATION` | The call outlived `timeout`, the Anchor was disposed, or the profile is undeclared  | Report                                                   |

### Give a long-lived client its own session's tokens

```ts
import { anchor } from "src/anchor";
import type { AnchorSession } from "@priemskiyyy/anchor";

const openConnection = <TUser>(session: AnchorSession<TUser, "api">) => {
  const socket = new WebSocket("wss://realtime.example.com/connection");

  socket.addEventListener("open", () => {
    session
      .getToken("api")
      .then((token) => {
        socket.send(
          JSON.stringify({ type: "authenticate", token: token.value }),
        );
      })
      .catch(() => socket.close());
  });

  return socket;
};

export const connectEachSession = () => {
  let connection: { key: string; socket: WebSocket } | null = null;

  const follow = () => {
    const state = anchor.session.get();
    const session = state.status === "signed-in" ? state.session : null;

    if (session?.key === connection?.key) {
      return;
    }

    connection?.socket.close();
    connection =
      session === null
        ? null
        : { key: session.key, socket: openConnection(session) };
  };

  follow();
  const stop = anchor.session.subscribe(follow);

  return () => {
    stop();
    connection?.socket.close();
  };
};
```

Call `connectEachSession()` once at the application's entry and keep its stop function for shutdown. `subscribe` calls its listener only after a change, never at once, so `follow()` runs first for the session that is already there. A connection, SDK client or retry loop created for one session keeps that session's `getToken`; a socket whose token request rejects (`SESSION_CHANGED` after a switch) closes instead of staying open unauthenticated. Once another user signs in, its token request rejects with `SESSION_CHANGED` instead of minting the new user's token for the old connection. `getToken` and `end` are the same functions across the updates of one session.

### Key per-session caches by `session.key`, durable data by the principal

```ts
import type { Principal } from "@priemskiyyy/anchor";
import { anchor } from "src/anchor";

export const getUserScope = ({ authority, tenant, subject }: Principal) =>
  ["users", authority, ...(tenant === null ? [] : [tenant]), subject]
    .map(encodeURIComponent)
    .join(":");

const projectsBySession = new Map<string, Promise<Response>>();

anchor.session.subscribe(() => {
  const state = anchor.session.get();
  const key = state.status === "signed-in" ? state.session.key : null;

  for (const cachedKey of projectsBySession.keys()) {
    if (cachedKey !== key) {
      projectsBySession.delete(cachedKey);
    }
  }
});
```

`session.key` is random and changes exactly when the security context does: another user, tenant, organization, provider session, guest upgrade or impersonation. It stays while the user's data changes and while the status moves between `signed-in` and `action-required`. It is also new after every sign-out and sign-in, page load and app restart, so it is the scope for in-memory caches, queries (`queryKey: ["projects", session.key]`), realtime connections and drafts, and the wrong key for preferences that should survive a restart: scope those by the principal (`authority`, `tenant`, `subject`), encoded as above. The key is an identifier, not a secret.

## Common Mistakes

### CRITICAL: A token callback that reads the current session when it runs

Wrong:

```ts
import { anchor } from "src/anchor";

export const getToken = async () => {
  const state = anchor.session.get();

  if (state.status !== "signed-in") {
    throw new Error("Signed out");
  }

  return (await state.session.getToken("api")).value;
};
```

Correct: capture the session the connection or request was created for, as in `openConnection(session)` above.

A callback handed to a realtime client or a retrying API client runs later. Reading `anchor.session.get()` at that moment mints for whoever is signed in by then, so a connection opened for Ada authenticates as Grace. Source: docs/simulcast.md, docs/session-identity.md#the-security-context.

### CRITICAL: Storing or caching tokens

Do not keep a token in `localStorage`, a store, a module variable or a cache entry. It can outlive its session and reach the next user. Ask the session for a token each time a request needs one; the SDK caches. Source: docs/security.md#tokens-and-credentials.

### HIGH: Caching data without the session's key

A query cache keyed by `["projects"]`, or by an email, serves one user's data to the next after an account or organization switch. Key per-session data by `session.key`, and drop entries for other keys. Source: docs/session-identity.md#the-key.

### HIGH: Reporting `SESSION_CHANGED` as a failure

`SESSION_CHANGED` means the work belonged to a session that is gone; retrying it would act for the wrong user. Drop it silently. Source: docs/errors.md#recovering.

### HIGH: Assuming a bearer JWT

Hard-coding `Bearer`, or decoding `token.value` to decide anything, breaks on providers that answer otherwise. Auth0, OpenID Connect and Okta can answer `DPoP`, Amplify's ID token has no scheme, and Anchor never decodes tokens. Use `token.scheme ?? "Bearer"` and let your backend verify the token. Source: docs/token-profiles.md#asking-for-a-token.

### MEDIUM: Using `session.key` for durable per-user storage

A store scoped by `session.key` orphans its values on every restart and sign-in. Scope durable values by the principal. Source: docs/session-identity.md#the-key.

### MEDIUM: Minting while rendering

`getToken` belongs in query functions, loaders, event handlers and the code that opens a connection. Calling it during render starts or joins a token request on every render, and every render after that request settles starts another. Source: docs/react.md#use-the-session.

## Completion

- Every `getToken` call is made on a session object taken from the state it belongs to, never from a fresh `anchor.session.get()` inside a long-lived callback.
- No token is written to storage, a module variable or a cache.
- `SESSION_CHANGED` and `ABORTED` are dropped; `INTERACTION_REQUIRED` leads to the SDK's own login through `anchor.native`.
- Per-session caches and connections are keyed by `session.key`; durable per-user data by the principal.
