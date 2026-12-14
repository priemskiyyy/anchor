---
name: svelte-session
description: "Use when adding Anchor to a Svelte 5 app with
  @priemskiyyy/anchor-svelte: providing the Anchor, typing it with Register,
  showing a screen for each session state, reading one value with useSession,
  loading data with the session's token, signing in through the SDK, and
  testing components over the mock adapter. Not for creating or starting the
  Anchor (anchor-runtime), minting tokens (session-tokens), ending a session
  (end-session) or reading the session in a SvelteKit load function
  (server-sessions)."
metadata:
  purpose: "Teach Svelte components to keep the object useSession returns and read .current where Svelte tracks it, since the value subscribes in an effect after mount, while the Anchor is created, started and disposed outside Svelte, instead of destructuring current or mirroring it into $state."
  type: framework
  framework: svelte
  library: "@priemskiyyy/anchor-svelte"
  library_version: "0.1.1"
sources:
  - src/index.ts
  - src/utilities/useSession.ts
  - src/utilities/useAnchor.ts
  - src/utilities/internal/useObservableValue.svelte.ts
  - priemskiyyy/anchor:docs/svelte.md
requires:
  - "@priemskiyyy/anchor#anchor-runtime"
  - "@priemskiyyy/anchor#session-tokens"
---

# Anchor in Svelte

Read anchor-runtime and session-tokens first: this skill covers the component side. The Anchor is created, started and disposed outside Svelte. The utilities only observe it: they never start the Anchor, read the identity provider, mint a token or end a session.

## Rules

- Create the Anchor in a module, start it once in the browser, publish it with `AnchorProvider`, and never dispose it in a component. [Setup](#setup).
- Call `useSession()` once at the top of a component's script, never inside `$derived` or a handler. [Show a screen for each session state](#show-a-screen-for-each-session-state).
- Keep the object `useSession()` returns and read `.current` only where Svelte tracks it: markup, derived values and effects. [Select one value with a selector](#select-one-value-with-a-selector).
- Branch on all five states, and send only `signed-out` to sign-in. [Show a screen for each session state](#show-a-screen-for-each-session-state).
- Load data with TanStack Query keyed by `props.session.key`, never in an `$effect` that writes `$state`. [Load data for the signed-in session](#load-data-for-the-signed-in-session).
- After a provider SDK call the adapter does not observe, await `anchor.sync()`. [Sign in through the SDK](#sign-in-through-the-sdk).

## Setup

```ts
// src/anchor.ts
import { Anchor } from "@priemskiyyy/anchor";
import { firebase, idToken } from "@priemskiyyy/anchor-firebase";
import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";

const app = initializeApp({
  apiKey: "demo-key",
  authDomain: "acme.firebaseapp.com",
  projectId: "acme",
});

export const auth = getAuth(app);

export const anchor = new Anchor({
  adapter: firebase({ sdk: auth, tokens: { api: idToken() } }),
});

declare module "@priemskiyyy/anchor-svelte" {
  interface Register {
    anchor: typeof anchor;
  }
}
```

```svelte
<!-- src/App.svelte -->
<script lang="ts">
  import { AnchorProvider } from "@priemskiyyy/anchor-svelte";
  import { QueryClient, QueryClientProvider } from "@tanstack/svelte-query";
  import { anchor } from "./anchor";
  import Account from "./Account.svelte";

  const queryClient = new QueryClient();

  anchor.start().catch(reportError);
</script>

<QueryClientProvider client={queryClient}>
  <AnchorProvider {anchor}>
    <Account />
  </AnchorProvider>
</QueryClientProvider>
```

- The package needs Svelte 5.7 or newer and ships Svelte sources, so the application's own Svelte compiles it.
- `start()` is idempotent, so starting from the root component of a client-only app is safe. A module such as `src/main.ts` works as well.
- Under SvelteKit or any other server rendering, a component's script runs on the server too. Start the browser Anchor only where the browser runs, such as `onMount` in the root layout.
- The `Register` augmentation types every utility and every `Registered*` type with this Anchor: its user, its token profiles and its SDK.
- The `AnchorProvider` component publishes the Anchor to the utilities. It neither starts nor disposes the Anchor.

## Core Patterns

### Show a screen for each session state

Use this when a component renders something different for each session state.

```svelte
<!-- src/Account.svelte -->
<script lang="ts">
  import { useSession } from "@priemskiyyy/anchor-svelte";
  import Projects from "./Projects.svelte";

  const state = useSession();
</script>

{#if state.current.status === "initializing"}
  <p>Restoring your session</p>
{:else if state.current.status === "unavailable"}
  <p>The sign-in service cannot be reached ({state.current.error.code}).</p>
{:else if state.current.status === "action-required"}
  <p>Finish {state.current.action.kind} to continue.</p>
{:else if state.current.status === "signed-out"}
  <p>Signed out</p>
{:else if state.current.status === "signed-in"}
  <Projects session={state.current.session} />
{/if}
```

- `useSession()` returns `{ current }`, a getter Svelte tracks wherever it is read: markup, `$derived` and `$effect`.
- The last branch names `signed-in` too, with no `{:else}`, so a state added later renders nothing instead of the signed-in screen. Only `signed-out` means nobody is signed in.
- Effects never run on the server and run after mount on the client. So on the server and until a component is mounted, `useSession()` reads `initializing`, and the server markup and the hydrating render agree.
- In SvelteKit, request-scoped state on the server comes from `@priemskiyyy/anchor-server` in a `load` function or hook (server-sessions skill), never from a client Anchor.

### Select one value with a selector

Use this when a component needs one value of the state, such as the user's name.

```ts
// src/useDisplayName.ts
import { useSession } from "@priemskiyyy/anchor-svelte";

export const useDisplayName = () =>
  useSession((state) =>
    state.status === "signed-in" ? state.session.user.displayName : null,
  );
```

- A selector's `current` changes only when its selection changes by `Object.is`.
- Select a primitive or a reference the state already holds. A selector that builds a new object changes on every state update.
- A utility of your own that calls `useSession` must itself be called while a component is created.

### Load data for the signed-in session

Use this when a component fetches data with the session's token or signs the user out.

```svelte
<!-- src/Projects.svelte -->
<script lang="ts">
  import type { RegisteredSession } from "@priemskiyyy/anchor-svelte";
  import { createQuery } from "@tanstack/svelte-query";
  import { z } from "zod";

  type ProjectsProps = { session: RegisteredSession };

  const projectsSchema = z.array(
    z.object({ id: z.string(), name: z.string() }),
  );

  const props: ProjectsProps = $props();

  const projects = createQuery(() => ({
    queryKey: ["projects", props.session.key],
    queryFn: async ({ signal }) => {
      const token = await props.session.getToken("api", { signal });
      const response = await fetch("https://api.example.com/projects", {
        headers: {
          authorization: `${token.scheme ?? "Bearer"} ${token.value}`,
        },
        signal,
      });

      return projectsSchema.parse(await response.json());
    },
  }));

  const handleSignOutClick = () =>
    props.session
      .end()
      .then((result) => {
        if (result.navigation !== null) {
          location.assign(result.navigation.url);
        }
      })
      .catch(reportError);
</script>

<ul>
  {#each projects.data ?? [] as project (project.id)}
    <li>{project.name}</li>
  {/each}
</ul>
<button type="button" onclick={handleSignOutClick}>Sign out</button>
```

- The query options are a function that reads `props.session`. A replaced session with a new `key` starts its own query, and the token is asked of that session inside the query function.
- A request from a replaced session rejects with `SESSION_CHANGED`.
- `end()` rejects with `END_FAILED` when the identity provider refused, so the handler reports the failure instead of leaving it unhandled. The end-session skill covers telling the user.
- Never load data in an `$effect` that writes `$state`.

### Sign in through the SDK

Use this when a component calls the provider SDK directly, such as a sign-in popup.

```svelte
<!-- src/SignInButton.svelte -->
<script lang="ts">
  import { useAnchor } from "@priemskiyyy/anchor-svelte";
  import { GoogleAuthProvider, signInWithPopup } from "firebase/auth";

  const anchor = useAnchor();

  const handleSignInClick = () =>
    signInWithPopup(anchor.native, new GoogleAuthProvider()).catch(reportError);
</script>

<button type="button" onclick={handleSignInClick}>Sign in with Google</button>
```

- `useAnchor()` returns the Anchor the provider held when the component was created. Use it for `anchor.native` and `anchor.sync()`.
- `useSession()` follows a provider given another Anchor.
- After a native call on an adapter that observes nothing, await `anchor.sync()`. Those adapters are Auth0, HTTP, and Auth.js in the same tab.

### Test a component over the mock adapter

Use this when a component test needs a signed-in user without the real SDK.

```svelte
<!-- src/Greeting.svelte -->
<script lang="ts">
  import { useDisplayName } from "./useDisplayName";

  const name = useDisplayName();
</script>

<p>{name.current ?? "Welcome"}</p>
```

```svelte
<!-- src/GreetingRoot.svelte -->
<script lang="ts">
  import { AnchorProvider } from "@priemskiyyy/anchor-svelte";
  import type { RegisteredAnchor } from "@priemskiyyy/anchor-svelte";
  import Greeting from "./Greeting.svelte";

  type GreetingRootProps = { anchor: RegisteredAnchor };

  const { anchor }: GreetingRootProps = $props();
</script>

<AnchorProvider {anchor}>
  <Greeting />
</AnchorProvider>
```

```ts
// src/Greeting.test.ts
import { Anchor } from "@priemskiyyy/anchor";
import { createMockAdapter } from "@priemskiyyy/anchor/mock";
import type {
  RegisteredTokenProfile,
  RegisteredUser,
} from "@priemskiyyy/anchor-svelte";
import { render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { expect, test } from "vitest";
import { auth } from "src/anchor";
import GreetingRoot from "src/GreetingRoot.svelte";

test("a signed-in provider greets the user by name", async () => {
  const mock = createMockAdapter<RegisteredUser, RegisteredTokenProfile>({
    answer: {
      status: "signed-in",
      principal: {
        authority: "https://securetoken.google.com/acme",
        subject: "ada",
        tenant: null,
      },
      user: {
        uid: "ada",
        email: "ada@example.com",
        emailVerified: true,
        displayName: "Ada",
        photoURL: null,
        phoneNumber: null,
      },
      context: null,
      guest: false,
      impersonated: false,
    },
    tokens: { api: {} },
  });
  const anchor = new Anchor({ adapter: { ...mock.adapter, native: auth } });
  const view = render(GreetingRoot, { props: { anchor } });

  await anchor.start();
  await tick();

  expect(screen.getByRole("paragraph").textContent).toBe("Ada");

  view.unmount();
  anchor.dispose();
});
```

- A small root component renders the provider around the component under test.
- Pass the Anchor under `props`. `anchor` is also the name of a Svelte mount option, so `render(GreetingRoot, { anchor })` hands it to Svelte as the DOM node to insert before.
- The provider takes the registered Anchor type. The mock adapter's own `native` is `{ name }`, so the test gives it the application's SDK object as `native`.
- The test-sessions skill covers `push`, `change` and held calls.

## Common Mistakes

### CRITICAL: Destructuring `current` or reading it once

Wrong:

```svelte
<script lang="ts">
  import { useSession } from "@priemskiyyy/anchor-svelte";

  const { current } = useSession();
  const isSignedIn = current.status === "signed-in";
</script>

<p>{isSignedIn ? "Welcome back" : "Hello"}</p>
```

Correct:

```svelte
<script lang="ts">
  import { useSession } from "@priemskiyyy/anchor-svelte";

  const isSignedIn = useSession((state) => state.status === "signed-in");
</script>

<p>{isSignedIn.current ? "Welcome back" : "Hello"}</p>
```

`current` is a getter. Destructuring it, or reading it in the script body, takes the value once, and that value is always `initializing` because the subscription starts in an effect after mount. Keep the object and read `.current` in markup, `$derived` or `$effect`. Source: src/utilities/internal/useObservableValue.svelte.ts.

### HIGH: Calling `useSession` inside `$derived` or a handler

Wrong:

```svelte
<script lang="ts">
  import { useSession } from "@priemskiyyy/anchor-svelte";

  const status = $derived(useSession().current.status);
</script>

<p>{status}</p>
```

Correct:

```svelte
<script lang="ts">
  import { useSession } from "@priemskiyyy/anchor-svelte";

  const state = useSession();
  const status = $derived(state.current.status);
</script>

<p>{status}</p>
```

The Wrong `$derived` creates a new reader, with its own effect, on every evaluation, and each new reader starts at `initializing`, so the value does not follow the session. A `useSession()` call in a click handler reads context outside component initialization, and Svelte throws `lifecycle_outside_component`. Source: src/utilities/internal/useObservableValue.svelte.ts, src/utilities/internal/useProvidedAnchorValue.ts.

### HIGH: Mirroring the session into `$state`

Wrong:

```svelte
<script lang="ts">
  import { useAnchor } from "@priemskiyyy/anchor-svelte";

  const anchor = useAnchor();
  let state = $state(anchor.session.get());

  $effect(() =>
    anchor.session.subscribe(() => {
      state = anchor.session.get();
    }),
  );
</script>

<p>{state.status}</p>
```

Correct:

```svelte
<script lang="ts">
  import { useSession } from "@priemskiyyy/anchor-svelte";

  const state = useSession();
</script>

<p>{state.current.status}</p>
```

A hand-written subscription in `$effect` or `onMount` repeats what `useSession()` does and misses changes before the effect runs. The `$state` copy also reads the client state during hydration. Source: docs/svelte.md#read-the-session.

### HIGH: Disposing the Anchor in a component

Wrong:

```svelte
<script lang="ts">
  import { onDestroy } from "svelte";
  import { anchor } from "src/anchor";

  onDestroy(() => anchor.dispose());
</script>
```

Correct:

```ts
/// <reference types="vite/client" />
import { anchor } from "src/anchor";

if (import.meta.hot !== undefined) {
  import.meta.hot.dispose(() => {
    anchor.dispose();
  });
}
```

`onDestroy`, or an `$effect` cleanup that disposes, kills the Anchor when that component unmounts. A disposed Anchor never publishes again and rejects every operation with `DISPOSED`, so dispose it only on hot module replacement or shutdown. Source: src/context/AnchorProvider.svelte.

### HIGH: Leaving out the `Register` augmentation

Wrong:

```ts
import { Anchor } from "@priemskiyyy/anchor";
import { firebase, idToken } from "@priemskiyyy/anchor-firebase";
import { getAuth } from "firebase/auth";

export const anchor = new Anchor({
  adapter: firebase({ sdk: getAuth(), tokens: { api: idToken() } }),
});
```

Correct:

```ts
import { Anchor } from "@priemskiyyy/anchor";
import { firebase, idToken } from "@priemskiyyy/anchor-firebase";
import { getAuth } from "firebase/auth";

export const anchor = new Anchor({
  adapter: firebase({ sdk: getAuth(), tokens: { api: idToken() } }),
});

declare module "@priemskiyyy/anchor-svelte" {
  interface Register {
    anchor: typeof anchor;
  }
}
```

Without the augmentation, the session's user is `unknown`, any string passes as a profile, and the provider refuses an Anchor that declares token profiles. Augment `@priemskiyyy/anchor-svelte` once, next to the Anchor. Source: src/types/Register.ts.

### MEDIUM: Expecting `useAnchor()` to follow a new Anchor

`useAnchor()` returns the provider's Anchor at creation time. `useSession()` follows a provider given another Anchor, but values captured from `useAnchor()` do not. Outside an `AnchorProvider` both throw an `AnchorError` with `INVALID_CONFIGURATION`. Source: docs/svelte.md#api.

## Completion

- `grep -rn "anchor.dispose()" src --include="*.svelte"` prints nothing, and `AnchorProvider` wraps the tree once. If it fails, dispose the Anchor only on hot module replacement or shutdown, from a module.
- `grep -rn 'declare module "@priemskiyyy/anchor-svelte"' src` finds the `Register` augmentation once, and `svelte-check` reports 0 errors. If it fails, add the augmentation next to the Anchor as in Setup.
- `grep -rnE "const \{ current \}|derived\(useSession" src` prints nothing. If it fails, call `useSession()` once at the top of the script and read `.current` in markup, `$derived` or `$effect`.
- Rendering the account screen under the mock adapter shows a different screen for each of the five states, and only `signed-out` offers sign-in. If it fails, add the missing `{:else if}` branch.
- `grep -rn '\$effect' src` finds no effect that fetches data or writes `$state` from the session. If it fails, move the load into `createQuery` keyed by `props.session.key`.
