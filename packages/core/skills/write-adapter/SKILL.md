---
name: write-adapter
description: "Use when writing an Anchor adapter with @priemskiyyy/anchor for
  an auth SDK that has none: mapping the SDK's user and session to an answer
  Anchor accepts, telling Anchor about changes, minting tokens and signing out
  only for the session a request names, choosing the narrowest sign-out and
  the right error, and passing the conformance suite from
  @priemskiyyy/anchor/testing. Not for your own backend, where the HTTP
  adapter usually fits (http-adapter), or for request-scoped server reads
  (server-sessions)."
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

Read anchor-runtime first. An adapter translates one provider SDK onto the session contract. Revisions, session keys, token sharing, timeouts and error wrapping all live in the core, so the adapter owns no policy. Before writing one, check whether the provider speaks OpenID Connect (`@priemskiyyy/anchor-oidc`), or whether `@priemskiyyy/anchor-http` over your own client is enough.

## Rules

- Keep the factory cold and `open` synchronous: install listeners in `open` and await readiness inside `read`. See [Keep the factory cold and open synchronous](#keep-the-factory-cold-and-open-synchronous).
- Push a complete answer built from the event's own data, or invalidate. See [Push complete answers or invalidate](#push-complete-answers-or-invalidate).
- Answer `signed-out` only when the provider says so, and throw from `read` when it cannot tell. See [Answer only what the provider proves](#answer-only-what-the-provider-proves).
- Mint and end only for the session the request names, and throw `SESSION_CHANGED` otherwise. See [Bind tokens and endings to the session they name](#bind-tokens-and-endings-to-the-session-they-name).
- End with the SDK's narrowest sign-out. See [Bind tokens and endings to the session they name](#bind-tokens-and-endings-to-the-session-they-name).
- Look at what the SDK holds after each call, because a call that resolves may have failed. See [Believing a call because it resolved](#high-believing-a-call-because-it-resolved).
- Pass `testSessionAdapter` with `observes` set truthfully. See [Pass the conformance suite](#pass-the-conformance-suite).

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

- `SessionAdapter<TUser, TNative, TProfile>` is `{ name, native, tokens, open }`.
- `tokens` declares the profiles by name. The core reads only the names, and the value is whatever the adapter needs per profile.
- `open(observer)` returns `{ read, getToken?, end?, dispose? }`. A missing `getToken` or `end` makes the operation reject with `UNSUPPORTED`.
- Every method may answer a value or a promise.

## Core Patterns

### Keep the factory cold and open synchronous

Use this when deciding where the adapter calls the SDK, subscribes and waits for it. The `acme` factory in Setup has this shape: it only builds an object, and its `open` subscribes and returns at once.

- The factory only stores its options: no SDK call, no listener and no import of the provider at runtime. So it is safe at module scope and on a server.
- `open` installs the listeners and returns at once. Readiness, such as `authStateReady()` or Clerk's `loaded`, is awaited inside `read`.
- `open` may push from inside itself when the SDK emits on registration.

### Push complete answers or invalidate

Use this when wiring the SDK's change events to the observer.

| The SDK reports             | Call                                                 |
| --------------------------- | ---------------------------------------------------- |
| The new state, complete     | `observer.session(answer)`                           |
| Only that something changed | `observer.invalidate()`                              |
| Nothing                     | Neither; document `anchor.sync()` after native calls |

- A push commits at once as the newest observation. So build it from the event's own data, never from a value read earlier.

### Answer only what the provider proves

Use this when mapping the SDK's user and session to a `SessionAnswer`.

| Field or status       | Answer                                                                                                       |
| --------------------- | ------------------------------------------------------------------------------------------------------------ |
| `signed-out`          | Only when the provider positively says there is no session                                                   |
| `action-required`     | A pending or blocked session, with the provider's step as `action.kind`                                      |
| `principal.authority` | The issuer                                                                                                   |
| `principal.subject`   | The provider's stable user id                                                                                |
| `principal.tenant`    | The provider's tenant partition, or `null`                                                                   |
| `context`             | A deterministic string fingerprint of everything else that changes permissions, or `null`                    |
| `user`                | Plain data: a snapshot of the provider's user fields under their own names, or the result of a `user` mapper |

- When the provider cannot tell, after a network failure or a storage error, throw from `read`. The first state becomes `unavailable` with `READ_FAILED`, and later failures keep the current session.
- The `context` covers the organization, the provider session id and the impersonator. Any change of principal, `context`, `guest` or `impersonated` replaces the session with a new key.
- Call a `user` mapper in a getter of the answer: `get user() { return mapUser(user); }`. When it throws, the core still knows whose session it is: it keeps the last session of the same person, and makes the state `unavailable` for anybody else.
- The core copies and freezes arrays and plain objects in `user`. Anything else is kept as the same reference.
- The core checks every answer and refuses one outside the contract with `INVALID_ANSWER`. That covers a missing string subject, a context that is neither a string nor null, and missing guest or impersonated flags.

### Bind tokens and endings to the session they name

Use this when implementing `getToken` and `end`. The `acme` adapter in Setup checks with `isSessionUser`.

Every `getToken` and `end` request carries `session: { principal, context }`, exactly as the adapter answered it. It also carries a `signal` that aborts at the timeout, on replacement and on disposal: pass it to the SDK where it takes one.

- `getToken` mints only for that session. When the SDK now holds another identity, throw `new AnchorError({ code: "SESSION_CHANGED", message })`. Where the token is minted remotely, check again once it arrives.
- `end` ends only that session, with the SDK's narrowest sign-out, such as Supabase's `scope: "local"` or Clerk's `signOut({ sessionId })`. It answers `not-applicable` when the SDK no longer holds the session. Otherwise it reports what was proven: `local`, `remote`, and `navigation: { url }` when the provider needs a page visit.
- `dispose` removes every listener the adapter installed.

Read [Which error to throw](references/adapter-errors.md) when the SDK fails inside `getToken` or `end`, or cannot do what the request asks.

### Pass the conformance suite

Use this to verify the adapter through a real Anchor before anyone uses it.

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

- A fixture that declares profiles must provide `switchSilently`, or the suite fails.
- Vitest is an optional peer of `@priemskiyyy/anchor/testing`.
- Read [What the conformance suite checks](references/conformance-suite.md) when a check fails, or before relying on the suite for refresh, persistence, remote revocation or event ordering, which it cannot prove.

## Common Mistakes

### CRITICAL: Answering `signed-out` when the provider cannot tell

Wrong:

```ts
import type { SessionAnswer } from "@priemskiyyy/anchor";

declare const fetchUser: () => Promise<{ id: string } | null>;
declare const toAnswer: (
  user: { id: string } | null,
) => SessionAnswer<{ id: string }>;

export const read = async () => {
  try {
    return toAnswer(await fetchUser());
  } catch {
    return toAnswer(null);
  }
};
```

Correct:

```ts
import type { SessionAnswer } from "@priemskiyyy/anchor";

declare const fetchUser: () => Promise<{ id: string } | null>;
declare const toAnswer: (
  user: { id: string } | null,
) => SessionAnswer<{ id: string }>;

export const read = async () => toAnswer(await fetchUser());
```

A caught failure answered as `signed-out` signs every user out on a network blip. A thrown one makes the first state `unavailable` and leaves an established session in place. Source: docs/writing-an-adapter.md#the-rules (rule 4).

### CRITICAL: Minting or ending without checking the request's session

Wrong:

```ts
import type { Token, TokenRequest } from "@priemskiyyy/anchor";
import type { AcmeAuthLike } from "src/acme";

export const getToken = async (
  sdk: AcmeAuthLike,
  { forceRefresh }: TokenRequest<"api">,
) => {
  const user = await sdk.currentUser();

  if (user === null) {
    throw new Error("Acme holds no user.");
  }

  const value = await sdk.getAccessToken({ userId: user.id, forceRefresh });

  return { value, kind: "access-token", scheme: "Bearer" } satisfies Token;
};
```

Correct:

```ts
import { AnchorError } from "@priemskiyyy/anchor";
import type { Token, TokenRequest } from "@priemskiyyy/anchor";
import type { AcmeAuthLike } from "src/acme";

export const getToken = async (
  sdk: AcmeAuthLike,
  { session, forceRefresh }: TokenRequest<"api">,
) => {
  const user = await sdk.currentUser();

  if (user === null || user.id !== session.principal.subject) {
    throw new AnchorError({
      code: "SESSION_CHANGED",
      message: "Acme holds another user now.",
    });
  }

  const value = await sdk.getAccessToken({ userId: user.id, forceRefresh });

  return { value, kind: "access-token", scheme: "Bearer" } satisfies Token;
};
```

An adapter that calls `sdk.getAccessToken()` or `sdk.signOut()` without comparing the SDK's current user with `request.session.principal` acts for the wrong user. It mints the next user's token for the previous user's request, or signs out a user who signed in meanwhile, because the SDK can switch before Anchor hears of it. Source: docs/race-conditions.md (invariant 3).

### HIGH: Using the SDK's broadest sign-out

Wrong:

```ts
import type { SupabaseClient } from "@supabase/supabase-js";

export const signOutThisSession = (sdk: SupabaseClient) => sdk.auth.signOut();
```

Correct:

```ts
import type { SupabaseClient } from "@supabase/supabase-js";

export const signOutThisSession = (sdk: SupabaseClient) =>
  sdk.auth.signOut({ scope: "local" });
```

An `end` that calls a default sign-out which revokes every device's session, or navigates the page, does more than end this session. Pick the narrowest call explicitly and leave global sign-out to `anchor.native`. Source: docs/writing-an-adapter.md#the-rules (rule 9).

### HIGH: Work in the factory or an asynchronous `open`

Wrong:

```ts
import type { SessionAdapter, SessionAnswer } from "@priemskiyyy/anchor";
import type { AcmeAuthLike, AcmeUser } from "src/acme";

declare const toAnswer: (user: AcmeUser | null) => SessionAnswer<AcmeUser>;

export const acmeWithoutTokens = ({
  sdk,
}: {
  sdk: AcmeAuthLike;
}): SessionAdapter<AcmeUser, AcmeAuthLike> => {
  const firstUser = sdk.currentUser();

  return {
    name: "acme",
    native: sdk,
    tokens: {},
    open: (observer) => ({
      read: async () => toAnswer(await firstUser),
      dispose: sdk.onChange(() => observer.invalidate()),
    }),
  };
};
```

Correct:

```ts
import type { SessionAdapter, SessionAnswer } from "@priemskiyyy/anchor";
import type { AcmeAuthLike, AcmeUser } from "src/acme";

declare const toAnswer: (user: AcmeUser | null) => SessionAnswer<AcmeUser>;

export const acmeWithoutTokens = ({
  sdk,
}: {
  sdk: AcmeAuthLike;
}): SessionAdapter<AcmeUser, AcmeAuthLike> => ({
  name: "acme",
  native: sdk,
  tokens: {},
  open: (observer) => ({
    read: async () => toAnswer(await sdk.currentUser()),
    dispose: sdk.onChange(() => observer.invalidate()),
  }),
});
```

Calling the SDK, subscribing or awaiting in the factory breaks coldness, and a value read there is stale by the first `read`. The conformance suite catches a listener installed by the factory, not a read or another call, so test those yourself. An `async open` returns a promise where the core expects the session: install listeners in `open` and await readiness inside `read`. Source: src/types/SessionAdapter.ts.

### HIGH: Handing the core an SDK object as the user

Wrong:

```ts
import type { Principal, SessionAnswer } from "@priemskiyyy/anchor";

declare class AcmeSdkUser {
  id: string;
  name: string;
  lastSeenAt: Date;
}
declare const principalOf: (user: AcmeSdkUser) => Principal;

export const toAnswer = (user: AcmeSdkUser): SessionAnswer<AcmeSdkUser> => ({
  status: "signed-in",
  principal: principalOf(user),
  user,
  context: null,
  guest: false,
  impersonated: false,
});
```

Correct:

```ts
import type { Principal, SessionAnswer } from "@priemskiyyy/anchor";

declare class AcmeSdkUser {
  id: string;
  name: string;
  lastSeenAt: Date;
}
declare const principalOf: (user: AcmeSdkUser) => Principal;

export const toAnswer = (
  user: AcmeSdkUser,
): SessionAnswer<{ id: string; name: string }> => ({
  status: "signed-in",
  principal: principalOf(user),
  user: { id: user.id, name: user.name },
  context: null,
  guest: false,
  impersonated: false,
});
```

An SDK user instance is not plain data, so it is kept by reference instead of copied and frozen, and it changes under the application. Map it to a plain snapshot, and leave out values that differ on every read, such as `Date` objects, or every read publishes an update. Source: docs/writing-an-adapter.md#the-rules (rule 5), docs/adapters/better-auth.md.

### HIGH: Believing a call because it resolved

Many SDKs log a failure and resolve: a refresh that could not reach the server, a sign-out that the server refused. After the call, ask the SDK what it holds now, and answer that. A sign-out after which the SDK still holds the session throws or answers `local: "unknown"`. A refresh that failed throws from `read`, although the SDK still names a user. Source: docs/writing-an-adapter.md#what-an-sdk-does-behind-your-back.

### HIGH: Trusting what a token refresh leaves behind

- A read that makes the SDK refresh can cause an event, and `invalidate()` on that event reads again, without an end while the server is down. Ask only for events that say something new, and count the requests of one read in a test with a server that is down.
- A read that outlives the timeout is lost when the SDK reports no event for it. When the read's `signal` has aborted, push its answer, unless the SDK reported a change, a newer read started or `dispose` ran since.
- A refresh that still runs when `end` completes can put the ended session back into the SDK. Remember which session ended while your own call ran, do not push it, and clear it again when it arrives. Never clear anybody who signed in since, which can be the same person: the late answer may have replaced their login in the SDK, so keep what the SDK reported and store it again.

### MEDIUM: A volatile `context`

A context built from token expiry, a refresh counter or a timestamp changes on every refresh. So each refresh replaces the session, rejects pending tokens and gives a new key. Fingerprint only what changes permissions. Source: docs/session-identity.md#the-security-context.

### MEDIUM: Swallowing an unsupported `forceRefresh`

Returning a cached token when `forceRefresh` is `true` and the SDK cannot refresh makes a 401 retry loop with the same token. Throw an `AnchorError` with `UNSUPPORTED`. Source: docs/writing-an-adapter.md#the-rules (rule 10).

## Completion

- Run the conformance suite with `vitest run`: it passes with `observes` set to what the SDK really does, and with `switchSilently` provided when the adapter declares profiles. If a check fails, find it in [What the conformance suite checks](references/conformance-suite.md) and fix the rule it names.
- Make the fake's `currentUser` reject, then start an Anchor over the adapter: the state is `unavailable` with `READ_FAILED`. If it is `signed-out`, let the error propagate out of `read`.
- The suite's checks that the adapter refuses to mint for a session its SDK no longer holds, and that ending a replaced session signs nobody out, pass. If either fails, compare the SDK's current user with `request.session.principal` in `getToken` and `end`.
- After `anchor.dispose()`, the fake's listener count is zero. If it is not, return every unsubscribe from `dispose`.

## References

- [What the conformance suite checks](references/conformance-suite.md)
- [Which error to throw](references/adapter-errors.md)
