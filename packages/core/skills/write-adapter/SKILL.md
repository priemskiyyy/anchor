---
name: write-adapter
description: "Use when writing an Anchor adapter (@priemskiyyy/anchor) for a
  provider SDK that has none: the SessionAdapter { name, native, tokens,
  open } contract, mapping the SDK's user to a SessionAnswer with principal,
  context, guest and impersonated, pushing with observer.session or
  observer.invalidate, binding getToken and end to the session they name,
  choosing the narrowest sign-out, error codes such as SESSION_CHANGED,
  UNSUPPORTED and INTERACTION_REQUIRED, and passing testSessionAdapter from
  @priemskiyyy/anchor/testing. For your own backend, check the HTTP adapter
  (http-adapter) first; for request-scoped server reads, see server-sessions."
metadata:
  purpose: "Teach how to translate one provider SDK onto Anchor's session contract and nothing more: a cold factory over the SDK the application created, answers built only from what the provider proves, and tokens and endings that refuse to act for any session other than the one they name, verified by the conformance suite."
  type: core
  library: "@priemskiyyy/anchor"
  library_version: "0.1.1"
sources:
  - src/types/SessionAdapter.ts
  - src/types/AdapterSession.ts
  - src/types/SessionAnswer.ts
  - src/testing/testSessionAdapter.ts
  - priemskiyyy/anchor:docs/writing-an-adapter.md
requires:
  - anchor-runtime
---

# Writing an adapter

Read anchor-runtime first. An adapter translates one provider SDK onto the session contract. Revisions, session keys, token sharing, timeouts and error wrapping all live in the core, so the adapter owns no policy. Before writing one, check whether the provider speaks OpenID Connect (`@priemskiyyy/anchor-oidc`) or whether `@priemskiyyy/anchor-http` over your own client is enough.

## Setup

```ts
// src/acme.ts
import { AnchorError } from "@priemskiyyy/anchor";
import type {
  SessionAdapter,
  SessionAnswer,
  SessionIdentity,
} from "@priemskiyyy/anchor";

export type AcmeUser = { id: string; name: string };

export type AcmeAuthLike = {
  currentUser: () => Promise<AcmeUser | null>;
  onChange: (listener: () => void) => () => void;
  getAccessToken: (options: {
    userId: string;
    forceRefresh: boolean;
  }) => Promise<string>;
  signOut: () => Promise<void>;
};

const ACME_AUTHORITY = "https://id.acme.example";

const getSessionAnswer = (user: AcmeUser | null): SessionAnswer<AcmeUser> => {
  if (user === null) {
    return { status: "signed-out" };
  }

  return {
    status: "signed-in",
    principal: { authority: ACME_AUTHORITY, subject: user.id, tenant: null },
    user: { id: user.id, name: user.name },
    context: null,
    guest: false,
    impersonated: false,
  };
};

const isSessionUser = (user: AcmeUser | null, { principal }: SessionIdentity) =>
  user !== null && user.id === principal.subject;

export const acme = ({
  sdk,
}: {
  sdk: AcmeAuthLike;
}): SessionAdapter<AcmeUser, AcmeAuthLike, "api"> => ({
  name: "acme",
  native: sdk,
  tokens: { api: {} },
  open: (observer) => {
    const unsubscribe = sdk.onChange(() => observer.invalidate());

    return {
      read: async () => getSessionAnswer(await sdk.currentUser()),
      getToken: async ({ session, forceRefresh }) => {
        const user = await sdk.currentUser();

        if (user === null || !isSessionUser(user, session)) {
          throw new AnchorError({
            code: "SESSION_CHANGED",
            message: "Acme holds another user now.",
          });
        }

        const value = await sdk.getAccessToken({
          userId: user.id,
          forceRefresh,
        });

        return { value, kind: "access-token", scheme: "Bearer" };
      },
      end: async ({ session }) => {
        if (!isSessionUser(await sdk.currentUser(), session)) {
          return {
            local: "not-applicable",
            remote: "not-applicable",
            navigation: null,
          };
        }

        await sdk.signOut();

        return { local: "completed", remote: "unknown", navigation: null };
      },
      dispose: unsubscribe,
    };
  },
});
```

`SessionAdapter<TUser, TNative, TProfile>` is `{ name, native, tokens, open }`. `tokens` declares the profiles by name; the core reads only the names, and the value is whatever the adapter needs per profile. `open(observer)` returns `{ read, getToken?, end?, dispose? }`; a missing `getToken` or `end` makes the operation reject with `UNSUPPORTED`. Every method may answer a value or a promise.

## Core Patterns

### Keep the factory cold and `open` synchronous

The factory only stores its options: no SDK call, no listener, no import of the provider at runtime, so it is safe at module scope and on a server. `open` installs the listeners and returns at once; readiness such as `authStateReady()` or Clerk's `loaded` is awaited inside `read`. `open` may push from inside itself when the SDK emits on registration.

### Push complete answers, or invalidate

| The SDK reports             | Call                                                 |
| --------------------------- | ---------------------------------------------------- |
| the new state, complete     | `observer.session(answer)`                           |
| only that something changed | `observer.invalidate()`                              |
| nothing                     | neither; document `anchor.sync()` after native calls |

A push commits at once as the newest observation, so build it from the event's own data, never from a value read earlier.

### Answer only what the provider proves

- `signed-out` only when the provider positively says there is no session. When it cannot tell (network failure, storage error), throw from `read`: the first state becomes `unavailable` with `READ_FAILED`, and later failures keep the current session.
- A pending or blocked session is `action-required` with the provider's step as `action.kind`.
- `principal.authority` names the issuer, `subject` the provider's stable user id, `tenant` its tenant partition or `null`.
- `context` is a deterministic string fingerprint of everything else that changes permissions (organization, provider session id, impersonator), or `null`. Any change of principal, `context`, `guest` or `impersonated` replaces the session with a new key.
- `user` is plain data: a snapshot of the provider's user fields under their own names, or the result of an optional `user` mapper. The core copies and freezes arrays and plain objects; anything else is kept as the same reference.

The core checks every answer and refuses one outside the contract with `INVALID_ANSWER` (a missing string `subject`, a `context` that is neither string nor `null`, missing `guest` or `impersonated` flags).

### Bind tokens and endings to the session they name

Every `getToken` and `end` request carries `session: { principal, context }`, exactly as the adapter answered it, and a `signal` that aborts at the timeout, on replacement and on disposal. Pass the signal to the SDK where it takes one.

- `getToken` mints only for that session. When the SDK now holds another identity, throw `new AnchorError({ code: "SESSION_CHANGED", message })`. Where the token is minted remotely, check again once it arrives.
- `end` ends only that session, with the SDK's narrowest sign-out (Supabase's `scope: "local"`, Clerk's `signOut({ sessionId })`), and answers `not-applicable` when the SDK no longer holds it. Report what was proven: `local`, `remote`, and `navigation: { url }` when the provider needs a page visit.
- A `forceRefresh` the SDK cannot honor throws `UNSUPPORTED`; a provider "login required" throws `INTERACTION_REQUIRED`. Throw anything else as the SDK threw it: the core wraps it as `TOKEN_FAILED` or `END_FAILED` with it as the `cause`. An `AnchorError` with `SESSION_CHANGED`, `UNSUPPORTED`, `INTERACTION_REQUIRED` or `INVALID_CONFIGURATION` keeps its code.
- `dispose` removes every listener the adapter installed.

### Pass the conformance suite

```ts
// src/acme.test.ts
import { testSessionAdapter } from "@priemskiyyy/anchor/testing";
import { acme } from "src/acme";
import type { AcmeUser } from "src/acme";

const createFakeAcme = () => {
  const listeners = new Set<() => void>();
  const held: { user: AcmeUser | null } = { user: null };

  const notify = () => {
    for (const listener of listeners) {
      listener();
    }
  };

  return {
    currentUser: async () => held.user,
    onChange: (listener: () => void) => {
      listeners.add(listener);

      return () => {
        listeners.delete(listener);
      };
    },
    getAccessToken: async ({ userId }: { userId: string }) => `acme:${userId}`,
    signOut: async () => {
      held.user = null;
      notify();
    },
    signIn: (subject: string) => {
      held.user = { id: subject, name: subject };
      notify();
    },
    switchSilently: (subject: string) => {
      held.user = { id: subject, name: subject };
    },
    listenerCount: () => listeners.size,
  };
};

testSessionAdapter({
  name: "acme",
  createFixture: () => {
    const sdk = createFakeAcme();

    return {
      adapter: acme({ sdk }),
      native: sdk,
      profiles: ["api"],
      signIn: (subject) => sdk.signIn(subject),
      signOut: () => sdk.signOut(),
      listeners: () => sdk.listenerCount(),
      observes: true,
      switchSilently: (subject) => sdk.switchSilently(subject),
    };
  },
});
```

`testSessionAdapter` registers one `describe` block and checks, through a real Anchor, that the adapter names itself and creating it installs no listener, `native` is the fixture's SDK, an initial signed-out and signed-in state resolve, later sign-ins and sign-outs are observed (by push when `observes` is `true`, by `sync()` always), every answer is within the contract, each declared profile mints for the current session, the adapter refuses to mint for a session its SDK no longer holds, ending a replaced session signs nobody out, ending completes locally or says it cannot tell, and `dispose()` removes every listener. A fixture that declares profiles must provide `switchSilently`, or the suite fails. Vitest is an optional peer of `@priemskiyyy/anchor/testing`. The suite cannot prove refresh, persistence, remote revocation or event ordering; test those against your fake and, where it runs in Node or jsdom, the real SDK.

## Common Mistakes

### CRITICAL: Answering `signed-out` when the provider cannot tell

Wrong:

```ts
import type { SessionAnswer } from "@priemskiyyy/anchor";

declare const fetchUser: () => Promise<{ id: string } | null>;

export const read = async (): Promise<SessionAnswer<{ id: string }>> => {
  try {
    const user = await fetchUser();

    return user === null
      ? { status: "signed-out" }
      : {
          status: "signed-in",
          principal: {
            authority: "https://id.acme.example",
            subject: user.id,
            tenant: null,
          },
          user,
          context: null,
          guest: false,
          impersonated: false,
        };
  } catch {
    return { status: "signed-out" };
  }
};
```

Correct: let the error propagate out of `read`. A caught failure answered as `signed-out` signs every user out on a network blip; a thrown one makes the first state `unavailable` and leaves an established session in place. Source: docs/writing-an-adapter.md#the-rules (rule 4).

### CRITICAL: Minting or ending without checking the request's session

An adapter that calls `sdk.getAccessToken()` or `sdk.signOut()` without comparing the SDK's current user with `request.session.principal` mints the next user's token for the previous user's request, or signs out a user who signed in meanwhile. The SDK can switch before Anchor hears of it. Source: docs/race-conditions.md (invariant 3).

### HIGH: Using the SDK's broadest sign-out

`end` that calls a default sign-out which revokes every device's session, or navigates the page, does more than end this session. Pick the narrowest call explicitly and leave global sign-out to `anchor.native`. Source: docs/writing-an-adapter.md#the-rules (rule 9).

### HIGH: Work in the factory or an asynchronous `open`

Calling the SDK, subscribing or awaiting in the factory breaks coldness. The conformance suite catches a listener installed by the factory, not a read or another call, so test those yourself. An `async open` returns a promise where the core expects the session. Install listeners in `open` and await readiness inside `read`. Source: src/types/SessionAdapter.ts.

### HIGH: Handing the core an SDK object as the user

An SDK user instance is not plain data, so it is kept by reference instead of copied and frozen, and it changes under the application. Map to a plain snapshot, and leave out values that differ on every read, such as `Date` objects, or every read publishes an update. Source: docs/writing-an-adapter.md#the-rules (rule 5), docs/adapters/better-auth.md.

### MEDIUM: A volatile `context`

A context built from token expiry, a refresh counter or a timestamp changes on every refresh, so each refresh replaces the session, rejects pending tokens and gives a new key. Fingerprint only what changes permissions. Source: docs/session-identity.md#the-security-context.

### MEDIUM: Swallowing an unsupported `forceRefresh`

Returning a cached token when `forceRefresh` is `true` and the SDK cannot refresh makes a 401 retry loop with the same token. Throw `AnchorError` `UNSUPPORTED`. Source: docs/writing-an-adapter.md#the-rules (rule 10).

## Completion

- The conformance suite passes with `observes` set truthfully and `switchSilently` provided for every adapter that declares profiles.
- A read that fails makes the first state `unavailable`, never `signed-out`.
- `getToken` and `end` refuse to act when the SDK holds another identity.
- `dispose()` leaves zero listeners on the SDK.
