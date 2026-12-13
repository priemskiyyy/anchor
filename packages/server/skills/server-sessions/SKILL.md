---
name: server-sessions
description: "Use when reading the session of one server request with
  @priemskiyyy/anchor-server: getRequestSession(request, { adapter, timeout })
  in a route handler, middleware, loader or server component, passing its
  response headers on in every branch, Clerk's handshake redirect
  (INTERACTION_REQUIRED, 307), getSessionHydration with a select allowlist
  for the page, the server adapters (better-auth-node, firebase-node,
  supabase-node, clerk-node, workos-node), writing a ServerSessionAdapter,
  and testServerSessionAdapter from @priemskiyyy/anchor-server/testing."
metadata:
  purpose: "Teach request-scoped session reads on the server: one read per request with its own response headers, unavailable kept apart from signed-out, an explicit allowlist for what reaches the page, and never a browser Anchor shared across requests."
  type: core
  library: "@priemskiyyy/anchor-server"
  library_version: "0.1.1"
sources:
  - src/getRequestSession.ts
  - src/getSessionHydration.ts
  - src/types/ServerSessionAdapter.ts
  - src/testing/testServerSessionAdapter.ts
  - priemskiyyy/anchor:docs/server-rendering.md
requires:
  - "@priemskiyyy/anchor#anchor-runtime"
---

# Sessions on the server

Read anchor-runtime first. The browser's Anchor is a client object: it starts on the client, where its SDK runs. A server request gets its session from `@priemskiyyy/anchor-server`, which reads that one request with a server adapter and answers the state and the headers the provider wants on the response. Nothing is shared between requests.

## Setup

```ts
// src/auth.ts
import { betterAuth } from "better-auth";

export const auth = betterAuth({
  baseURL: "https://app.example.com",
  emailAndPassword: { enabled: true },
});
```

```ts
// src/handleRequest.ts
import { betterAuth } from "@priemskiyyy/anchor-better-auth-node";
import { getRequestSession } from "@priemskiyyy/anchor-server";
import { auth } from "src/auth";

const adapter = betterAuth({ sdk: auth });

export const handleRequest = async (request: Request) => {
  const { state, headers } = await getRequestSession(request, { adapter });

  if (state.status === "unavailable") {
    return new Response("Try again shortly.", { status: 503, headers });
  }

  if (state.status === "signed-out") {
    headers.set("location", "/sign-in");

    return new Response(null, { status: 303, headers });
  }

  return new Response(`Hello ${state.session.user.name}`, { headers });
};
```

`getRequestSession` takes the request's `url`, `method` and `headers`, so a Fetch `Request` works as it is, and resolves with `{ state, headers }`. The adapter is created once at module scope: server adapter factories hold no request state. `timeout` (default 10000 ms) bounds the read; a read that outlives it is `unavailable` with `TIMEOUT`.

## Core Patterns

### Branch on four states

| `status`          | Carries                                                                                                                                            |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `signed-out`      | nothing: the provider said there is no session                                                                                                     |
| `signed-in`       | `session`: `principal`, `user` (a frozen copy), `guest`, `impersonated`                                                                            |
| `action-required` | `action` and `session`                                                                                                                             |
| `unavailable`     | `error`: `READ_FAILED` with the provider's error as `cause`, `TIMEOUT`, `INVALID_ANSWER`, or the adapter's own code such as `INTERACTION_REQUIRED` |

There is no `initializing`, and a request's session has no `key`, no `getToken` and no `end`: those belong to the browser's Anchor. A provider that cannot tell answers `unavailable`, never `signed-out`.

### Pass the response headers on in every branch

`headers` carries what the provider set while reading: a rotated or deleted session cookie, Clerk's `x-clerk-auth-*` headers, a handshake redirect. They arrive whatever the state is, so attach them to the response of every branch, the error page and the redirect included.

### Answer Clerk's handshake with a redirect

```ts
import { createClerkClient } from "@clerk/backend";
import { clerk } from "@priemskiyyy/anchor-clerk-node";
import { getRequestSession } from "@priemskiyyy/anchor-server";

const adapter = clerk({
  sdk: createClerkClient({
    secretKey: "sk_test_example",
    publishableKey: "pk_test_example",
  }),
  authorizedParties: ["https://app.example.com"],
});

export const handleClerkRequest = async (request: Request) => {
  const { state, headers } = await getRequestSession(request, { adapter });

  if (
    state.status === "unavailable" &&
    state.error.code === "INTERACTION_REQUIRED"
  ) {
    return new Response(null, { status: 307, headers });
  }

  if (state.status === "unavailable") {
    return new Response("Try again shortly.", { status: 503, headers });
  }

  return new Response(state.status, { headers });
};
```

When a navigation's Clerk token has expired, or arrives from another site, Clerk needs its handshake redirect before it can tell who is signed in. The state is `unavailable` with `INTERACTION_REQUIRED`, and `headers` carries the `Location`, `Cache-Control: no-store` and Clerk's cookies.

### Put only an allowlist on the page

```ts
import type { RequestSessionState } from "@priemskiyyy/anchor-server";
import { getSessionHydration } from "@priemskiyyy/anchor-server";

export const getPageHydration = (
  state: RequestSessionState<{ name: string; email: string }>,
) =>
  getSessionHydration(state, { select: ({ user }) => ({ name: user.name }) });
```

`getSessionHydration(state, { select })` answers the status, the `kind` of a required action, and exactly what `select` picks. Beyond that selection it carries no token, cookie, SDK state or provider error, and an `unavailable` hydration carries no error at all; `select` output passes through unchanged, so the selector decides what reaches the page.

```ts
import type { SessionState } from "@priemskiyyy/anchor";
import type { SessionHydration } from "@priemskiyyy/anchor-server";

export const getDisplayName = <
  TUser extends { name: string },
  TProfile extends string,
>(
  state: SessionState<TUser, TProfile>,
  hydration: SessionHydration<{ name: string }>,
) => {
  if (state.status === "signed-in") {
    return state.session.user.name;
  }

  if (state.status === "initializing" && hydration.status === "signed-in") {
    return hydration.user.name;
  }

  return null;
};
```

On the client, render the hydration only while the browser's Anchor is still `initializing`. The browser's Anchor never starts from it: its first state still comes from its own provider.

### Pick the server adapter that matches the client

| Provider    | Package                                | Reads a request through                                         |
| ----------- | -------------------------------------- | --------------------------------------------------------------- |
| Better Auth | `@priemskiyyy/anchor-better-auth-node` | `auth.api.getSession({ headers, returnHeaders: true })`         |
| Firebase    | `@priemskiyyy/anchor-firebase-node`    | firebase-admin's `verifyIdToken()` and `verifySessionCookie()`  |
| Supabase    | `@priemskiyyy/anchor-supabase-node`    | a `@supabase/ssr` server client's `auth.getUser()`              |
| Clerk       | `@priemskiyyy/anchor-clerk-node`       | `@clerk/backend`'s `authenticateRequest()`                      |
| WorkOS      | `@priemskiyyy/anchor-workos-node`      | `@workos-inc/node`'s `loadSealedSession()` and `authenticate()` |

Each maps a session as its client adapter does, so one user is one principal on both sides. Auth.js has no server adapter.

### Write a server adapter

```ts
// src/sessionStore.ts
import type { ServerSessionAdapter } from "@priemskiyyy/anchor-server";

export type SessionStoreLike = {
  findSession: (
    cookie: string | null,
  ) => Promise<{ userId: string; name: string } | null>;
};

export const sessionStore = ({
  sdk,
}: {
  sdk: SessionStoreLike;
}): ServerSessionAdapter<{ name: string }, SessionStoreLike> => ({
  name: "session-store",
  native: sdk,
  read: async ({ headers }) => {
    const session = await sdk.findSession(headers.get("cookie"));

    if (session === null) {
      return { status: "signed-out" };
    }

    return {
      status: "signed-in",
      principal: {
        authority: "https://app.example.com",
        subject: session.userId,
        tenant: null,
      },
      user: { name: session.name },
      context: null,
      guest: false,
      impersonated: false,
    };
  },
});
```

`read({ url, method, headers, responseHeaders, signal })` answers under the client's `SessionAnswer` contract. It appends what the response must carry to `responseHeaders` (each `Set-Cookie` with `append`), never changes the request's `headers`, holds nothing between requests, answers `signed-out` only on the provider's positive word, and throws when it cannot tell. An answer outside the contract is `unavailable` with `INVALID_ANSWER`.

```ts
// src/sessionStore.test.ts
import { testServerSessionAdapter } from "@priemskiyyy/anchor-server/testing";
import { sessionStore } from "src/sessionStore";

const sessions = new Map<string, { userId: string; name: string }>();

const store = {
  findSession: async (cookie: string | null) =>
    cookie === null ? null : (sessions.get(cookie.replace("sid=", "")) ?? null),
};

testServerSessionAdapter({
  name: "session-store",
  createFixture: () => ({
    adapter: sessionStore({ sdk: store }),
    native: store,
    signIn: (name) => {
      const id = crypto.randomUUID();

      sessions.set(id, { userId: name, name });

      return { headers: new Headers({ cookie: `sid=${id}` }), subject: name };
    },
    signOut: (headers) => {
      sessions.delete((headers.get("cookie") ?? "").replace("sid=", ""));
    },
  }),
});
```

The suite checks that a request without credentials is signed out, a session is signed in as its subject, concurrent requests never see each other's session, a session ended elsewhere is signed out rather than unavailable, one request read twice answers the same principal, and the request's headers stay as they were. Vitest is an optional peer of `@priemskiyyy/anchor-server/testing`.

## Common Mistakes

### CRITICAL: Reading a browser Anchor on the server

Wrong:

```ts
import { anchor } from "src/anchor";

export const handleRequest = async () => {
  await anchor.start();

  const state = anchor.session.get();

  return new Response(state.status);
};
```

Correct: `getRequestSession(request, { adapter })` with a server adapter, as in Setup.

A module-level Anchor on the server is one object for every request: it holds whichever user the SDK last saw, so one visitor's page renders another visitor's session, and it reads no cookies of the request at all. Source: docs/server-rendering.md#constructing-is-inert.

### HIGH: Dropping `headers` in some branches

Returning `new Response("Try again shortly.", { status: 503 })` without `headers`, or a redirect built from scratch, loses the rotated or deleted session cookie and Clerk's handshake, so the browser keeps a stale cookie and the next request fails again. Source: docs/server-rendering.md#read-a-request.

### HIGH: Treating `unavailable` as signed out

Redirecting to sign-in on `unavailable` signs users out during a provider outage and breaks Clerk's handshake, which arrives as `unavailable` with `INTERACTION_REQUIRED`. Answer the handshake with a 307 and other failures with an error page. Source: src/types/RequestSessionState.ts.

### HIGH: Serializing the session or the state into the page

`JSON.stringify(state)` puts the full mapped user and principal on the page, every field the adapter or your mapper kept. Hydrate through `getSessionHydration` with a `select` that names each field. Source: src/getSessionHydration.ts.

### MEDIUM: Starting the browser Anchor from the hydration

The hydration is a hint for the first paint, not evidence of who is signed in. Render it only while the client state is `initializing`; there is no option to seed an Anchor with it. Source: docs/server-rendering.md#hydration.

## Completion

- Every server read goes through `getRequestSession` with a server adapter; no server code imports the browser's Anchor.
- Every response, including errors and redirects, carries the returned `headers`.
- `unavailable` with `INTERACTION_REQUIRED` answers 307; other `unavailable` states answer an error page, never a sign-out.
- The page receives only `getSessionHydration` output with an explicit `select`.
