---
name: http-adapter
description: "Use when making your own backend the Anchor session provider
  with @priemskiyyy/anchor-http: http({ authority, read, end, tokens }),
  answering null only on a positive 401 and throwing otherwise, subject,
  tenant, context, guest, impersonated and action fields, token functions
  that return the subject they minted for, forceRefresh, ending exactly the
  named session, calling anchor.sync() after your own sign-in and sign-out
  flows, and the crossTab() hint for cookie sessions."
metadata:
  purpose: "Teach how to wire a backend's own session endpoints into Anchor through functions of your client: read proves or throws, every token names who it was minted for so it can be refused for another session, end names the session to end, and nothing is observed without anchor.sync()."
  type: core
  library: "@priemskiyyy/anchor-http"
  library_version: "0.1.1"
sources:
  - src/http.ts
  - src/types/HttpSessionAnswer.ts
  - src/types/HttpToken.ts
  - priemskiyyy/anchor:docs/adapters/http.md
requires:
  - "@priemskiyyy/anchor#anchor-runtime"
---

# Your own backend (HTTP)

Read anchor-runtime first. `@priemskiyyy/anchor-http` makes your own backend the session provider through functions you write over your own client. Your client keeps the address, cookies, authentication, retries and validation; the adapter maps the answers onto the session contract, binds every token to the session that asked, and observes nothing. It runs wherever your client runs. `anchor.native` is `null`.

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

| Option      | Default  | What it does                                                             |
| ----------- | -------- | ------------------------------------------------------------------------ |
| `authority` | required | Names your backend, the authority of every principal, such as its origin |
| `read`      | required | `({ signal }) => answer \| null`: reads the current session              |
| `end`       | none     | `({ session, signal }) => void`: ends exactly the session named          |
| `tokens`    | none     | One function per token profile, each minting that profile's token        |

Each function may return a value or a promise. Pass `signal` on: it aborts at Anchor's timeout and on disposal.

## Core Patterns

### Answer `null` only on positive evidence

`read` returns `null` only when your server says there is no session, such as a 401. A network failure, a 5xx or an unparsable body throws: the first state is then `unavailable`, and a later failure keeps the current session instead of signing anyone out on a guess. A session answer is:

| Field          | Default  | Meaning                                                                                               |
| -------------- | -------- | ----------------------------------------------------------------------------------------------------- |
| `subject`      | required | Your server's stable id of the user                                                                   |
| `user`         | required | Plain data the session carries                                                                        |
| `tenant`       | `null`   | Your server's tenant partition                                                                        |
| `context`      | `null`   | A deterministic fingerprint of what else changes permissions: the server session id, the organization |
| `guest`        | `false`  | An anonymous session                                                                                  |
| `impersonated` | `false`  | A session someone else acts in                                                                        |
| `action`       | `null`   | `{ kind }` of a step the user must finish; the state is `action-required`                             |

A change of `subject`, `tenant`, `context`, `guest` or `impersonated` is a new session with a new key. Validate the response: Anchor refuses a malformed answer with `INVALID_ANSWER`, but cannot tell a well-formed wrong answer from a right one.

### Name who each token was minted for

A token function receives `{ profile, forceRefresh, session, signal }` and returns `{ value, subject, tenant?, context?, kind?, scheme? }`. A cookie authenticates whoever is signed in now, not the session that asked, so `subject` (and `tenant` and `context` when your server knows them) is how the adapter refuses a token minted for someone else: a mismatch rejects with `SESSION_CHANGED`. A `context` it returns must be built exactly as `read` builds it, as the shared `getContext` above does; the `subject` is always checked, and each of `tenant` and `context` only when the token answers it. `kind` defaults to `access-token` and `scheme` to `null`. `forceRefresh` is yours to honor. A function that throws rejects with `TOKEN_FAILED` and its error as the `cause`, except that a thrown `AnchorError` coded `SESSION_CHANGED`, `UNSUPPORTED`, `INTERACTION_REQUIRED` or `INVALID_CONFIGURATION` keeps its code. There is no cache or retry in the adapter; concurrent callers of one profile and `forceRefresh` share a request.

### Sync after your own flows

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

The adapter observes nothing, so every sign-in, sign-out, organization switch or completed `action` your client performs is followed by `anchor.sync()`. A cookie session is shared by the browser's tabs, which do not tell each other: `crossTab()` makes the other tabs read again when this tab's session changes.

### End exactly the named session

`session.end()` calls `end({ session, signal })` with the identity of the session to end (`session.principal`, `session.context`) and answers `{ local: "completed", remote: "completed", navigation: null }` once it resolves. An `end` that throws rejects with `END_FAILED` (a thrown `AnchorError` with one of those four codes keeps it) and the session stays until a read says otherwise. Without `end`, `session.end()` rejects with `UNSUPPORTED`.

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

Correct: return `null` only for a 401 and throw for everything else, as in Setup. A failed fetch or a 503 answered as `null` signs every user out during an outage. Source: docs/adapters/http.md#how-a-session-is-mapped.

### HIGH: Token functions that leave out `subject`

A token function that answers only `{ value }` cannot be checked, and the types require `subject`. Return the user id your server minted the token for, from the token endpoint's own response rather than from a value read earlier, and `context` when a new login or organization switch must be told apart. Source: src/types/HttpToken.ts.

### HIGH: Forgetting `anchor.sync()` after a sign-in or sign-out

The state stays as it was until something reads again; a visibility or online hint only reads at those moments. Call `await anchor.sync()` after every flow of your own that changes the session. Source: docs/adapters/http.md#capabilities.

### MEDIUM: A volatile `context`

A context that includes a timestamp or a rotating token changes on every read, so each read replaces the session, gives it a new key and rejects its pending tokens. Use the server session id and the organization. Source: docs/session-identity.md#the-security-context.

### MEDIUM: An `end` that ends whatever the cookie names

An endpoint that logs out the cookie's session ends the session of a user who signed in in another tab meanwhile. Send `session.context` (or the principal) and let the server end exactly that session. Source: docs/adapters/http.md#ending-the-session.

## Completion

- `read` returns `null` only on a positive "no session" answer, validates the body, and throws otherwise.
- Every token function returns the `subject`, and `context` where the server knows it, of the session it minted for.
- Every flow of your own that changes the session is followed by `anchor.sync()`.
- `end` sends the identity of the session to end; `crossTab()` is added for cookie sessions shared by tabs.
