---
name: test-sessions
description: "Use when writing tests for code that reads the session, mints
  tokens or signs users out with @priemskiyyy/anchor/mock: setting up a test
  Anchor, testing a sign-out or an account switch in the middle of a request,
  simulating an unreachable provider and a retry or an SDK that emits nothing,
  checking which session each call was made for, and cleaning up after each
  test. Component tests start here and continue in the framework skills. Not
  for adapter conformance tests (write-adapter)."
metadata:
  purpose: "Teach how to test session-dependent code deterministically with the core's mock adapter, by holding provider calls and settling them in the order a race needs, instead of mocking SDK modules, sleeping or faking timers."
  type: core
  library: "@priemskiyyy/anchor"
  library_version: "0.1.1"
sources:
  - src/mock/createMockAdapter.ts
  - src/mock/types/MockAdapterOptions.ts
  - src/mock/types/MockAdapter.ts
  - priemskiyyy/anchor:docs/testing.md
requires:
  - anchor-runtime
---

# Testing session code

Read anchor-runtime first. `createMockAdapter` from `@priemskiyyy/anchor/mock` is an adapter for tests. It records every call, and it can hold reads, token requests and endings until the test settles them. It models a provider whose state the test changes with or without telling Anchor. By default it behaves as a correct adapter: it mints and ends only for the session a request names.

## Rules

- Test over a real Anchor on `createMockAdapter`, never a mocked SDK module or a fake Anchor. See [Setup](#setup).
- Dispose every Anchor when its test ends. See [Setup](#setup).
- Order a race by holding the call, changing the provider, then settling it. See [Drive a race by holding a call](#drive-a-race-by-holding-a-call).
- Settle or fail a held first read before awaiting `start()`. See [Drive a failure and a retry](#drive-a-failure-and-a-retry).
- Use `push` for an adapter that observes its SDK, and `change` plus `sync()` for one that does not. See [Model an SDK that emits nothing](#model-an-sdk-that-emits-nothing).
- Assert what each recorded call carried, not only that it happened. See [Test a sign-out](#test-a-sign-out).

## Setup

```ts
// src/testing/signedInAs.ts
import type { SessionAnswer } from "@priemskiyyy/anchor";

export type User = { name: string };

export const signedInAs = (name: string): SessionAnswer<User> => ({
  status: "signed-in",
  principal: {
    authority: "https://id.example.com",
    subject: name,
    tenant: null,
  },
  user: { name },
  context: null,
  guest: false,
  impersonated: false,
});
```

```ts
// src/session.test.ts
import { Anchor } from "@priemskiyyy/anchor";
import { createMockAdapter } from "@priemskiyyy/anchor/mock";
import { afterEach, expect, test } from "vitest";
import { signedInAs } from "src/testing/signedInAs";
import type { User } from "src/testing/signedInAs";

const anchors: Anchor<User, { name: string }, "api">[] = [];

afterEach(() => {
  anchors.splice(0).forEach((anchor) => anchor.dispose());
});

test("a signed-in provider resolves as signed-in", async () => {
  const mock = createMockAdapter<User, "api">({
    answer: signedInAs("ada"),
    tokens: { api: {} },
  });
  const anchor = new Anchor({ adapter: mock.adapter });

  anchors.push(anchor);
  await anchor.start();

  expect(anchor.session.get()).toMatchObject({
    status: "signed-in",
    session: { principal: { subject: "ada" }, user: { name: "ada" } },
  });
});
```

`createMockAdapter<TUser, TProfile>(options)` takes:

| Option     | Meaning                                                                                                        |
| ---------- | -------------------------------------------------------------------------------------------------------------- |
| `answer`   | What the provider holds at first and what an unheld read answers; `signed-out` by default                      |
| `tokens`   | The profiles it declares, such as `{ api: {} }`                                                                |
| `hold`     | `true`, or `{ read, getToken, end }`: those calls wait for the test's `settle` or `fail`                       |
| `getToken` | `false` leaves `getToken` out, so tokens reject with `UNSUPPORTED`                                             |
| `end`      | `false` leaves `end` out, so endings reject with `UNSUPPORTED`                                                 |
| `onOpen`   | Runs inside every `open` with the observer; throwing fails the start, pushing models an SDK that emits at once |
| `name`     | The adapter's name, `mock` by default                                                                          |

`createMockAdapter` returns:

| Member           | What it is                                                                      |
| ---------------- | ------------------------------------------------------------------------------- |
| `adapter`        | The adapter to pass to `new Anchor`                                             |
| `reads`          | Every recorded read                                                             |
| `tokens`         | Every recorded token request                                                    |
| `ends`           | Every recorded ending                                                           |
| `sessions`       | Every opened session, each with `observer` and `disposeCount`                   |
| `current()`      | What the provider holds now                                                     |
| `push(answer)`   | Changes the provider and tells every observer                                   |
| `change(answer)` | Changes the provider silently, as an SDK that emits nothing; a `sync()` sees it |
| `invalidate()`   | Tells observers that something changed                                          |

- Each recorded call has `settle(value?)` and `fail(error)`. `settle()` without a value answers what the provider holds now.
- A default token is `{ value: "<profile>:<subject>:<n>", kind: "access-token", scheme: "Bearer" }`.

## Core Patterns

### Drive a race by holding a call

Use this when a test checks what happens when the provider changes while a call is in flight.

```ts
// src/race.test.ts
import { Anchor } from "@priemskiyyy/anchor";
import { createMockAdapter } from "@priemskiyyy/anchor/mock";
import { expect, test } from "vitest";
import { signedInAs } from "src/testing/signedInAs";
import type { User } from "src/testing/signedInAs";

test("a token requested for Ada never resolves for Grace", async () => {
  const mock = createMockAdapter<User, "api">({
    answer: signedInAs("ada"),
    tokens: { api: {} },
    hold: { getToken: true },
  });
  const anchor = new Anchor({ adapter: mock.adapter });

  await anchor.start();

  const state = anchor.session.get();

  if (state.status !== "signed-in") {
    throw new Error("Ada should be signed in.");
  }

  const token = state.session.getToken("api");

  mock.push(signedInAs("grace"));

  await expect(token).rejects.toMatchObject({ code: "SESSION_CHANGED" });
  expect(
    mock.tokens.map(({ request }) => request.session.principal.subject),
  ).toEqual(["ada"]);

  anchor.dispose();
});
```

### Drive a failure and a retry

Use this when a test checks an unreachable provider and the recovery that follows.

```ts
// src/retry.test.ts
import { Anchor } from "@priemskiyyy/anchor";
import { createMockAdapter } from "@priemskiyyy/anchor/mock";
import { expect, test } from "vitest";
import { signedInAs } from "src/testing/signedInAs";
import type { User } from "src/testing/signedInAs";

test("an unreachable provider is unavailable until a read gets through", async () => {
  const mock = createMockAdapter<User>({
    answer: signedInAs("ada"),
    hold: { read: true },
  });
  const anchor = new Anchor({ adapter: mock.adapter });
  const started = anchor.start();

  mock.reads[0]?.fail(new Error("offline"));
  await started;

  expect(anchor.session.get()).toMatchObject({
    status: "unavailable",
    error: { code: "READ_FAILED" },
  });

  const synced = anchor.sync();

  mock.reads[1]?.settle();
  await synced;

  expect(anchor.session.get()).toMatchObject({ status: "signed-in" });

  anchor.dispose();
});
```

- With `hold: { read: true }`, `start()` waits for the first read. Settle or fail it before awaiting `start()`, or the test runs into the Anchor's `timeout`.

### Model an SDK that emits nothing

Use this when the code under test runs on an adapter that cannot hear its SDK.

```ts
// src/silentSignIn.test.ts
import { Anchor } from "@priemskiyyy/anchor";
import { createMockAdapter } from "@priemskiyyy/anchor/mock";
import { expect, test } from "vitest";
import { signedInAs } from "src/testing/signedInAs";
import type { User } from "src/testing/signedInAs";

test("a silent sign-in is seen after sync", async () => {
  const mock = createMockAdapter<User>();
  const anchor = new Anchor({ adapter: mock.adapter });

  await anchor.start();
  mock.change(signedInAs("ada"));

  expect(anchor.session.get().status).toBe("signed-out");

  await anchor.sync();

  expect(anchor.session.get().status).toBe("signed-in");

  anchor.dispose();
});
```

| The adapter under test                              | Change the provider with        |
| --------------------------------------------------- | ------------------------------- |
| Observes its SDK, such as Firebase, Supabase, Clerk | `push(answer)`                  |
| Observes nothing, such as Auth0 or HTTP             | `change(answer)`, then `sync()` |
| Only reports that something changed                 | `invalidate()`                  |

### Test a sign-out

Use this when a test checks a sign-out flow and what its ending proved.

```ts
// src/signOut.test.ts
import { Anchor } from "@priemskiyyy/anchor";
import { createMockAdapter } from "@priemskiyyy/anchor/mock";
import { expect, test } from "vitest";
import { signedInAs } from "src/testing/signedInAs";
import type { User } from "src/testing/signedInAs";

test("ending the session signs out and reports what it proved", async () => {
  const mock = createMockAdapter<User>({ answer: signedInAs("ada") });
  const anchor = new Anchor({ adapter: mock.adapter });

  await anchor.start();

  const state = anchor.session.get();

  if (state.status !== "signed-in") {
    throw new Error("Ada should be signed in.");
  }

  await expect(state.session.end()).resolves.toEqual({
    local: "completed",
    remote: "not-applicable",
    navigation: null,
  });
  expect(anchor.session.get().status).toBe("signed-out");
  expect(
    mock.ends.map(({ request }) => request.session.principal.subject),
  ).toEqual(["ada"]);

  anchor.dispose();
});
```

### Test a component through its binding

Use this when a component reads the session through a binding.

- Every binding takes the Anchor as its provider's prop.
- So a component test renders the provider over an Anchor on the mock, and mocks nothing at module level.
- The provider's prop type is the Anchor your application registers. react-session shows how to build a test Anchor of that type.

## Common Mistakes

### HIGH: Mocking the provider SDK or the Anchor module

Wrong:

```ts
import { vi } from "vitest";

vi.mock("firebase/auth", () => ({
  getAuth: () => ({ currentUser: { uid: "ada" } }),
}));
```

Correct:

```ts
import { Anchor } from "@priemskiyyy/anchor";
import { createMockAdapter } from "@priemskiyyy/anchor/mock";
import { signedInAs } from "src/testing/signedInAs";
import type { User } from "src/testing/signedInAs";

const mock = createMockAdapter<User>({ answer: signedInAs("ada") });

export const anchor = new Anchor({ adapter: mock.adapter });
```

`vi.mock("firebase/auth")` or a hand-written `{ session: { get: () => ... } }` object tests a fake of your own. It has none of the commit rule, session binding, frozen snapshots or error codes, while an Anchor over `createMockAdapter` is a real Anchor. Source: docs/testing.md.

### HIGH: Sleeping or faking timers to order events

Wrong:

```ts
import type { AnchorSession } from "@priemskiyyy/anchor";
import type { MockAdapter } from "@priemskiyyy/anchor/mock";
import { signedInAs } from "src/testing/signedInAs";
import type { User } from "src/testing/signedInAs";

export const switchUserMidRequest = async (
  session: AnchorSession<User, "api">,
  mock: MockAdapter<User, "api">,
) => {
  const token = session.getToken("api");

  await new Promise((resolve) => setTimeout(resolve, 50));
  mock.push(signedInAs("grace"));

  return token;
};
```

Correct:

```ts
import type { AnchorSession } from "@priemskiyyy/anchor";
import type { MockAdapter } from "@priemskiyyy/anchor/mock";
import { signedInAs } from "src/testing/signedInAs";
import type { User } from "src/testing/signedInAs";

export const switchUserMidRequest = (
  session: AnchorSession<User, "api">,
  heldMock: MockAdapter<User, "api">,
) => {
  const token = session.getToken("api");

  heldMock.push(signedInAs("grace"));

  return token;
};
```

A sleep between a token request and a sign-in passes or fails by timing. Create the mock with `hold: { getToken: true }`, change the provider, then settle: the order is exactly the one you wrote. Fake timers belong only to tests of time-based rules such as the timeout. Source: CONTRIBUTING.md#code, docs/testing.md#drive-a-race.

### HIGH: Leaving an Anchor undisposed

Wrong:

```ts
import { Anchor } from "@priemskiyyy/anchor";
import { createMockAdapter } from "@priemskiyyy/anchor/mock";
import { expect, test } from "vitest";

test("starts signed out", async () => {
  const anchor = new Anchor({ adapter: createMockAdapter().adapter });

  await anchor.start();

  expect(anchor.session.get().status).toBe("signed-out");
});
```

Correct:

```ts
import { Anchor } from "@priemskiyyy/anchor";
import { createMockAdapter } from "@priemskiyyy/anchor/mock";
import { expect, test } from "vitest";

test("starts signed out", async () => {
  const anchor = new Anchor({ adapter: createMockAdapter().adapter });

  await anchor.start();

  expect(anchor.session.get().status).toBe("signed-out");

  anchor.dispose();
});
```

A held call that the test never settles runs into the Anchor's `timeout`. An Anchor left running keeps its listeners into the next test. Source: docs/testing.md#the-mock.

### MEDIUM: Pushing for an adapter that observes nothing

`mock.push(...)` for code written against Auth0 or the HTTP adapter passes even when the code forgets `anchor.sync()` after a native sign-in. Model that provider with `change(...)` and assert that the code syncs. Source: src/mock/types/MockAdapter.ts.

### MEDIUM: Asserting that a call happened instead of what it carried

`expect(mock.tokens.length).toBe(1)` misses a token minted for the wrong session. Assert the recorded `request.session.principal`, `profile` and `forceRefresh`. Source: CONTRIBUTING.md#testing.

## Completion

- Run `grep -rnE "setTimeout|useFakeTimers|advanceTimers" src --include=*.test.ts`: no hit orders session events. If one does, hold the raced call and settle it explicitly.
- Run `grep -rn "new Anchor" src --include=*.test.ts`: each Anchor is disposed at the end of its test or in `afterEach`. If one is not, add it to the disposed list.
- Run `grep -rnE "vi\.mock\(.*(firebase|supabase|auth0|clerk)" src`: nothing matches. If something does, replace the module mock with an Anchor over `createMockAdapter`.
- Run `grep -rnE "mock\.(tokens|reads|ends)\.length" src`: nothing matches. If something does, assert the subject, profile or result each recorded call carried.
