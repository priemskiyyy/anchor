---
name: solid-session
description: "Use when reading an Anchor session in Solid 1.9 with
  @priemskiyyy/anchor-solid: AnchorProvider, the Register augmentation,
  useSession as an accessor with or without a selector, useAnchor for sync()
  and native SDK calls, branching JSX on the five session states with Switch,
  Match and Show, loading data with TanStack Query keyed by the session,
  passing a RegisteredSession to components that mint tokens or sign out, server
  rendering and hydration, and component tests with @solidjs/testing-library
  over the mock adapter."
metadata:
  purpose: "Teach Solid components, which run once, to call the session accessor inside JSX, memos and query options instead of reading it once in the component body, while the Anchor is created, started and disposed outside Solid."
  type: framework
  framework: solid
  library: "@priemskiyyy/anchor-solid"
  library_version: "0.1.1"
sources:
  - src/index.ts
  - src/primitives/useSession.ts
  - src/primitives/useAnchor.ts
  - src/primitives/internal/useObservableValue.ts
  - priemskiyyy/anchor:docs/solid.md
requires:
  - "@priemskiyyy/anchor#anchor-runtime"
  - "@priemskiyyy/anchor#session-tokens"
---

# Anchor in Solid

Read anchor-runtime and session-tokens first: this skill covers the component side. The Anchor is created, started and disposed outside Solid; the provider publishes it and the primitives observe it. They never start the Anchor, read the provider, mint a token or end a session. The package needs Solid 1.9 or newer. The examples carry a `/** @jsxImportSource solid-js */` pragma so they type-check on their own; a Solid project sets `"jsxImportSource": "solid-js"` in its tsconfig instead.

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

declare module "@priemskiyyy/anchor-solid" {
  interface Register {
    anchor: typeof anchor;
  }
}
```

```tsx
/** @jsxImportSource solid-js */
// src/index.tsx
import { AnchorProvider } from "@priemskiyyy/anchor-solid";
import { QueryClient, QueryClientProvider } from "@tanstack/solid-query";
import { render } from "solid-js/web";
import { anchor } from "src/anchor";
import { Account } from "src/Account";

const queryClient = new QueryClient();

anchor.start().catch(reportError);

const root = document.getElementById("root");

if (root !== null) {
  render(
    () => (
      <QueryClientProvider client={queryClient}>
        <AnchorProvider anchor={anchor}>
          <Account />
        </AnchorProvider>
      </QueryClientProvider>
    ),
    root,
  );
}
```

The `Register` augmentation types every primitive and every `Registered*` type with this Anchor: its user, its token profiles and its SDK. The provider neither starts nor disposes the Anchor.

## Core Patterns

### Branch JSX on the five states

```tsx
/** @jsxImportSource solid-js */
// src/Account.tsx
import { useSession } from "@priemskiyyy/anchor-solid";
import { Match, Switch } from "solid-js";
import { Projects } from "src/Projects";

export const Account = () => {
  const state = useSession();
  const session = useSession((current) =>
    current.status === "signed-in" ? current.session : null,
  );
  const action = useSession((current) =>
    current.status === "action-required" ? current.action : null,
  );

  return (
    <Switch>
      <Match when={state().status === "initializing"}>
        <p>Restoring your session</p>
      </Match>
      <Match when={state().status === "unavailable"}>
        <p>The sign-in service cannot be reached.</p>
      </Match>
      <Match when={state().status === "signed-out"}>
        <p>Signed out</p>
      </Match>
      <Match when={action()}>
        {(current) => <p>Finish {current().kind} to continue.</p>}
      </Match>
      <Match when={session()}>
        {(current) => <Projects session={current()} />}
      </Match>
    </Switch>
  );
};
```

`useSession()` returns an `Accessor`. A component body runs once, so the accessor is called where Solid tracks it: in JSX, `createMemo` and the options function of a query. A selector returning the session or `null` lets `<Match>` and `<Show>` hand a narrowed accessor to their children. Only `signed-out` means nobody is signed in.

### Select one value

```ts
// src/useDisplayName.ts
import { useSession } from "@priemskiyyy/anchor-solid";

export const useDisplayName = () => {
  const name = useSession((state) =>
    state.status === "signed-in" ? state.session.user.displayName : null,
  );

  return () => name() ?? "Welcome";
};
```

A selector's accessor is a memo compared by `Object.is`, so it notifies only when its selection changes. Select a primitive or a reference the state already holds; a selector that builds a new object notifies on every state change.

### Load data for the session it belongs to

```tsx
/** @jsxImportSource solid-js */
// src/Projects.tsx
import type { RegisteredSession } from "@priemskiyyy/anchor-solid";
import { useQuery } from "@tanstack/solid-query";
import { For } from "solid-js";
import { z } from "zod";

const projectsSchema = z.array(z.object({ id: z.string(), name: z.string() }));

type ProjectsProps = { session: RegisteredSession };

export const Projects = (props: ProjectsProps) => {
  const projects = useQuery(() => ({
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

  return (
    <section>
      <ul>
        <For each={projects.data ?? []}>
          {(project) => <li>{project.name}</li>}
        </For>
      </ul>
      <button onClick={handleSignOutClick}>Sign out</button>
    </section>
  );
};
```

Read the session through `props.session`, never a destructured copy, so the query options follow a replaced session: a new `key` starts its own query, and the token is asked of that session inside the query function. A request from a replaced session rejects with `SESSION_CHANGED`. `end()` rejects with `END_FAILED` when the provider refused, so the handler reports the failure instead of leaving it unhandled (end-session covers telling the user).

### Call the SDK and read again with `useAnchor`

```tsx
/** @jsxImportSource solid-js */
import { useAnchor } from "@priemskiyyy/anchor-solid";
import { GoogleAuthProvider, signInWithPopup } from "firebase/auth";

export const SignInButton = () => {
  const anchor = useAnchor();

  const handleSignInClick = () =>
    signInWithPopup(anchor.native, new GoogleAuthProvider()).catch(reportError);

  return <button onClick={handleSignInClick}>Sign in with Google</button>;
};
```

`useAnchor()` returns the Anchor the provider held when the component was created, for `anchor.native` and `anchor.sync()`; `useSession()` follows a provider given another Anchor. After a native call on an adapter that observes nothing (Auth0, HTTP, Auth.js in the same tab), await `anchor.sync()`.

### Server rendering and hydration

On the server and until a component is mounted, `useSession()` reads `initializing`; Solid claims the server markup as it is while hydrating, and the client then renders the real state. Request-scoped state on the server comes from `@priemskiyyy/anchor-server` (server-sessions skill).

### Test a component over the mock adapter

```tsx
/** @jsxImportSource solid-js */
// src/Greeting.test.tsx
import { Anchor } from "@priemskiyyy/anchor";
import { createMockAdapter } from "@priemskiyyy/anchor/mock";
import { AnchorProvider } from "@priemskiyyy/anchor-solid";
import type {
  RegisteredTokenProfile,
  RegisteredUser,
} from "@priemskiyyy/anchor-solid";
import { render, screen } from "@solidjs/testing-library";
import { expect, test } from "vitest";
import { auth } from "src/anchor";
import { useDisplayName } from "src/useDisplayName";

const Greeting = () => {
  const name = useDisplayName();

  return <p>{name()}</p>;
};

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
  const view = render(() => (
    <AnchorProvider anchor={anchor}>
      <Greeting />
    </AnchorProvider>
  ));

  await anchor.start();

  expect(screen.getByRole("paragraph").textContent).toBe("Ada");

  view.unmount();
  anchor.dispose();
});
```

The provider takes the registered Anchor type, and the mock adapter's own `native` is `{ name }`, so the test gives it the application's SDK object as `native`. test-sessions covers `push`, `change` and held calls.

## Common Mistakes

### CRITICAL: Reading the accessor once in the component body

Wrong:

```tsx
/** @jsxImportSource solid-js */
import { useSession } from "@priemskiyyy/anchor-solid";

export const Account = () => {
  const state = useSession()();

  if (state.status !== "signed-in") {
    return <p>Guest</p>;
  }

  return <p>{state.session.user.displayName}</p>;
};
```

Correct:

```tsx
/** @jsxImportSource solid-js */
import { useSession } from "@priemskiyyy/anchor-solid";
import { Show } from "solid-js";

export const Account = () => {
  const session = useSession((state) =>
    state.status === "signed-in" ? state.session : null,
  );

  return (
    <Show when={session()} fallback={<p>Guest</p>}>
      {(current) => <p>{current().user.displayName}</p>}
    </Show>
  );
};
```

The component body runs once, and the accessor reads `initializing` until the component mounts, so a value read there, and an early return based on it, never change. Call the accessor inside JSX, memos or query options. Source: src/primitives/internal/useObservableValue.ts.

### HIGH: Destructuring props that carry the session

`const Projects = ({ session }: ProjectsProps) => ...` reads the prop once, so the component keeps the first session after a replacement and mints for a session that is gone (`SESSION_CHANGED`). Read `props.session`. Source: docs/solid.md#use-the-session.

### HIGH: Starting or disposing the Anchor in a component

`onMount(() => anchor.start())` with `onCleanup(() => anchor.dispose())` disposes the Anchor when that component is removed, and a disposed Anchor never publishes again. Create and start it in a module; dispose it only on hot module replacement or shutdown. Source: src/context/AnchorProvider.ts.

### HIGH: Leaving out the `Register` augmentation

Without it the session's user is `unknown`, any string passes as a profile, and the provider refuses an Anchor that declares token profiles. Augment `@priemskiyyy/anchor-solid` once, next to the Anchor. Source: src/types/Register.ts.

### MEDIUM: Using the primitives outside a provider or the component's owner

They read context through Solid's owner, so call them while a component is created, under an `AnchorProvider`, or in a computation created there, as the Solid devtools reads `useAnchor()` in an effect. Where no provider is found, such as in an event handler, a timer or a tree without the provider, they throw an `AnchorError` with `INVALID_CONFIGURATION`. Values captured from `useAnchor()` do not follow a provider given another Anchor. Source: src/primitives/internal/useProvidedAnchorAccessor.ts.

## Completion

- One Anchor, created and started in a module, published once with `AnchorProvider`; no component starts or disposes it.
- `Register` is augmented on `@priemskiyyy/anchor-solid`.
- Accessors are called only inside JSX, memos and query options; no component branches on a value read in its body.
- JSX branches on all five states; only `signed-out` leads to sign-in.
- Components read the session as `props.session` and mint from it inside query functions keyed by `props.session.key`, or in handlers.
