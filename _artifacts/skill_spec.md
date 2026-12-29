# Anchor — Skill Spec

Anchor keeps one authentication session runtime over the provider SDK an application already uses: an adapter translates the SDK, the Anchor publishes five session states, and each session object mints its own tokens and ends itself. Framework bindings for React, Vue, Solid and Svelte observe it, server adapters read each request, and the devtools show what it did. The skills teach agents to subscribe instead of copying values, to leave the Anchor's lifecycle with its owner, to take tokens and endings from the session they belong to, and to use each adapter the way its SDK behaves.

## Domains

| Domain                            | Description                                                                                              | Skills                                                                                        |
| --------------------------------- | -------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Running the session               | Creating, starting, observing, syncing and disposing one Anchor, and the five session states.            | anchor-runtime                                                                                |
| Working with a session            | Tokens, session keys and endings, each bound to the session object they came from.                       | session-tokens, end-session                                                                   |
| Connecting providers              | Adapters that translate a provider SDK or your own endpoints onto the session contract, existing or new. | write-adapter, firebase-adapter, supabase-adapter, auth0-adapter, clerk-adapter, http-adapter |
| Testing sessions                  | The mock adapter, held calls for races, component tests and the conformance suites.                      | test-sessions                                                                                 |
| Adopting Anchor                   | Moving an application from direct provider SDK reads to Anchor, and between providers.                   | migrate-to-anchor                                                                             |
| Reading the session in components | The React, Vue, Solid and Svelte bindings over one Anchor.                                               | react-session, vue-session, solid-session, svelte-session                                     |
| Reading sessions on the server    | Per-request reads with server adapters, forwarded headers and allowlisted hydration.                     | server-sessions                                                                               |
| Inspecting sessions               | The devtools inspector, the TanStack Devtools plugin and anchor.diagnostics.                             | session-devtools                                                                              |

## Skill Inventory

| Skill             | Type      | Domain             | Package                    | Failure modes |
| ----------------- | --------- | ------------------ | -------------------------- | ------------- |
| anchor-runtime    | core      | session-runtime    | packages/core              | 8             |
| session-tokens    | core      | session-work       | packages/core              | 7             |
| end-session       | core      | session-work       | packages/core              | 6             |
| write-adapter     | core      | providers          | packages/core              | 7             |
| test-sessions     | core      | testing            | packages/core              | 5             |
| migrate-to-anchor | lifecycle | adoption           | packages/core              | 5             |
| react-session     | framework | framework-bindings | packages/react             | 7             |
| vue-session       | framework | framework-bindings | packages/vue               | 6             |
| solid-session     | framework | framework-bindings | packages/solid             | 5             |
| svelte-session    | framework | framework-bindings | packages/svelte            | 6             |
| server-sessions   | core      | server             | packages/server            | 5             |
| session-devtools  | core      | tooling            | packages/devtools          | 5             |
| firebase-adapter  | core      | providers          | packages/adapters/firebase | 5             |
| supabase-adapter  | core      | providers          | packages/adapters/supabase | 4             |
| auth0-adapter     | core      | providers          | packages/adapters/auth0    | 5             |
| clerk-adapter     | core      | providers          | packages/adapters/clerk    | 5             |
| http-adapter      | core      | providers          | packages/adapters/http     | 5             |

## Failure Mode Inventory

### anchor-runtime (8 failure modes)

| #   | Mistake                                                | Priority | Source                                        |
| --- | ------------------------------------------------------ | -------- | --------------------------------------------- |
| 1   | Treating `initializing` or `unavailable` as signed out | CRITICAL | docs/session-state.md                         |
| 2   | Copying the session once instead of subscribing        | HIGH     | docs/session-state.md#observing-it            |
| 3   | Expecting `subscribe` to replay                        | HIGH     | src/types/ObservableValue.ts                  |
| 4   | Forgetting `sync()` after a native call                | HIGH     | docs/getting-started.md#sign-in-with-your-sdk |
| 5   | Disposing on sign-out or in a component                | HIGH     | docs/session-state.md#dispose                 |
| 6   | Creating the Anchor inside a component or per call     | HIGH     | docs/getting-started.md#create-an-anchor      |
| 7   | Blocking the page on `start()` or leaving it unhandled | MEDIUM   | docs/react.md#set-it-up                       |
| 8   | Polling `sync()` on a timer                            | MEDIUM   | docs/browser-lifecycle.md                     |

### session-tokens (7 failure modes)

| #   | Mistake                                                      | Priority | Source                                                           |
| --- | ------------------------------------------------------------ | -------- | ---------------------------------------------------------------- |
| 1   | A token callback that reads the current session when it runs | CRITICAL | docs/simulcast.md, docs/session-identity.md#the-security-context |
| 2   | Storing or caching tokens                                    | CRITICAL | docs/security.md#tokens-and-credentials                          |
| 3   | Caching data without the session's key                       | HIGH     | docs/session-identity.md#the-key                                 |
| 4   | Reporting `SESSION_CHANGED` as a failure                     | HIGH     | docs/errors.md#recovering                                        |
| 5   | Assuming a bearer JWT                                        | HIGH     | docs/token-profiles.md#asking-for-a-token                        |
| 6   | Using `session.key` for durable per-user storage             | MEDIUM   | docs/session-identity.md#the-key                                 |
| 7   | Minting while rendering                                      | MEDIUM   | docs/react.md#use-the-session                                    |

### end-session (6 failure modes)

| #   | Mistake                                                      | Priority | Source                                             |
| --- | ------------------------------------------------------------ | -------- | -------------------------------------------------- |
| 1   | Calling the SDK's default sign-out for an ordinary sign-out  | CRITICAL | docs/ending-a-session.md#what-each-adapter-answers |
| 2   | Ignoring `result.navigation`                                 | HIGH     | docs/ending-a-session.md#the-result                |
| 3   | Clearing data before the ending, or regardless of its result | HIGH     | docs/silo.md#signing-out                           |
| 4   | Disposing the Anchor to sign out                             | HIGH     | docs/ending-a-session.md#what-happens              |
| 5   | Treating `remote: "unknown"` as a failure                    | MEDIUM   | docs/ending-a-session.md#the-result                |
| 6   | An unhandled `end()` in a click handler                      | MEDIUM   | docs/errors.md                                     |

### write-adapter (7 failure modes)

| #   | Mistake                                                  | Priority | Source                                                                      |
| --- | -------------------------------------------------------- | -------- | --------------------------------------------------------------------------- |
| 1   | Answering `signed-out` when the provider cannot tell     | CRITICAL | docs/writing-an-adapter.md#the-rules (rule 4)                               |
| 2   | Minting or ending without checking the request's session | CRITICAL | docs/race-conditions.md (invariant 3)                                       |
| 3   | Using the SDK's broadest sign-out                        | HIGH     | docs/writing-an-adapter.md#the-rules (rule 9)                               |
| 4   | Work in the factory or an asynchronous `open`            | HIGH     | src/types/SessionAdapter.ts                                                 |
| 5   | Handing the core an SDK object as the user               | HIGH     | docs/writing-an-adapter.md#the-rules (rule 5), docs/adapters/better-auth.md |
| 6   | A volatile `context`                                     | MEDIUM   | docs/session-identity.md#the-security-context                               |
| 7   | Swallowing an unsupported `forceRefresh`                 | MEDIUM   | docs/writing-an-adapter.md#the-rules (rule 10)                              |

### test-sessions (5 failure modes)

| #   | Mistake                                                   | Priority | Source                                             |
| --- | --------------------------------------------------------- | -------- | -------------------------------------------------- |
| 1   | Mocking the provider SDK or the Anchor module             | HIGH     | docs/testing.md                                    |
| 2   | Sleeping or faking timers to order events                 | HIGH     | CONTRIBUTING.md#code, docs/testing.md#drive-a-race |
| 3   | Leaving an Anchor undisposed                              | HIGH     | docs/testing.md#the-mock                           |
| 4   | Pushing for an adapter that observes nothing              | MEDIUM   | src/mock/types/MockAdapter.ts                      |
| 5   | Asserting that a call happened instead of what it carried | MEDIUM   | CONTRIBUTING.md#testing                            |

### migrate-to-anchor (5 failure modes)

| #   | Mistake                                             | Priority | Source                                         |
| --- | --------------------------------------------------- | -------- | ---------------------------------------------- |
| 1   | Keeping direct SDK reads beside Anchor              | HIGH     | docs/index.md#what-anchor-is                   |
| 2   | Collapsing the state to a boolean                   | HIGH     | docs/session-state.md#the-five-states          |
| 3   | Keeping an SDK token getter in the API client       | HIGH     | docs/token-profiles.md                         |
| 4   | Assuming the old provider's token shape             | MEDIUM   | docs/migrating-between-providers.md#tokens     |
| 5   | Forgetting that principals change with the provider | MEDIUM   | docs/migrating-between-providers.md#principals |

### react-session (8 failure modes)

| #   | Mistake                                                | Priority | Source                                                       |
| --- | ------------------------------------------------------ | -------- | ------------------------------------------------------------ |
| 1   | Reading the state once instead of subscribing          | CRITICAL | src/hooks/useSession.ts                                      |
| 2   | Mirroring the session into component state             | HIGH     | docs/react.md#usesession                                     |
| 3   | Reacting to a session change in an effect              | HIGH     | docs/session-state.md#observing-it                           |
| 4   | Starting or disposing the Anchor in a component        | HIGH     | src/context/AnchorProvider.tsx, docs/react.md#anchorprovider |
| 5   | Treating `initializing` as signed out in a route guard | HIGH     | docs/session-state.md#the-five-states                        |
| 6   | Leaving out the `Register` augmentation                | HIGH     | src/types/Register.ts                                        |
| 7   | Minting during render                                  | MEDIUM   | docs/react.md#use-the-session                                |
| 8   | Using the hooks outside the provider                   | MEDIUM   | src/hooks/useAnchor.ts                                       |

### vue-session (6 failure modes)

| #   | Mistake                                                                | Priority | Source                                           |
| --- | ---------------------------------------------------------------------- | -------- | ------------------------------------------------ |
| 1   | Reading `.value` once in `setup`                                       | CRITICAL | src/composables/internal/useObservableValue.ts   |
| 2   | Copying the state with `anchor.session.get()` or a manual subscription | HIGH     | docs/vue.md#read-the-session                     |
| 3   | Starting or disposing the Anchor in a component                        | HIGH     | src/context/AnchorProvider.ts                    |
| 4   | Leaving out the `Register` augmentation                                | HIGH     | src/types/Register.ts                            |
| 5   | Expecting `useAnchor()` to follow a new Anchor                         | MEDIUM   | docs/vue.md#api                                  |
| 6   | Calling the composables outside `setup` or outside a provider          | MEDIUM   | src/composables/internal/useProvidedAnchorRef.ts |

### solid-session (5 failure modes)

| #   | Mistake                                                          | Priority | Source                                               |
| --- | ---------------------------------------------------------------- | -------- | ---------------------------------------------------- |
| 1   | Reading the accessor once in the component body                  | CRITICAL | src/primitives/internal/useObservableValue.ts        |
| 2   | Destructuring props that carry the session                       | HIGH     | docs/solid.md#use-the-session                        |
| 3   | Starting or disposing the Anchor in a component                  | HIGH     | src/context/AnchorProvider.ts                        |
| 4   | Leaving out the `Register` augmentation                          | HIGH     | src/types/Register.ts                                |
| 5   | Using the primitives outside a provider or the component's owner | MEDIUM   | src/primitives/internal/useProvidedAnchorAccessor.ts |

### svelte-session (6 failure modes)

| #   | Mistake                                             | Priority | Source                                                                                                |
| --- | --------------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------- |
| 1   | Destructuring `current` or reading it once          | CRITICAL | src/utilities/internal/useObservableValue.svelte.ts                                                   |
| 2   | Calling `useSession` inside `$derived` or a handler | HIGH     | src/utilities/internal/useObservableValue.svelte.ts, src/utilities/internal/useProvidedAnchorValue.ts |
| 3   | Mirroring the session into `$state`                 | HIGH     | docs/svelte.md#read-the-session                                                                       |
| 4   | Disposing the Anchor in a component                 | HIGH     | src/context/AnchorProvider.svelte                                                                     |
| 5   | Leaving out the `Register` augmentation             | HIGH     | src/types/Register.ts                                                                                 |
| 6   | Expecting `useAnchor()` to follow a new Anchor      | MEDIUM   | docs/svelte.md#api                                                                                    |

### server-sessions (5 failure modes)

| #   | Mistake                                            | Priority | Source                                         |
| --- | -------------------------------------------------- | -------- | ---------------------------------------------- |
| 1   | Reading a browser Anchor on the server             | CRITICAL | docs/server-rendering.md#constructing-is-inert |
| 2   | Dropping `headers` in some branches                | HIGH     | docs/server-rendering.md#read-a-request        |
| 3   | Treating `unavailable` as signed out               | HIGH     | src/types/RequestSessionState.ts               |
| 4   | Serializing the session or the state into the page | HIGH     | src/getSessionHydration.ts                     |
| 5   | Starting the browser Anchor from the hydration     | MEDIUM   | docs/server-rendering.md#hydration             |

### session-devtools (5 failure modes)

| #   | Mistake                                              | Priority | Source                                  |
| --- | ---------------------------------------------------- | -------- | --------------------------------------- |
| 1   | Shipping the inspector in production                 | HIGH     | docs/devtools.md#the-devtools           |
| 2   | Rendering the React wrapper outside `AnchorProvider` | HIGH     | src/react.tsx                           |
| 3   | Mounting one inspector twice                         | MEDIUM   | src/AnchorDevtools.ts                   |
| 4   | Logging tokens to debug token problems               | MEDIUM   | docs/security.md#tokens-and-credentials |
| 5   | Expecting the inspector to change the session        | MEDIUM   | docs/devtools.md#the-devtools           |

### firebase-adapter (5 failure modes)

| #   | Mistake                                                   | Priority | Source                                                   |
| --- | --------------------------------------------------------- | -------- | -------------------------------------------------------- |
| 1   | Returning the Firebase `User` from the mapper             | HIGH     | docs/adapters/firebase.md#options                        |
| 2   | Expecting a profile edit to appear on its own             | HIGH     | docs/adapters/firebase.md#behavior                       |
| 3   | Reading claims from `currentUser` for a session           | MEDIUM   | docs/adapters/firebase.md#what-anchor-does-not-normalize |
| 4   | Reporting `remote: "not-applicable"` as a failed sign-out | MEDIUM   | docs/adapters/firebase.md#ending-the-session             |
| 5   | Using this package with `@react-native-firebase/auth`     | MEDIUM   | docs/adapters.md#client-adapters                         |

### supabase-adapter (4 failure modes)

| #   | Mistake                                                      | Priority | Source                                       |
| --- | ------------------------------------------------------------ | -------- | -------------------------------------------- |
| 1   | Calling `auth.signOut()` with its default scope              | CRITICAL | docs/adapters/supabase.md#ending-the-session |
| 2   | Reading `auth.getSession()` for API calls                    | HIGH     | docs/adapters/supabase.md#tokens             |
| 3   | Hard-coding `Bearer`                                         | MEDIUM   | docs/adapters/supabase.md#tokens             |
| 4   | Expecting the adapter to manage auto refresh on React Native | MEDIUM   | docs/adapters/supabase.md#behavior           |

### auth0-adapter (5 failure modes)

| #   | Mistake                                              | Priority | Source                                    |
| --- | ---------------------------------------------------- | -------- | ----------------------------------------- |
| 1   | Logging in without `anchor.sync()`                   | CRITICAL | docs/adapters/auth0.md#capabilities       |
| 2   | Ignoring `result.navigation`                         | HIGH     | docs/adapters/auth0.md#ending-the-session |
| 3   | Calling `client.logout()` for an ordinary sign-out   | HIGH     | docs/adapters/auth0.md#ending-the-session |
| 4   | Calling `getTokenSilently` directly for API requests | HIGH     | docs/adapters/auth0.md#tokens             |
| 5   | One `accessToken()` for several APIs                 | MEDIUM   | docs/token-profiles.md                    |

### clerk-adapter (5 failure modes)

| #   | Mistake                                               | Priority | Source                                         |
| --- | ----------------------------------------------------- | -------- | ---------------------------------------------- |
| 1   | Calling Clerk's `signOut()` for an ordinary sign-out  | HIGH     | docs/adapters/clerk.md#ending-the-session      |
| 2   | Treating `action-required` as signed in or signed out | HIGH     | docs/adapters/clerk.md#how-a-session-is-mapped |
| 3   | Keeping data across an organization switch            | HIGH     | docs/session-identity.md#the-security-context  |
| 4   | Reading the token from `instance.session` directly    | MEDIUM   | docs/adapters/clerk.md#tokens                  |
| 5   | Expecting the user mapper's metadata by default       | MEDIUM   | docs/adapters/clerk.md#how-a-session-is-mapped |

### http-adapter (5 failure modes)

| #   | Mistake                                                | Priority | Source                                        |
| --- | ------------------------------------------------------ | -------- | --------------------------------------------- |
| 1   | Returning `null` when the read fails                   | CRITICAL | docs/adapters/http.md#how-a-session-is-mapped |
| 2   | Token functions that do not name their own subject     | HIGH     | src/types/HttpToken.ts                        |
| 3   | Forgetting `anchor.sync()` after a sign-in or sign-out | HIGH     | docs/adapters/http.md#capabilities            |
| 4   | A volatile `context`                                   | MEDIUM   | docs/session-identity.md#the-security-context |
| 5   | An `end` that ends whatever the cookie names           | MEDIUM   | docs/adapters/http.md#ending-the-session      |

## Coverage and batch history

### Batch 1 — 2026-12-13, all packages 0.1.1, source revision 05bc624

- **Scope:** 17 skills. Core has six: the runtime, tokens and session keys, endings, writing an adapter, testing, and migrating to Anchor. Each of the four bindings has one, and so do the server package, devtools and the Firebase, Supabase, Auth0, Clerk and HTTP adapters. The browser hints are taught in anchor-runtime and the foreground hint on React Native in react-session. The other 15 adapters are planned entries in skill_tree.yaml.
- **Sources:** every claim was read against the package sources and docs listed in each skill's `sources`. Behavior that decides a failure mode was confirmed in the source:
  - the runtime's read coalescing, supersession and disposal (`SessionRuntime.ts`, `Anchor.ts`);
  - token sharing by profile and refresh mode (`SessionRecord.ts`);
  - the security-context fingerprint behind `session.key` (`getSecurityContextFingerprint.ts`);
  - each binding's subscription point (React `useSyncExternalStore`, Vue `onMounted`, Solid `onMount`, Svelte `$effect`);
  - the HTTP adapter's token identity checks (`getSessionToken.ts`);
  - the server hydration allowlist (`getSessionHydration.ts`).
- **Decisions:**
  - Prerequisites in another package use the consumer form `@priemskiyyy/anchor#<skill>`, because `requires` resolves bare names within the owning package only.
  - Solid examples carry `/** @jsxImportSource solid-js */` so they check against Solid's JSX types; the skill says a Solid project sets this in tsconfig instead.
  - The devtools and hot-module-replacement examples reference `vite/client`, so `import.meta.env` and `import.meta.hot` are typed, as in docs/devtools.md.
  - Component tests build a registered Anchor by spreading the mock adapter and giving it the application's SDK as `native`. The provider takes the registered Anchor type, and the mock's own `native` does not satisfy it.
  - The Svelte test passes the Anchor as `props`, because `anchor` is also a Svelte mount option.
  - `scripts/verify-packages.mjs` accepts the `skills/<name>` entries that sync appends to `files`, checked against the skills on disk, and ignores the trailing `tanstack-intent` keyword in the adapter keyword order.
  - No example is marked `no-check`.
- **Checks:**
  - `intent maintainer validate`: 17 skill files pass.
  - Every ts and tsx fence (111) compiled under `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes` and `verbatimModuleSyntax`, against the workspace sources with each binding registered, in per-fence projects removed afterwards. The result was 0 diagnostics.
  - Mutations were reported by the harness: React gave 6 diagnostics (`Register` removed, typos), Solid 3, devtools 2 and anchor-runtime 18.
  - The 2 Vue fences passed vue-tsc and the 8 Svelte fences passed svelte-check, each with 0 errors. A mutation in each was reported with 2 errors.
  - The executable examples ran under vitest from scratch projects, 27 tests in all:

    | Skill                                                                                        | Tests  | Mutation                                           | Failing tests              |
    | -------------------------------------------------------------------------------------------- | ------ | -------------------------------------------------- | -------------------------- |
    | write-adapter conformance                                                                    | 10     | the identity check removed from the token function | 1                          |
    | test-sessions                                                                                | 5      | a push and a `sync()` removed                      | 2                          |
    | react-session, vue-session, solid-session and svelte-session component tests                 | 1 each | `start()` removed                                  | the test, in every binding |
    | server-sessions (server adapter conformance and a setup handler answering 303 to `/sign-in`) | 8      | `signOut` broken                                   | 1                          |

  - An independent review of every claim against the sources reported 19 statements, and all were confirmed and corrected:
    - `sync()` resolves when a newer push superseded its read;
    - `crossTab()` installs a channel wherever `BroadcastChannel` exists, Node included;
    - native sign-in after `dispose()` succeeds but is never observed;
    - `session.key` is new after a sign-out and sign-in, not after every sign-in;
    - `getToken` during render joins pending work;
    - only `local` speaks for the device after an ending;
    - the conformance suite checks listeners, not every factory call;
    - a manual subscription does not render twice;
    - Solid's owner-based context works in computations created under the component;
    - a Svelte root component also runs during server rendering;
    - Svelte readers created in `$derived`;
    - the hydration passes `select` output through unchanged;
    - `JSON.stringify` on an `unavailable` state shows no provider cause;
    - Firebase identity checks include `tenantId`;
    - the supabase-js 2.27 and auth0-spa-js 2.4 floors;
    - Auth0's key changes with a new `sid`, not every login;
    - HTTP token checks of `tenant` and `context`;
    - `AnchorError` codes an adapter function keeps.

    The docs that shared these statements were corrected with them, along with docs/migrating-between-providers.md, which said Better Auth declares no token profiles.
- **Remaining work:**
  - the 15 planned adapter skills;
  - Intent checks of Vue and Svelte single-file component examples;
  - confirming that `crossTab()` propagates a sign-out between auth0-spa-js tabs that use the memory cache.

### Batch 2: 2026-12-14, all packages 0.1.1, source revision e06c2f5

- **Scope:** every example and recommendation in the 17 skills, checked against the maintainer's coding style, then every skill restructured for the agent that reads it. No library source changed.
- **Behavior changes in the guidance:**
  - The four bindings load data with TanStack Query keyed by `session.key`, instead of an effect, a watcher, `$effect` or `createResource` that writes state.
  - App-wide reactions to a sign-out, such as clearing the query cache, subscribe once at the app entry with `anchor.session.subscribe`. React gained the HIGH mistake "Reacting to a session change in an effect", and Vue's `useRedirectWhenSignedOut` watcher became an entry subscription.
  - Responses are parsed with zod at the trust boundary. A failed `end()`, `signInWithPopup` or `getToken` is caught, never left as an unhandled rejection.
  - React Native pull to refresh takes its pending state from `useTransition`.
- **Format:**
  - Each skill opens with a Rules list of its defaults.
  - Every CRITICAL and HIGH mistake has Wrong and Correct blocks.
  - Completion items are checks, each with what to do when it fails.
  - Descriptions are activation guidance under 600 characters.
  - write-adapter and react-session moved conditional detail into `references/`.
  - Every fact of the old text was listed and checked to survive.
- **Decisions:**
  - `metadata.purpose` stays as it was. solid-session's purpose still names effects and resources, which remain accurate tracking scopes in Solid.
  - The Vue component test keeps `view.text()`, because @testing-library/vue is not a dependency.
  - The http-adapter mistake "Token functions that leave out `subject`" is now "Token functions that do not name their own subject".
- **Checks:**
  - `intent maintainer validate`: 17 skill files pass.
  - 215 ts and tsx fences compile with 0 diagnostics.
  - The executable examples pass under vitest: react-session 1, server-sessions 7, solid-session 1, svelte-session 1, test-sessions 5, vue-session 1 and write-adapter 10. vue-tsc and svelte-check report 0 errors.
  - `pnpm check` exits 0.
