---
name: react-session
description: "Use when reading an Anchor session in React or React Native
  with @priemskiyyy/anchor-react: AnchorProvider, the Register augmentation,
  useSession with or without a selector, useAnchor for sync() and native SDK
  calls, branching a screen or route guard on the five session states,
  passing a RegisteredSession to components that mint tokens or sign out,
  server rendering and hydration, the appState() foreground hint and pull to
  refresh on React Native, and component tests over the mock adapter."
metadata:
  purpose: "Teach React and React Native components to observe the session through useSession, which subscribes tear-free and renders again only for what it selects, while the Anchor is created, started and disposed outside React, instead of copying the state once or mirroring it into component state."
  type: framework
  framework: react
  library: "@priemskiyyy/anchor-react"
  library_version: "0.1.1"
sources:
  - src/index.ts
  - src/hooks/useSession.ts
  - src/hooks/useAnchor.ts
  - src/context/AnchorProvider.tsx
  - priemskiyyy/anchor:docs/react.md
  - priemskiyyy/anchor:docs/react-native.md
requires:
  - "@priemskiyyy/anchor#anchor-runtime"
  - "@priemskiyyy/anchor#session-tokens"
---

# Anchor in React and React Native

Read anchor-runtime and session-tokens first: this skill covers the component side. The Anchor is created, started and disposed outside React; the provider publishes it and the hooks observe it. The hooks never start the Anchor, read the provider, mint a token or end a session. React Native uses this package as it is.

## Setup

```tsx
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

declare module "@priemskiyyy/anchor-react" {
  interface Register {
    anchor: typeof anchor;
  }
}
```

```tsx
// src/main.tsx
import { AnchorProvider } from "@priemskiyyy/anchor-react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRoot } from "react-dom/client";
import { anchor } from "src/anchor";
import { Account } from "src/Account";

const queryClient = new QueryClient();

anchor.session.subscribe(() => {
  if (anchor.session.get().status === "signed-out") {
    queryClient.clear();
  }
});

anchor.start().catch(reportError);

const container = document.getElementById("root");

if (container !== null) {
  createRoot(container).render(
    <QueryClientProvider client={queryClient}>
      <AnchorProvider anchor={anchor}>
        <Account />
      </AnchorProvider>
    </QueryClientProvider>,
  );
}
```

The `Register` augmentation types every hook and every `Registered*` type with this Anchor: its user, its token profiles and its SDK. Without it, the provider refuses an Anchor that declares token profiles, so the registration cannot be forgotten silently. `start()` is not awaited: the tree renders `initializing` until the first state is known.

A reaction that concerns the whole application, such as dropping the previous user's cached data on sign-out, a redirect or the analytics identity, subscribes once here, outside React. `subscribe` calls its listener after each later change and never at once, so subscribe before `start()` to see the first state too.

## Core Patterns

### Branch on the five states

```tsx
// src/Account.tsx
import { useSession } from "@priemskiyyy/anchor-react";
import { Projects } from "src/Projects";

export const Account = () => {
  const state = useSession();

  if (state.status === "initializing") {
    return <p>Restoring your session</p>;
  }

  if (state.status === "unavailable") {
    return <p>The sign-in service cannot be reached ({state.error.code}).</p>;
  }

  if (state.status === "signed-out") {
    return <p>Signed out</p>;
  }

  if (state.status === "action-required") {
    return <p>Finish {state.action.kind} to continue.</p>;
  }

  return <Projects session={state.session} />;
};
```

`useSession()` subscribes through `useSyncExternalStore` and renders again when the state changes. A route guard sends the user to sign in only on `signed-out`; `initializing` and `unavailable` say nothing about whether anyone is signed in.

### Select one value

```tsx
import { useSession } from "@priemskiyyy/anchor-react";

export const Greeting = () => {
  const name = useSession((state) =>
    state.status === "signed-in" ? state.session.user.displayName : null,
  );

  return <p>{name ?? "Welcome"}</p>;
};
```

With a selector, the component renders again only when the selection changes by `Object.is`. Select a primitive or a reference the state already holds (`state.session.user` is frozen and kept while unchanged); a selector that builds a new object or array renders on every state change.

### Hand the session to the component that uses it

```tsx
// src/Projects.tsx
import type { RegisteredSession } from "@priemskiyyy/anchor-react";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

const projectsSchema = z.array(z.object({ id: z.string(), name: z.string() }));

type ProjectsProps = { session: RegisteredSession };

export const Projects = ({ session }: ProjectsProps) => {
  const { data: projects = [] } = useQuery({
    queryKey: ["projects", session.key],
    queryFn: async ({ signal }) => {
      const token = await session.getToken("api", { signal });
      const response = await fetch("https://api.example.com/projects", {
        headers: {
          authorization: `${token.scheme ?? "Bearer"} ${token.value}`,
        },
        signal,
      });

      return projectsSchema.parse(await response.json());
    },
  });

  const handleSignOutPress = () =>
    session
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
        {projects.map((project) => (
          <li key={project.id}>{project.name}</li>
        ))}
      </ul>
      <button onClick={handleSignOutPress}>Sign out</button>
    </section>
  );
};
```

`RegisteredSession` is the session type of the registered Anchor. Mint in query functions and event handlers, never while rendering or in an effect. Key the query by `session.key` and ask `session.getToken` inside the query function: the key changes only when the security context does, while the session object is also replaced when the user's data changes. A request from a replaced session rejects with `SESSION_CHANGED`, so another user's token never reaches it. `end()` rejects with `END_FAILED` when the provider refused, so the handler reports the failure instead of leaving it unhandled (end-session covers telling the user).

### Call the SDK and read again with `useAnchor`

```tsx
import { useAnchor } from "@priemskiyyy/anchor-react";
import { GoogleAuthProvider, signInWithPopup } from "firebase/auth";

export const SignInButton = () => {
  const anchor = useAnchor();

  const handleSignInPress = () =>
    signInWithPopup(anchor.native, new GoogleAuthProvider()).catch(reportError);

  const handleRetryPress = () => anchor.sync().catch(reportError);

  return (
    <>
      <button onClick={handleSignInPress}>Sign in with Google</button>
      <button onClick={handleRetryPress}>Try again</button>
    </>
  );
};
```

`useAnchor()` returns the provider's Anchor, typed by `Register`, for `anchor.native` and `anchor.sync()`. Its members are arrow fields, so they can be passed as callbacks. After a native call on an adapter that observes nothing (Auth0, react-native-auth0, HTTP, Auth.js in the same tab), await `anchor.sync()`.

### Server rendering and hydration

On the server and until the client has hydrated, every hook reads `initializing`, so the server markup and the first client render agree; the client then renders the real state. The bundle starts with `"use client"`, so the provider and hooks import from a React Server Components tree. Request-scoped state on the server comes from `@priemskiyyy/anchor-server` (server-sessions skill), never from a client Anchor.

### React Native

```tsx
// src/native/anchor.ts
import { Anchor } from "@priemskiyyy/anchor";
import { firebase, idToken } from "@priemskiyyy/anchor-firebase-react-native";
import { appState } from "@priemskiyyy/anchor-react-native";
import { getAuth } from "@react-native-firebase/auth";
import { AppState } from "react-native";

export const anchor = new Anchor({
  adapter: firebase({ sdk: getAuth(), tokens: { api: idToken() } }),
  hints: [appState({ sdk: AppState })],
});
```

```tsx
import { useAnchor } from "@priemskiyyy/anchor-react";
import type { ReactNode } from "react";
import { useTransition } from "react";
import { RefreshControl, ScrollView } from "react-native";

type RefreshableScreenProps = { children: ReactNode };

export const RefreshableScreen = ({ children }: RefreshableScreenProps) => {
  const anchor = useAnchor();
  const [isRefreshing, startRefresh] = useTransition();

  const handleRefresh = () => {
    startRefresh(() =>
      anchor.sync().catch((error: unknown) => {
        console.warn("The session could not be read", error);
      }),
    );
  };

  return (
    <ScrollView
      refreshControl={
        <RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} />
      }
    >
      {children}
    </ScrollView>
  );
};
```

`appState({ sdk: AppState })` from `@priemskiyyy/anchor-react-native` reads again when the app returns to the foreground; pass React Native's `AppState`, the hint imports nothing itself. A pull to refresh is `anchor.sync()` inside a transition, whose pending flag lasts as long as the sync's promise, and a failed sync leaves the state as it was. React Native Firebase and react-native-auth0 have their own adapter packages (`anchor-firebase-react-native`, `anchor-auth0-react-native`); supabase-js, Better Auth with its Expo plugin, Clerk Expo through `getClerkInstance()`, Amplify and the HTTP adapter use their web package.

### Test a component over the mock adapter

```tsx
// src/Account.test.tsx
import { Anchor } from "@priemskiyyy/anchor";
import { createMockAdapter } from "@priemskiyyy/anchor/mock";
import { AnchorProvider } from "@priemskiyyy/anchor-react";
import type {
  RegisteredTokenProfile,
  RegisteredUser,
} from "@priemskiyyy/anchor-react";
import { act, render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { Account } from "src/Account";
import { auth } from "src/anchor";

test("a signed-out provider renders the signed-out screen", async () => {
  const mock = createMockAdapter<RegisteredUser, RegisteredTokenProfile>({
    tokens: { api: {} },
  });
  const anchor = new Anchor({ adapter: { ...mock.adapter, native: auth } });

  render(
    <AnchorProvider anchor={anchor}>
      <Account />
    </AnchorProvider>,
  );

  expect(screen.getByRole("paragraph").textContent).toBe(
    "Restoring your session",
  );

  await act(() => anchor.start());

  expect(screen.getByRole("paragraph").textContent).toBe("Signed out");

  anchor.dispose();
});
```

The provider takes the registered Anchor type, and the mock adapter's own `native` is `{ name }`, so the test gives the mock adapter the application's SDK object as `native`. Everything else is the mock's: test-sessions covers `push`, `change` and held calls.

## Common Mistakes

### CRITICAL: Reading the state once instead of subscribing

Wrong:

```tsx
import { useAnchor } from "@priemskiyyy/anchor-react";

export const Avatar = () => {
  const state = useAnchor().session.get();

  return (
    <p>
      {state.status === "signed-in" ? state.session.user.displayName : "Guest"}
    </p>
  );
};
```

Correct:

```tsx
import { useSession } from "@priemskiyyy/anchor-react";

export const Avatar = () => {
  const name = useSession((state) =>
    state.status === "signed-in" ? state.session.user.displayName : null,
  );

  return <p>{name ?? "Guest"}</p>;
};
```

`session.get()` during render copies the state without subscribing, so the component keeps showing `initializing` or the previous user until something else renders it. Source: src/hooks/useSession.ts.

### HIGH: Mirroring the session into component state

Wrong:

```tsx
import { useAnchor } from "@priemskiyyy/anchor-react";
import { useEffect, useState } from "react";

export const Status = () => {
  const anchor = useAnchor();
  const [status, setStatus] = useState(anchor.session.get().status);

  useEffect(
    () =>
      anchor.session.subscribe(() => setStatus(anchor.session.get().status)),
    [anchor],
  );

  return <p>{status}</p>;
};
```

Correct: `const status = useSession((state) => state.status);`. The copy misses a change between render and the effect (subscribe never replays) and breaks hydration by reading the client state during the first render. Source: docs/react.md#usesession.

### HIGH: Reacting to a session change in an effect

Wrong:

```tsx
import { useSession } from "@priemskiyyy/anchor-react";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

export const ClearCacheOnSignOut = () => {
  const status = useSession((state) => state.status);
  const queryClient = useQueryClient();

  useEffect(() => {
    if (status === "signed-out") {
      queryClient.clear();
    }
  }, [status, queryClient]);

  return null;
};
```

Correct: the `anchor.session.subscribe` listener in `src/main.tsx`, as in Setup. The effect acts only after a render and a commit, runs once per mounted copy, and stops when its component unmounts, so a sign-out on a screen without it keeps the previous user's data. A reaction that belongs to one component subscribes in one `useEffect(() => anchor.session.subscribe(onSessionChange), [anchor])`, with `onSessionChange` from `useEffectEvent` so it reads fresh props. Rendering the state stays `useSession`. Source: docs/session-state.md#observing-it.

### HIGH: Starting or disposing the Anchor in a component

Wrong:

```tsx
import { useAnchor } from "@priemskiyyy/anchor-react";
import { useEffect } from "react";

export const Bootstrap = () => {
  const anchor = useAnchor();

  useEffect(() => {
    anchor.start().catch(reportError);

    return () => anchor.dispose();
  }, [anchor]);

  return null;
};
```

Correct: create and start the Anchor in a module, as in Setup, and dispose it only on hot module replacement or when the application shuts down. Strict Mode runs the effect's cleanup once in development, and a disposed Anchor rejects every later operation with `DISPOSED` and never publishes again. The provider deliberately starts and disposes nothing. Source: src/context/AnchorProvider.tsx, docs/react.md#anchorprovider.

### HIGH: Treating `initializing` as signed out in a route guard

`if (state.status !== "signed-in") return <Navigate to="/login" />` sends every visitor to the login page while the SDK restores the session, during hydration, and during an outage. Redirect only on `signed-out`; render a placeholder for `initializing` and a retry for `unavailable`. Source: docs/session-state.md#the-five-states.

### HIGH: Leaving out the `Register` augmentation

Without it the hooks return `unknown` users and any string profile, and `<AnchorProvider anchor={anchor}>` is a type error for an Anchor that declares token profiles. Augment `@priemskiyyy/anchor-react`, not the core package, once next to the Anchor. Source: src/types/Register.ts.

### MEDIUM: Minting during render

`const token = use(session.getToken("api"))` or a `getToken` call in the component body starts or joins a token request on every render, and every render after it settles starts another. Mint in query functions, loaders or event handlers. Source: docs/react.md#use-the-session.

### MEDIUM: Using the hooks outside the provider

`useSession()` and `useAnchor()` outside an `AnchorProvider`, for example in a portal root or a test that renders the component alone, throw an `AnchorError` with `INVALID_CONFIGURATION`. Render the provider above every reader. Source: src/hooks/useAnchor.ts.

## Completion

- One Anchor, created and started in a module, published once with `AnchorProvider`; no component starts or disposes it.
- `Register` is augmented on `@priemskiyyy/anchor-react`.
- Every component reads the state through `useSession`, with selectors that return primitives or existing references.
- Screens branch on all five states; only `signed-out` leads to sign-in.
- Tokens are minted from the session prop in query functions keyed by `session.key`, or in handlers.
- App-wide reactions to a session change subscribe once at the entry, never in an effect that watches `useSession`.
