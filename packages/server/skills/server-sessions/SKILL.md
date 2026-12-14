---
name: server-sessions
description: "Use when reading the session of one server request with
  @priemskiyyy/anchor-server: calling getRequestSession in a route handler,
  middleware, loader or server component, passing its response headers on,
  answering Clerk's handshake redirect, putting an allowlist on the page with
  getSessionHydration, picking a server adapter, and writing and testing a
  ServerSessionAdapter. Not for the browser's session (anchor-runtime) or
  components (react-session and the other framework skills)."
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

Read anchor-runtime first. The browser's Anchor is a client object: it starts on the client, where its SDK runs. A server request gets its session from `@priemskiyyy/anchor-server`, which reads that one request with a server adapter and shares nothing between requests.

## Rules

- Read each request with `getRequestSession` and a server adapter created at module scope, never with the browser's Anchor. See [Setup](#setup).
- Attach the returned `headers` to the response of every branch, the error page and the redirect included. See [Setup](#setup).
- Send the user to sign in only on `signed-out`: answer `unavailable` with an error page, and Clerk's handshake with a 307. See [Answer Clerk's handshake with a redirect](#answer-clerks-handshake-with-a-redirect).
- Put only `getSessionHydration` output with an explicit `select` on the page. See [Put only an allowlist on the page](#put-only-an-allowlist-on-the-page).
- Render the hydration only while the browser's Anchor is `initializing`, and never start an Anchor from it. See [Put only an allowlist on the page](#put-only-an-allowlist-on-the-page).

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
import { assertNever } from "src/assertNever";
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

  if (state.status === "action-required") {
    headers.set("location", "/onboarding");

    return new Response(null, { status: 303, headers });
  }

  if (state.status === "signed-in") {
    return new Response(`Hello ${state.session.user.name}`, { headers });
  }

  return assertNever(state);
};
```

- `getRequestSession` takes a request with a URL, a method and headers, so a Fetch `Request` works as it is.
- It resolves with `{ state, headers }`: the state, and the headers the identity provider wants on the response.
- The adapter is created once at module scope, because server adapter factories hold no request state.
- `timeout`, 10000 ms by default, bounds the read. A read that outlives it is `unavailable` with `TIMEOUT`.
- `headers` carries what the identity provider set while reading: a rotated or deleted session cookie, Clerk's `x-clerk-auth-*` headers, or a handshake redirect.
- The headers arrive whatever the state is, so attach them to the response of every branch, the error page and the redirect included.
- `action-required` sends the user to finish the step, never to the protected page. `assertNever`, the helper from anchor-runtime's Setup, makes a state added later fail the build.

## Core Patterns

### Branch on four states

Use this when a handler needs more than the user, such as the required action or the reason a read failed.

| `status`          | Carries                                                                                       |
| ----------------- | --------------------------------------------------------------------------------------------- |
| `signed-out`      | Nothing: the identity provider said there is no session                                       |
| `signed-in`       | `session`: its principal, a frozen copy of the user, and its `guest` and `impersonated` flags |
| `action-required` | `action` and `session`                                                                        |
| `unavailable`     | `error`, with one of the codes below                                                          |

| `error.code`           | Meaning                                                       |
| ---------------------- | ------------------------------------------------------------- |
| `READ_FAILED`          | The identity provider failed. Its error is the `cause`        |
| `TIMEOUT`              | The read outlived `timeout`                                   |
| `INVALID_ANSWER`       | The adapter answered outside the contract                     |
| The adapter's own code | Such as `INTERACTION_REQUIRED` for Clerk's handshake redirect |

- There is no `initializing`.
- A request's session has no `key`, no `getToken` and no `end`: those belong to the browser's Anchor.
- An identity provider that cannot tell answers `unavailable`, never `signed-out`.

### Answer Clerk's handshake with a redirect

Use this when the server adapter is Clerk's.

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

- When a navigation's Clerk token has expired, or arrives from another site, Clerk needs its handshake redirect before it can tell who is signed in.
- The state is then `unavailable` with `INTERACTION_REQUIRED`. `headers` carries the `Location`, `Cache-Control: no-store` and Clerk's cookies.

### Put only an allowlist on the page

Use this when the server-rendered page shows the user before the browser's Anchor has read.

```ts
import type { RequestSessionState } from "@priemskiyyy/anchor-server";
import { getSessionHydration } from "@priemskiyyy/anchor-server";

export const getPageHydration = (
  state: RequestSessionState<{ name: string; email: string }>,
) =>
  getSessionHydration(state, { select: ({ user }) => ({ name: user.name }) });
```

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

- `getSessionHydration(state, { select })` answers the status, the `kind` of a required action, and exactly what `select` picks.
- Beyond that selection it carries no token, cookie, SDK state or identity provider error. An `unavailable` hydration carries no error at all.
- `select` output passes through unchanged, so the selector decides what reaches the page.
- On the client, render the hydration only while the browser's Anchor is still `initializing`. The browser's Anchor never starts from it: its first state still comes from its own identity provider.

### Pick the server adapter that matches the client

Use this when choosing the server package for the identity provider the client already uses.

| Identity provider | Package                                | Reads a request through                                         |
| ----------------- | -------------------------------------- | --------------------------------------------------------------- |
| Better Auth       | `@priemskiyyy/anchor-better-auth-node` | `auth.api.getSession({ headers, returnHeaders: true })`         |
| Firebase          | `@priemskiyyy/anchor-firebase-node`    | firebase-admin's `verifyIdToken()` and `verifySessionCookie()`  |
| Supabase          | `@priemskiyyy/anchor-supabase-node`    | a `@supabase/ssr` server client's `auth.getUser()`              |
| Clerk             | `@priemskiyyy/anchor-clerk-node`       | `@clerk/backend`'s `authenticateRequest()`                      |
| WorkOS            | `@priemskiyyy/anchor-workos-node`      | `@workos-inc/node`'s `loadSealedSession()` and `authenticate()` |

- Each maps a session as its client adapter does, so one user is one principal on both sides.
- Auth.js has no server adapter.

### Write a server adapter

Use this when no server adapter exists for the identity provider or the session store.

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

- `read({ url, method, headers, responseHeaders, signal })` answers under the client's `SessionAnswer` contract.
- It appends what the response must carry to `responseHeaders`, each `Set-Cookie` with `append`. It never changes the request's `headers`.
- It holds nothing between requests, answers `signed-out` only on the identity provider's positive word, and throws when it cannot tell.
- An answer outside the contract is `unavailable` with `INVALID_ANSWER`.

### Test a server adapter with the shared suite

Use this when an adapter you wrote needs its contract checked.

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

| The suite sends               | And expects                             |
| ----------------------------- | --------------------------------------- |
| A request without credentials | Signed out                              |
| A request with a session      | Signed in as its subject                |
| Concurrent requests           | Neither sees the other's session        |
| A session ended elsewhere     | Signed out rather than unavailable      |
| One request read twice        | The same principal both times           |
| Any request                   | The request's headers stay as they were |

- Vitest is an optional peer of `@priemskiyyy/anchor-server/testing`.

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

Correct:

```ts
import { betterAuth } from "@priemskiyyy/anchor-better-auth-node";
import { getRequestSession } from "@priemskiyyy/anchor-server";
import { auth } from "src/auth";

const adapter = betterAuth({ sdk: auth });

export const handleRequest = async (request: Request) => {
  const { state, headers } = await getRequestSession(request, { adapter });

  return new Response(state.status, { headers });
};
```

A module-level Anchor on the server is one object for every request. It holds whichever user the SDK last saw, so one visitor's page renders another visitor's session, and it reads no cookies of the request at all. Source: docs/server-rendering.md#constructing-is-inert.

### HIGH: Dropping `headers` in some branches

Wrong:

```ts
import { betterAuth } from "@priemskiyyy/anchor-better-auth-node";
import { getRequestSession } from "@priemskiyyy/anchor-server";
import { auth } from "src/auth";

const adapter = betterAuth({ sdk: auth });

export const handleRequest = async (request: Request) => {
  const { state, headers } = await getRequestSession(request, { adapter });

  if (state.status === "unavailable") {
    return new Response("Try again shortly.", { status: 503 });
  }

  return new Response(state.status, { headers });
};
```

Correct:

```ts
import { betterAuth } from "@priemskiyyy/anchor-better-auth-node";
import { getRequestSession } from "@priemskiyyy/anchor-server";
import { auth } from "src/auth";

const adapter = betterAuth({ sdk: auth });

export const handleRequest = async (request: Request) => {
  const { state, headers } = await getRequestSession(request, { adapter });

  if (state.status === "unavailable") {
    return new Response("Try again shortly.", { status: 503, headers });
  }

  return new Response(state.status, { headers });
};
```

The Wrong error page loses the rotated or deleted session cookie and Clerk's handshake, and so does a redirect built from scratch. The browser keeps a stale cookie, and the next request fails again. Source: docs/server-rendering.md#read-a-request.

### HIGH: Treating `unavailable` as signed out

Wrong:

```ts
import { betterAuth } from "@priemskiyyy/anchor-better-auth-node";
import { getRequestSession } from "@priemskiyyy/anchor-server";
import { auth } from "src/auth";

const adapter = betterAuth({ sdk: auth });

export const handleRequest = async (request: Request) => {
  const { state, headers } = await getRequestSession(request, { adapter });

  if (state.status === "signed-out" || state.status === "unavailable") {
    headers.set("location", "/sign-in");

    return new Response(null, { status: 303, headers });
  }

  return new Response(state.status, { headers });
};
```

Correct:

```ts
import { betterAuth } from "@priemskiyyy/anchor-better-auth-node";
import { getRequestSession } from "@priemskiyyy/anchor-server";
import { auth } from "src/auth";

const adapter = betterAuth({ sdk: auth });

export const handleRequest = async (request: Request) => {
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

  if (state.status === "signed-out") {
    headers.set("location", "/sign-in");

    return new Response(null, { status: 303, headers });
  }

  return new Response(state.status, { headers });
};
```

Redirecting to sign-in on `unavailable` signs users out during an identity provider outage. It also breaks Clerk's handshake, which arrives as `unavailable` with `INTERACTION_REQUIRED` and needs a 307. Source: src/types/RequestSessionState.ts.

### HIGH: Serializing the session or the state into the page

Wrong:

```ts
import type { RequestSessionState } from "@priemskiyyy/anchor-server";

export const getPageProps = (
  state: RequestSessionState<{ name: string; email: string }>,
) => ({ session: JSON.stringify(state) });
```

Correct:

```ts
import type { RequestSessionState } from "@priemskiyyy/anchor-server";
import { getSessionHydration } from "@priemskiyyy/anchor-server";

export const getPageProps = (
  state: RequestSessionState<{ name: string; email: string }>,
) => ({
  session: getSessionHydration(state, {
    select: ({ user }) => ({ name: user.name }),
  }),
});
```

`JSON.stringify(state)` puts the full mapped user and principal on the page, every field the adapter or your mapper kept. Hydrate through `getSessionHydration` with a `select` that names each field. Source: src/getSessionHydration.ts.

### MEDIUM: Starting the browser Anchor from the hydration

The hydration is a hint for the first paint, not evidence of who is signed in. Render it only while the client state is `initializing`. There is no option to seed an Anchor with it. Source: docs/server-rendering.md#hydration.

## Completion

- Run `grep -rnE "anchor\.(start|session\.get)\(" src` over the server code: nothing matches. If something does, read that request with `getRequestSession` and a server adapter, as in Setup.
- Run `grep -rn "new Response(" src` and read each hit in a handler that reads the session: every one passes the returned `headers`. If one does not, add them, the error page and the redirect included.
- Send a request while the identity provider is unreachable: the handler answers an error page, not a redirect to sign-in. With Clerk, a navigation with an expired token answers 307. If it fails, branch on `unavailable` before `signed-out`, as in the Clerk handler.
- Run `grep -rn "JSON.stringify(state" src`: nothing matches, and the page receives only `getSessionHydration` output with an explicit `select`. If it fails, hydrate through `getSessionHydration` with a `select` that names each field.
- Run the `testServerSessionAdapter` suite for every server adapter you wrote: every check passes. If one fails, fix the adapter's `read` against the contract in Write a server adapter.
