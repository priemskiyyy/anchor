---
name: http-adapter
description: "Use when making your own backend the Anchor session provider
  with @priemskiyyy/anchor-http: writing the read, end and token functions
  over your own client, deciding when the session is gone and when the
  read failed, minting tokens your backend issues, keeping the state in
  step after your own sign-in, sign-out and organization switch, or
  keeping cookie sessions in step across tabs. Not for token handling in
  general (session-tokens), sign-out flows in general (end-session) or
  reading sessions on a server (server-sessions)."
metadata:
  purpose: "Teach how to wire a backend's own session endpoints into Anchor through functions of your client: read proves or throws, every token names who it was minted for so it can be refused for another session, end names the session to end, and nothing is observed without anchor.sync()."
  type: core
  library: "@priemskiyyy/anchor-http"
  library_version: "0.2.0"
sources:
  - src/http.ts
  - src/types/HttpSessionAnswer.ts
  - src/types/HttpToken.ts
  - priemskiyyy/anchor:docs/adapters/http.md
requires:
  - "@priemskiyyy/anchor#anchor-runtime"
---

# Your own backend (HTTP)

Read anchor-runtime first. `@priemskiyyy/anchor-http` makes your own backend the session provider through functions you write over your own client. It runs wherever your client runs, and `anchor.native` is `null`.

Your client keeps these:

- the address, cookies and authentication
- retries
- validation

The adapter maps the answers onto the session contract, binds every token to the session that asked, and observes nothing.

## Rules

- Return `null` from `read` only when your server says there is no session, such as a 401; throw for everything else. See [Answer null only on positive evidence](#answer-null-only-on-positive-evidence).
- Parse every response with a schema before answering. See [Answer null only on positive evidence](#answer-null-only-on-positive-evidence).
- Return the `subject` each token was minted for, from the token response itself. See [Name who each token was minted for](#name-who-each-token-was-minted-for).
- Follow every flow of your own that changes the session with `await anchor.sync()`. See [Sync after your own flows](#sync-after-your-own-flows).
- Send the identity of the session to end, so the server ends that session and not whichever one the cookie names now. See [End exactly the named session](#end-exactly-the-named-session).
- Add the `crossTab()` hint for cookie sessions shared by tabs. See [Setup](#setup).

## Setup

```ts
// src/anchor.ts
import { Anchor } from "@priemskiyyy/anchor";
import { crossTab } from "@priemskiyyy/anchor-browser";
import { http } from "@priemskiyyy/anchor-http";
import { z } from "zod";

const SessionSchema = z.object({
  user: z.object({ id: z.string(), name: z.string() }),
  session: z.object({ id: z.string(), organizationId: z.string().nullable() }),
  pendingStep: z.string().nullable(),
});

const TokenSchema = z.object({
  token: z.string(),
  userId: z.string(),
  sessionId: z.string(),
  organizationId: z.string().nullable(),
});

const getContext = (sessionId: string, organizationId: string | null) =>
  `${sessionId}:${organizationId ?? ""}`;

export const anchor = new Anchor({
  adapter: http({
    authority: "https://api.example.com",
    read: async ({ signal }) => {
      const response = await fetch("https://api.example.com/session", {
        credentials: "include",
        signal,
      });

      if (response.status === 401) {
        return null;
      }

      if (!response.ok) {
        throw new Error(`The session endpoint answered ${response.status}.`);
      }

      const { user, session, pendingStep } = SessionSchema.parse(
        await response.json(),
      );

      return {
        subject: user.id,
        user,
        context: getContext(session.id, session.organizationId),
        action: pendingStep === null ? null : { kind: pendingStep },
      };
    },
    end: async ({ session, signal }) => {
      const response = await fetch("https://api.example.com/logout", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ session: session.context }),
        signal,
      });

      if (!response.ok) {
        throw new Error(`The logout endpoint answered ${response.status}.`);
      }
    },
    tokens: {
      realtime: async ({ forceRefresh, signal }) => {
        const response = await fetch(
          `https://api.example.com/realtime-token?refresh=${forceRefresh}`,
          { credentials: "include", signal },
        );

        if (!response.ok) {
          throw new Error(`The token endpoint answered ${response.status}.`);
        }

        const { token, userId, sessionId, organizationId } = TokenSchema.parse(
          await response.json(),
        );

        return {
          value: token,
          subject: userId,
          context: getContext(sessionId, organizationId),
          scheme: "Bearer",
        };
      },
    },
  }),
  hints: [crossTab({ name: "dashboard" })],
});
```

| Option      | Default  | What it does                                                                    |
| ----------- | -------- | ------------------------------------------------------------------------------- |
| `authority` | required | Names your backend, the authority of every principal, such as its origin        |
| `read`      | required | Reads the current session: receives `{ signal }`, answers a session or `null`   |
| `end`       | none     | Ends exactly the session named: receives `{ session, signal }`, answers nothing |
| `tokens`    | none     | One function per token profile, each minting that profile's token               |

- Each function may return a value or a promise.
- Pass `signal` on: it aborts at the Anchor's timeout and on disposal.
- A cookie session is shared by the browser's tabs, which do not tell each other. `crossTab()` makes the other tabs read again when this tab opens signed in or its session changes, so each page load costs your endpoint one read from every other open tab.

## Core Patterns

### Answer null only on positive evidence

Use this when writing `read`, so an outage never signs anyone out.

```ts
import { http } from "@priemskiyyy/anchor-http";
import { z } from "zod";

const UserSchema = z.object({ id: z.string() });

export const adapter = http({
  authority: "https://api.example.com",
  read: async ({ signal }) => {
    const response = await fetch("https://api.example.com/session", {
      signal,
    });

    if (response.status === 401) {
      return null;
    }

    if (!response.ok) {
      throw new Error(`The session endpoint answered ${response.status}.`);
    }

    const user = UserSchema.parse(await response.json());

    return { subject: user.id, user };
  },
});
```

| Field          | Default  | Meaning                                                                                               |
| -------------- | -------- | ----------------------------------------------------------------------------------------------------- |
| `subject`      | required | Your server's stable id of the user                                                                   |
| `user`         | required | Plain data the session carries                                                                        |
| `tenant`       | `null`   | Your server's tenant partition                                                                        |
| `context`      | `null`   | A deterministic fingerprint of what else changes permissions: the server session id, the organization |
| `guest`        | `false`  | An anonymous session                                                                                  |
| `impersonated` | `false`  | A session someone else acts in                                                                        |
| `action`       | `null`   | `{ kind }` of a step the user must finish; the state is `action-required`                             |

- A network failure, a 5xx or an unparsable body throws. The first state is then `unavailable`, and a later failure keeps the current session instead of signing anyone out on a guess.
- A change of `subject`, `tenant`, `context`, `guest` or `impersonated` is a new session with a new key.
- The Anchor refuses a malformed answer with `INVALID_ANSWER`, but cannot tell a well-formed wrong answer from a right one: validate the response.

### Name who each token was minted for

Use this for every token profile. A cookie authenticates whoever is signed in now, not the session that asked.

```ts
import type { HttpTokenMinter } from "@priemskiyyy/anchor-http";
import { z } from "zod";

const TokenSchema = z.object({ token: z.string(), userId: z.string() });

export const mintRealtimeToken: HttpTokenMinter = async ({ signal }) => {
  const response = await fetch("https://api.example.com/realtime-token", {
    credentials: "include",
    signal,
  });

  if (!response.ok) {
    throw new Error(`The token endpoint answered ${response.status}.`);
  }

  const { token, userId } = TokenSchema.parse(await response.json());

  return { value: token, subject: userId, scheme: "Bearer" };
};
```

- A token function receives `{ profile, forceRefresh, session, signal }` and returns `{ value, subject, tenant?, context?, kind?, scheme? }`. `forceRefresh` is yours to honor.
- A mismatch rejects with `SESSION_CHANGED`. The `subject` is always checked; `tenant` and `context` only when the token answers them. A returned `context` must be built exactly as `read` builds it, as Setup's shared `getContext` does.
- `kind` defaults to `access-token` and `scheme` to `null`. A function that throws rejects with `TOKEN_FAILED` and its error as the `cause`, except that a thrown `AnchorError` coded `SESSION_CHANGED`, `UNSUPPORTED`, `INTERACTION_REQUIRED` or `INVALID_CONFIGURATION` keeps its code.
- The adapter has no cache or retry. Concurrent callers of one profile and `forceRefresh` share a request.

### Sync after your own flows

Use this after every sign-in, sign-out, organization switch or completed `action` your client performs.

```ts
import { anchor } from "src/anchor";

export const signIn = async (email: string, password: string) => {
  const response = await fetch("https://api.example.com/login", {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });

  if (!response.ok) {
    throw new Error(`The login endpoint answered ${response.status}.`);
  }

  await anchor.sync();
};
```

- The adapter observes nothing. A visibility or online hint only reads at those moments.

### End exactly the named session

Use this for a sign-out button; the `end` function in Setup does the server call.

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

- `session.end()` calls `end({ session, signal })` with the identity of the session to end: `session.principal` and `session.context`.
- It answers `{ local: "completed", remote: "completed", navigation: null }` once `end` resolves.
- An `end` that throws rejects with `END_FAILED`, and the session stays until a read says otherwise. A thrown `AnchorError` with one of the four codes above keeps its code.
- Without `end`, `session.end()` rejects with `UNSUPPORTED`.

## Common Mistakes

### CRITICAL: Returning `null` when the read fails

Wrong:

```ts
import { http } from "@priemskiyyy/anchor-http";
import { z } from "zod";

const UserSchema = z.object({ id: z.string() });

export const adapter = http({
  authority: "https://api.example.com",
  read: async ({ signal }) => {
    const response = await fetch("https://api.example.com/session", {
      signal,
    }).catch(() => null);

    if (response === null || !response.ok) {
      return null;
    }

    const user = UserSchema.parse(await response.json());

    return { subject: user.id, user };
  },
});
```

Correct:

```ts
import { http } from "@priemskiyyy/anchor-http";
import { z } from "zod";

const UserSchema = z.object({ id: z.string() });

export const adapter = http({
  authority: "https://api.example.com",
  read: async ({ signal }) => {
    const response = await fetch("https://api.example.com/session", {
      signal,
    });

    if (response.status === 401) {
      return null;
    }

    if (!response.ok) {
      throw new Error(`The session endpoint answered ${response.status}.`);
    }

    const user = UserSchema.parse(await response.json());

    return { subject: user.id, user };
  },
});
```

A failed fetch or a 503 answered as `null` signs every user out during an outage. Source: docs/adapters/http.md#how-a-session-is-mapped.

### HIGH: Token functions that do not name their own subject

Wrong:

```ts
import type { HttpTokenMinter } from "@priemskiyyy/anchor-http";
import { z } from "zod";

const TokenSchema = z.object({ token: z.string() });

export const mintRealtimeToken: HttpTokenMinter = async ({
  session,
  signal,
}) => {
  const response = await fetch("https://api.example.com/realtime-token", {
    credentials: "include",
    signal,
  });

  if (!response.ok) {
    throw new Error(`The token endpoint answered ${response.status}.`);
  }

  const { token } = TokenSchema.parse(await response.json());

  return { value: token, subject: session.principal.subject, scheme: "Bearer" };
};
```

Correct:

```ts
import type { HttpTokenMinter } from "@priemskiyyy/anchor-http";
import { z } from "zod";

const TokenSchema = z.object({ token: z.string(), userId: z.string() });

export const mintRealtimeToken: HttpTokenMinter = async ({ signal }) => {
  const response = await fetch("https://api.example.com/realtime-token", {
    credentials: "include",
    signal,
  });

  if (!response.ok) {
    throw new Error(`The token endpoint answered ${response.status}.`);
  }

  const { token, userId } = TokenSchema.parse(await response.json());

  return { value: token, subject: userId, scheme: "Bearer" };
};
```

A token that answers only `{ value }` cannot be checked, and the types require `subject`. Echoing a value read earlier passes every check; return the user id from the token endpoint's own response, and `context` when a new login or organization switch must be told apart. Source: src/types/HttpToken.ts.

### HIGH: Forgetting `anchor.sync()` after a sign-in or sign-out

Wrong:

```ts
export const signOut = async () => {
  const response = await fetch("https://api.example.com/logout", {
    method: "POST",
    credentials: "include",
  });

  if (!response.ok) {
    throw new Error(`The logout endpoint answered ${response.status}.`);
  }
};
```

Correct:

```ts
import { anchor } from "src/anchor";

export const signOut = async () => {
  const response = await fetch("https://api.example.com/logout", {
    method: "POST",
    credentials: "include",
  });

  if (!response.ok) {
    throw new Error(`The logout endpoint answered ${response.status}.`);
  }

  await anchor.sync();
};
```

The state stays as it was until something reads again. Source: docs/adapters/http.md#capabilities.

### MEDIUM: A volatile `context`

A context that includes a timestamp or a rotating token changes on every read, so each read replaces the session, gives it a new key and rejects its pending tokens. Use the server session id and the organization. Source: docs/session-identity.md#the-security-context.

### MEDIUM: An `end` that ends whatever the cookie names

An endpoint that logs out the cookie's session ends the session of a user who signed in in another tab meanwhile. Send `session.context` or the principal, and let the server end exactly that session. Source: docs/adapters/http.md#ending-the-session.

## Completion

- Stop the backend and reload: the state is `unavailable`, not `signed-out`. If it fails, throw from `read` for every answer except a positive "no session" such as a 401.
- `grep -rn "\.parse(" src` finds a schema parse in `read` and in every token function. If it fails, parse the body with zod before answering.
- Every token function returns the `subject` from its own response, and `context` where the server knows it. If it fails, add `userId` to the token endpoint's answer and return it.
- Sign in and sign out: the state changes without a reload, and a second tab follows. If it fails, add `await anchor.sync()` after the flow and the `crossTab()` hint.
- `end` sends `session.context` or `session.principal` to the server. If it fails, change the logout endpoint to end exactly the named session.
