---
name: test-sessions
description: "Use when writing tests for code that reads an Anchor session,
  mints tokens or signs users out (@priemskiyyy/anchor/mock):
  createMockAdapter with answer, tokens and hold, settling and failing held
  reads, token requests and endings, push, change and invalidate to change
  the provider with or without telling Anchor, asserting on the recorded
  requests, testing a sign-out or an account switch mid-request, and
  disposing every Anchor. Component tests start here and continue in the
  framework skills; adapter conformance tests are in write-adapter."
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

Read anchor-runtime first. `createMockAdapter` from `@priemskiyyy/anchor/mock` is an adapter for tests. It records every call, can hold reads, token requests and endings until the test settles them, and models a provider whose state the test changes with or without telling Anchor. By default it behaves as a correct adapter: it mints and ends only for the session a request names.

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

`createMockAdapter<TUser, TProfile>(options)`:

| Option     | Meaning                                                                                                        |
| ---------- | -------------------------------------------------------------------------------------------------------------- |
| `answer`   | What the provider holds at first and what an unheld read answers; `signed-out` by default                      |
| `tokens`   | The profiles it declares, such as `{ api: {} }`                                                                |
| `hold`     | `true`, or `{ read, getToken, end }`: those calls wait for the test's `settle` or `fail`                       |
| `getToken` | `false` leaves `getToken` out, so tokens reject with `UNSUPPORTED`                                             |
| `end`      | `false` leaves `end` out, so endings reject with `UNSUPPORTED`                                                 |
| `onOpen`   | Runs inside every `open` with the observer; throwing fails the start, pushing models an SDK that emits at once |
| `name`     | The adapter's name, `mock` by default                                                                          |

It returns `adapter`, the recorded `reads`, `tokens`, `ends` and `sessions` (each with `observer` and `disposeCount`), and the provider controls `current()`, `push(answer)` (change and tell every observer), `change(answer)` (change silently, as an SDK that emits nothing; a `sync()` sees it) and `invalidate()` (tell observers something changed). Each recorded call has `settle(value?)` and `fail(error)`; `settle()` without a value answers what the provider holds now, and a default token is `{ value: "<profile>:<subject>:<n>", kind: "access-token", scheme: "Bearer" }`.

## Core Patterns

### Drive a race by holding a call

```ts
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

```ts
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

With `hold: { read: true }`, `start()` waits for the first read: settle or fail it before awaiting `start()`, or the test runs into the Anchor's `timeout`.

### Model an SDK that emits nothing

```ts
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

Use `push` for an adapter that observes its SDK (Firebase, Supabase, Clerk), `change` plus `sync()` for one that does not (Auth0, HTTP), and `invalidate()` for one that only reports that something changed.

### Test a sign-out

```ts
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

### Components

Every binding takes the Anchor as its provider's prop, so a component test renders the provider over an Anchor on the mock and mocks nothing at module level. The provider's prop type is the Anchor your application registers; react-session shows how to build a test Anchor of that type.

## Common Mistakes

### HIGH: Mocking the provider SDK or the Anchor module

`vi.mock("firebase/auth")` or a hand-written `{ session: { get: () => ... } }` object tests a fake of your own, without the commit rule, session binding, frozen snapshots or error codes. An Anchor over `createMockAdapter` is a real Anchor. Source: docs/testing.md.

### HIGH: Sleeping or faking timers to order events

`await new Promise((resolve) => setTimeout(resolve, 50))` between a token request and a sign-in passes or fails by timing. Hold the call, change the provider, then settle: the order is exactly the one you wrote. Fake timers belong only to tests of time-based rules such as the timeout. Source: CONTRIBUTING.md#code, docs/testing.md#drive-a-race.

### HIGH: Leaving an Anchor undisposed

A held call that the test never settles runs into the Anchor's `timeout`, and an Anchor left running keeps its listeners into the next test. Dispose every Anchor at the end of its test. Source: docs/testing.md#the-mock.

### MEDIUM: Pushing for an adapter that observes nothing

`mock.push(...)` for code written against Auth0 or the HTTP adapter passes even when the code forgets `anchor.sync()` after a native sign-in. Model that provider with `change(...)` and assert that the code syncs. Source: src/mock/types/MockAdapter.ts.

### MEDIUM: Asserting that a call happened instead of what it carried

`expect(mock.tokens.length).toBe(1)` misses a token minted for the wrong session. Assert the recorded `request.session.principal`, `profile` and `forceRefresh`. Source: CONTRIBUTING.md#testing.

## Completion

- Every test that interleaves events holds the call it races and settles it explicitly.
- Every Anchor is disposed when its test ends.
- No test mocks a provider SDK module to test session-dependent code.
- Assertions name the subject, profile or result each recorded call carried.
