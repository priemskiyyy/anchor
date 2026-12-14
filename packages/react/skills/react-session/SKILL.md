---
name: react-session
description: "Use when React or React Native components read an Anchor session
  with @priemskiyyy/anchor-react: publishing the Anchor with AnchorProvider and
  the Register augmentation, rendering the state with useSession, showing a
  screen or route guard for each session state, loading data and signing out
  from the session, signing in through the SDK with useAnchor, pull to refresh
  on React Native, server rendering, and component tests. Not for creating and
  starting the Anchor (anchor-runtime) or reading a request on the server
  (server-sessions)."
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

Read anchor-runtime and session-tokens first: this skill covers the component side. The Anchor is created, started and disposed outside React, and the provider publishes it. The hooks only observe it: they never start the Anchor, read the identity provider, mint a token or end a session.

## Rules

- Create and start the Anchor in a module, and publish it once with `AnchorProvider`. See [Setup](#setup).
- Augment `Register` on `@priemskiyyy/anchor-react` once, next to the Anchor. See [Setup](#setup).
- Render the state with `useSession`, never with `session.get()` or a copy in component state. See [Branch on the five states](#branch-on-the-five-states).
- Send the user to sign in only on `signed-out`. See [Branch on the five states](#branch-on-the-five-states).
- Select a primitive or a reference the state already holds. See [Select one value](#select-one-value).
- Mint tokens from the session prop in query functions keyed by `session.key`, or in event handlers. See [Hand the session to the component that uses it](#hand-the-session-to-the-component-that-uses-it).
- React to a session change app-wide with one `anchor.session.subscribe` at the app entry, never with an effect. See [Setup](#setup).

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

- The `Register` augmentation types every hook and every `Registered*` type with this Anchor: its user, its token profiles and its SDK. Without it, the provider refuses an Anchor that declares token profiles, so the registration cannot be forgotten silently.
- `start()` is not awaited: the tree renders `initializing` until the first state is known.
- A reaction that concerns the whole application subscribes once here, outside React. Examples are dropping the previous user's cached data on sign-out, a redirect and the analytics identity.
- `subscribe` calls its listener after each later change and never at once, so subscribe before `start()` to see the first state too.
- A reaction that belongs to one component subscribes in one `useEffect(() => anchor.session.subscribe(onSessionChange), [anchor])`, with `onSessionChange` from `useEffectEvent` so it reads fresh props. Rendering the state stays `useSession`.

## Core Patterns

### Branch on the five states

Use this when a screen or a route guard renders something different for each session state.

```tsx
// src/Account.tsx
import { useSession } from "@priemskiyyy/anchor-react";
import { assertNever } from "src/assertNever";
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

  if (state.status === "signed-in") {
    return <Projects session={state.session} />;
  }

  return assertNever(state);
};
```

- `useSession()` subscribes through `useSyncExternalStore` and renders again when the state changes. `assertNever`, the helper from anchor-runtime's Setup, fails the build for a state added later.
- A route guard sends the user to sign in only on `signed-out`. It renders a placeholder for `initializing` and a retry for `unavailable`, because neither says whether anyone is signed in.

### Select one value

Use this when a component needs one field of the state, such as the user's name.

```tsx
import { useSession } from "@priemskiyyy/anchor-react";

export const Greeting = () => {
  const name = useSession((state) =>
    state.status === "signed-in" ? state.session.user.displayName : null,
  );

  return <p>{name ?? "Welcome"}</p>;
};
```

- With a selector, the component renders again only when the selection changes by `Object.is`.
- Select a primitive or a reference the state already holds. `state.session.user` is frozen and kept while unchanged.
- A selector that builds a new object or array renders on every state change.

### Hand the session to the component that uses it

Use this when a signed-in component loads data with a token or signs the user out.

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

- `RegisteredSession` is the session type of the registered Anchor. Mint in query functions and event handlers, never while rendering or in an effect.
- Key the query by `session.key` and ask `session.getToken` inside the query function. The key changes only when the security context does, while the session object is also replaced when the user's data changes.
- A request from a replaced session rejects with `SESSION_CHANGED`, so another user's token never reaches it.
- `end()` rejects with `END_FAILED` when the identity provider refused, so the handler reports the failure instead of leaving it unhandled. The end-session skill covers telling the user.

### Call the SDK and read again with useAnchor

Use this when a component signs in through the SDK or retries a failed read.

```tsx
// src/SignInButton.tsx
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

- `useAnchor()` returns the provider's Anchor, typed by `Register`. Use it for `anchor.native` and `anchor.sync()`.
- Its members are arrow fields, so they can be passed as callbacks.
- After a native call on an adapter that observes nothing, await `anchor.sync()`. Those adapters are Auth0, react-native-auth0, HTTP, and Auth.js in the same tab.

## Common Mistakes

### CRITICAL: Reading the state once instead of subscribing

Wrong:

```tsx
import { useAnchor } from "@priemskiyyy/anchor-react";

export const Avatar = () => {
  const state = useAnchor().session.get();

  return (
    <p>
      {state.status === "signed-in" ? state.session.user.displayName : "Hello"}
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

  return <p>{name ?? "Hello"}</p>;
};
```

`session.get()` during render copies the state without subscribing. The component keeps showing `initializing` or the previous user until something else renders it. Source: src/hooks/useSession.ts.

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

Correct:

```tsx
import { useSession } from "@priemskiyyy/anchor-react";

export const Status = () => {
  const status = useSession((state) => state.status);

  return <p>{status}</p>;
};
```

The copy misses a change between render and the effect, because `subscribe` never replays. It also breaks hydration by reading the client state during the first render. Source: docs/react.md#usesession.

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

Correct, at the app entry as in Setup:

```tsx
import { QueryClient } from "@tanstack/react-query";
import { anchor } from "src/anchor";

const queryClient = new QueryClient();

anchor.session.subscribe(() => {
  if (anchor.session.get().status === "signed-out") {
    queryClient.clear();
  }
});
```

The effect acts only after a render and a commit, runs once per mounted copy, and stops when its component unmounts. So a sign-out on a screen without it keeps the previous user's data. Source: docs/session-state.md#observing-it.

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

Correct:

```ts
/// <reference types="vite/client" />
import { anchor } from "src/anchor";

anchor.start().catch(reportError);

if (import.meta.hot !== undefined) {
  import.meta.hot.dispose(() => {
    anchor.dispose();
  });
}
```

Strict Mode runs the effect's cleanup once in development, and a disposed Anchor rejects every later operation with `DISPOSED` and never publishes again. Start it in a module and dispose it only on hot module replacement or when the application shuts down: the provider deliberately starts and disposes nothing. Source: src/context/AnchorProvider.tsx, docs/react.md#anchorprovider.

### HIGH: Treating `initializing` as signed out in a route guard

Wrong:

```tsx
import { useSession } from "@priemskiyyy/anchor-react";
import type { ReactNode } from "react";
import { SignInButton } from "src/SignInButton";

type RequireSignInProps = { children: ReactNode };

export const RequireSignIn = ({ children }: RequireSignInProps) => {
  const status = useSession((state) => state.status);

  return status === "signed-in" ? children : <SignInButton />;
};
```

Correct:

```tsx
import { useSession } from "@priemskiyyy/anchor-react";
import type { ReactNode } from "react";
import { Account } from "src/Account";

type RequireSignInProps = { children: ReactNode };

export const RequireSignIn = ({ children }: RequireSignInProps) => {
  const isSignedIn = useSession((state) => state.status === "signed-in");

  return isSignedIn ? children : <Account />;
};
```

The Wrong guard sends every visitor to sign in while the SDK restores the session, during hydration, and during an outage. `Account` gives each other state its own screen instead: the placeholder for `initializing`, the outage message for `unavailable`, the step for `action-required` and the signed-out screen for `signed-out`. Source: docs/session-state.md#the-five-states.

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

declare module "@priemskiyyy/anchor-react" {
  interface Register {
    anchor: typeof anchor;
  }
}
```

Without it, the hooks return `unknown` users and accept any string profile, and `<AnchorProvider anchor={anchor}>` is a type error for an Anchor that declares token profiles. Augment `@priemskiyyy/anchor-react`, not the core package, once next to the Anchor. Source: src/types/Register.ts.

### MEDIUM: Minting during render

`const token = use(session.getToken("api"))`, or any `getToken` call in the component body, starts or joins a token request on every render. Every render after it settles starts another. Mint in query functions, loaders or event handlers. Source: docs/react.md#use-the-session.

### MEDIUM: Using the hooks outside the provider

Outside an `AnchorProvider`, `useSession()` and `useAnchor()` throw. The error is an `AnchorError` with `INVALID_CONFIGURATION`. This happens in a portal root, or in a test that renders the component alone. Render the provider above every reader. Source: src/hooks/useAnchor.ts.

## Completion

- Run `grep -rnE "anchor\.(start|dispose)\(" src --include="*.tsx"`: hits appear only at the app entry and in its hot module replacement block, and `AnchorProvider` is rendered once. If it fails, move the call out of the component into the module, as in Setup.
- Run `grep -rn 'declare module "@priemskiyyy/anchor-react"' src` and `tsc --noEmit`: the augmentation appears once and the provider compiles. If it fails, add the augmentation next to the Anchor, on `@priemskiyyy/anchor-react` and not the core package.
- Run `grep -rnE "session\.get\(\)|useState\(anchor" src`: no component reads the state that way. If it fails, render with `useSession` and a selector that returns a primitive or a reference the state already holds.
- Reload a protected screen while signed in, with the network slowed: it shows the placeholder and never the sign-in screen. If it fails, send the user to sign in only on `signed-out`.
- Run `grep -rn "getToken(" src`: every hit sits in a query function keyed by `session.key` or in an event handler. If it fails, move the call there and pass the session as a prop.
- Run `grep -rn "useEffect" src`: no effect watches `useSession` output to clear caches, redirect or set the analytics identity. If it fails, move that reaction into the `anchor.session.subscribe` listener at the app entry.

## References

- Read [React Native](references/react-native.md) when the app runs on React Native, which uses this package as it is.
- Read [Server rendering](references/server-rendering.md) when components render on the server or hydrate.
- Read [Testing](references/testing.md) when a component test needs session states without the provider SDK.
