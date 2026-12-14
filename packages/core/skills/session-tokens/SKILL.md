---
name: session-tokens
description: "Use when calling an API with a token from the signed-in session
  with @priemskiyyy/anchor: declaring token profiles, getting a token when a
  request runs, retrying a 401 with a fresh token, handling a token request
  that failed because the user switched, must log in again or must finish a
  step, giving a realtime connection or SDK client the tokens of its own
  session, or scoping caches and stored data to the session or to the user.
  Not for sign-out (end-session) or creating the Anchor (anchor-runtime)."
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

## Rules

- Ask the session for a token when the request runs, and keep none. See [Ask the session for a token when the request runs](#ask-the-session-for-a-token-when-the-request-runs).
- Hand the session object to code that needs tokens, and never read `anchor.session.get()` inside a long-lived callback. See [Give a long-lived client the tokens of its own session](#give-a-long-lived-client-the-tokens-of-its-own-session).
- Retry a 401 once with `forceRefresh: true`. See [Retry a refused token once with a forced refresh](#retry-a-refused-token-once-with-a-forced-refresh).
- Drop `SESSION_CHANGED` and `ABORTED` silently, and answer `INTERACTION_REQUIRED` with the SDK's login. See [Handle each rejection by code](#handle-each-rejection-by-code).
- Send `token.scheme ?? "Bearer"`, never a hard-coded `Bearer`. See [Ask the session for a token when the request runs](#ask-the-session-for-a-token-when-the-request-runs).
- Key per-session caches by `session.key` and durable per-user data by the principal. See [Key per-session caches by session key and durable data by the principal](#key-per-session-caches-by-session-key-and-durable-data-by-the-principal).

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

- `session.getToken("api")` and `session.getToken("billing")` type-check. Any other name is a type error, and at runtime a rejection with `INVALID_CONFIGURATION`.
- Better Auth and Auth.js use the session cookie and declare no profile by default.

| Adapter     | Profile helpers                     |
| ----------- | ----------------------------------- |
| Firebase    | `idToken()`                         |
| Supabase    | `accessToken()`                     |
| Auth0       | `accessToken({ audience, scope })`  |
| Clerk       | `sessionToken({ template })`        |
| HTTP        | One function per profile            |
| Better Auth | None by default: the session cookie |
| Auth.js     | None by default: the session cookie |

## Core Patterns

### Ask the session for a token when the request runs

Use this when a request to your API needs a token.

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

| Token field | Holds                                                                                   |
| ----------- | --------------------------------------------------------------------------------------- |
| `value`     | The token itself                                                                        |
| `kind`      | `access-token`, `id-token`, `session-token` or the adapter's own kind                   |
| `scheme`    | The scheme the provider names, such as `Bearer` or `DPoP`, or `null` when it names none |

- Anchor never decodes a token, never attaches it to a request and keeps none once the request settles. Caching and refresh are the SDK's, so asking again is cheap.
- Concurrent callers of the same session, profile and `forceRefresh` share one request.
- Pass the session object from the state you branched on to the code that needs tokens, as `getProjects` takes it. That object is `state.session`, a binding's `RegisteredSession` or a route loader's argument.

### Retry a refused token once with a forced refresh

Use this when the API answers 401 to a token the SDK served from its cache.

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

- `forceRefresh: true` asks the SDK to skip its cache.
- A forced request never joins a normal one and is never joined by one.
- An adapter whose SDK cannot honor it rejects with `UNSUPPORTED`.

### Handle each rejection by code

Use this when code must react to a token request that failed.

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

Every other code is rethrown on purpose, for the caller to handle as the table says.

| Code                    | Meaning                                                                                    | Do                                                       |
| ----------------------- | ------------------------------------------------------------------------------------------ | -------------------------------------------------------- |
| `SESSION_CHANGED`       | The session was replaced, ended or is ending, or the SDK already holds someone else        | Drop the work; the new session starts its own            |
| `ABORTED`               | This caller's `signal` aborted; it carries no cause                                        | Nothing                                                  |
| `INTERACTION_REQUIRED`  | The provider needs the user first, such as Auth0's `login_required` or an MSAL interaction | Start the SDK's login or consent through `anchor.native` |
| `ACTION_REQUIRED`       | The state is `action-required`                                                             | Let the user finish `state.action.kind`                  |
| `UNSUPPORTED`           | The adapter cannot mint, or cannot honor `forceRefresh`                                    | Fix the setup                                            |
| `TOKEN_FAILED`          | Any other failure; the SDK's error is `error.cause`                                        | Report, retry later                                      |
| `TIMEOUT`               | The call outlived `timeout`                                                                | Report                                                   |
| `DISPOSED`              | The Anchor was disposed                                                                    | Report                                                   |
| `INVALID_CONFIGURATION` | The profile is undeclared                                                                  | Report                                                   |

### Give a long-lived client the tokens of its own session

Use this when a realtime connection, an SDK client or a retry loop outlives a single request.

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

- Call `connectEachSession()` once at the app entry, and keep its stop function for shutdown. `subscribe` calls its listener only after a change, never at once, so `follow()` runs first for the session that is already there.
- A connection, SDK client or retry loop created for one session keeps that session's `getToken`.
- Once another user signs in, the old connection's token request rejects with `SESSION_CHANGED` instead of minting the new user's token. A socket whose token request rejects closes instead of staying open unauthenticated.
- `getToken` and `end` are the same functions across the updates of one session.

### Key per-session caches by session key and durable data by the principal

Use this when data is cached in memory or stored for a user.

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
  const key =
    state.status === "signed-in" || state.status === "action-required"
      ? state.session.key
      : null;

  for (const cachedKey of projectsBySession.keys()) {
    if (cachedKey !== key) {
      projectsBySession.delete(cachedKey);
    }
  }
});
```

- `session.key` is random and changes exactly when the security context does: another user, tenant, organization or provider session, a guest upgrade, or an impersonation.
- It stays while the user's data changes, and while the status moves between `signed-in` and `action-required`.
- It is also new after every sign-out and sign-in, page load and app restart.
- The key is an identifier, not a secret.

| Data                                                       | Scope it by                                                                      |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------- |
| In-memory caches, queries, realtime connections and drafts | `session.key`, as in `queryKey: ["projects", session.key]`                       |
| Preferences and other values that should survive a restart | The principal (`authority`, `tenant`, `subject`), encoded as `getUserScope` does |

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

Correct:

```ts
import type { AnchorSession } from "@priemskiyyy/anchor";

export const createTokenGetter =
  <TUser>(session: AnchorSession<TUser, "api">) =>
  async () =>
    (await session.getToken("api")).value;
```

A callback handed to a realtime client or a retrying API client runs later. Reading `anchor.session.get()` at that moment mints for whoever is signed in by then, so a connection opened for Ada authenticates as Grace. Capture the session the connection was created for, as `openConnection(session)` does. Source: docs/simulcast.md, docs/session-identity.md#the-security-context.

### CRITICAL: Storing or caching tokens

Wrong:

```ts
import type { AnchorSession } from "@priemskiyyy/anchor";

export const rememberToken = async <TUser>(
  session: AnchorSession<TUser, "api">,
) => {
  const token = await session.getToken("api");

  localStorage.setItem("token", token.value);
};
```

Correct:

```ts
import type { AnchorSession } from "@priemskiyyy/anchor";

export const getAuthorization = async <TUser>(
  session: AnchorSession<TUser, "api">,
  signal: AbortSignal,
) => {
  const token = await session.getToken("api", { signal });

  return `${token.scheme ?? "Bearer"} ${token.value}`;
};
```

A token kept in `localStorage`, a store, a module variable or a cache entry can outlive its session and reach the next user. Ask the session each time a request needs one: the SDK caches. Source: docs/security.md#tokens-and-credentials.

### HIGH: Caching data without the session's key

Wrong:

```ts
import type { AnchorSession } from "@priemskiyyy/anchor";

const projectsCache = new Map<string, Promise<Response>>();

export const loadProjects = <TUser>(
  session: AnchorSession<TUser, "api">,
  load: (session: AnchorSession<TUser, "api">) => Promise<Response>,
) => {
  const projects = projectsCache.get("projects") ?? load(session);

  projectsCache.set("projects", projects);

  return projects;
};
```

Correct:

```ts
import type { AnchorSession } from "@priemskiyyy/anchor";

const projectsBySession = new Map<string, Promise<Response>>();

export const loadProjects = <TUser>(
  session: AnchorSession<TUser, "api">,
  load: (session: AnchorSession<TUser, "api">) => Promise<Response>,
) => {
  const projects = projectsBySession.get(session.key) ?? load(session);

  projectsBySession.set(session.key, projects);

  return projects;
};
```

A cache keyed by `"projects"`, or by an email, serves one user's data to the next after an account or organization switch. Key it by `session.key`, and drop entries for other keys as the subscription in the key pattern does. Source: docs/session-identity.md#the-key.

### HIGH: Reporting `SESSION_CHANGED` as a failure

Wrong:

```ts
import type { AnchorSession } from "@priemskiyyy/anchor";

export const getBillingToken = async <TUser>(
  session: AnchorSession<TUser, "billing">,
) => {
  try {
    return await session.getToken("billing");
  } catch (error) {
    reportError(error);

    return null;
  }
};
```

Correct:

```ts
import { AnchorError } from "@priemskiyyy/anchor";
import type { AnchorSession } from "@priemskiyyy/anchor";

export const getBillingToken = async <TUser>(
  session: AnchorSession<TUser, "billing">,
) => {
  try {
    return await session.getToken("billing");
  } catch (error) {
    if (error instanceof AnchorError && error.code === "SESSION_CHANGED") {
      return null;
    }

    throw error;
  }
};
```

`SESSION_CHANGED` means the work belonged to a session that is gone. Reporting or retrying it would act for the wrong user, so drop it silently. Source: docs/errors.md#recovering.

### HIGH: Assuming a bearer JWT

Wrong:

```ts
import type { Token } from "@priemskiyyy/anchor";

export const toAuthorization = (token: Token) => `Bearer ${token.value}`;
```

Correct:

```ts
import type { Token } from "@priemskiyyy/anchor";

export const toAuthorization = (token: Token) =>
  `${token.scheme ?? "Bearer"} ${token.value}`;
```

Hard-coding `Bearer`, or decoding `token.value` to decide anything, breaks on providers that answer otherwise. Auth0, OpenID Connect and Okta can answer `DPoP`, Amplify's ID token has no scheme, and Anchor never decodes tokens, so let your backend verify the token. Source: docs/token-profiles.md#asking-for-a-token.

### MEDIUM: Using `session.key` for durable per-user storage

A store scoped by `session.key` orphans its values on every restart and sign-in. Scope durable values by the principal. Source: docs/session-identity.md#the-key.

### MEDIUM: Minting while rendering

`getToken` belongs in query functions, loaders, event handlers and the code that opens a connection. Calling it during render starts or joins a token request on every render, and every render after that request settles starts another. Source: docs/react.md#use-the-session.

## Completion

- Run `grep -rn "anchor.session.get()" src`: no hit sits inside a callback handed to a realtime client, an SDK or a retrying API client. If one does, capture the session when the client is created and call its `getToken`.
- Run `grep -rnE "localStorage|sessionStorage" src` and read every module that calls `getToken`: no token value is written to storage, a module variable or a cache. If one is, ask the session each time a request needs a token.
- In a test, switch users while a token request is held (test-sessions skill): the work is dropped and nothing is reported. If an error is reported, return early on `SESSION_CHANGED` and `ABORTED`.
- Make the SDK need a login, such as Auth0's `login_required`: the app starts the SDK's login through `anchor.native`. If it shows an error instead, handle `INTERACTION_REQUIRED` as the codes table says.
- Run `grep -rn "queryKey" src`: every per-session key contains `session.key`, and durable keys use the principal. If one has neither, add `session.key`.
