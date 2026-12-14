---
name: session-devtools
description: "Use when inspecting an Anchor session during development with
  @priemskiyyy/anchor-devtools: adding the floating inspector in React, Vue,
  Solid, Svelte or any element, embedding the panel in a layout, adding the
  TanStack Devtools plugin, reading anchor.diagnostics, and keeping the
  inspector out of production. For debugging lost sessions, stuck
  initializing states, token requests in flight and session replacements
  without hand-written logging. Not for driving session changes in tests
  (test-sessions)."
metadata:
  purpose: "Teach how to observe an Anchor's lifecycle, session key and generation, work in flight and event timeline through anchor.diagnostics and the devtools inspector, which only observe, instead of logging tokens or wrapping the runtime."
  type: core
  library: "@priemskiyyy/anchor-devtools"
  library_version: "0.1.1"
sources:
  - src/index.ts
  - src/react.tsx
  - src/AnchorDevtools.ts
  - src/anchorDevtoolsPlugin.ts
  - priemskiyyy/anchor:docs/devtools.md
requires:
  - "@priemskiyyy/anchor#anchor-runtime"
---

# Anchor devtools

Read anchor-runtime first. `anchor.diagnostics` is a passive view of an Anchor: a frozen snapshot of its lifecycle, session and calls in flight, and a timeline of events. The devtools are an in-page inspector built on it and rendered in a shadow root, and observing either never starts the Anchor, reads the identity provider, mints a token or ends a session.

## Rules

- Render the inspector only behind `import.meta.env.DEV` or the bundler's equivalent. See [Setup](#setup).
- Render the React wrapper inside `AnchorProvider`, and give the TanStack plugin the Anchor itself. See [Add it to TanStack Devtools](#add-it-to-tanstack-devtools).
- Unmount every inspector or panel you mount by hand when its host goes away. See [Mount without a framework](#mount-without-a-framework).
- Debug token problems from the timeline, never by printing a token. See [Read the diagnostics directly](#read-the-diagnostics-directly).
- Change what the inspector shows with `anchor.sync()` or the SDK: the inspector only observes. See [Read the diagnostics directly](#read-the-diagnostics-directly).

## Setup

Install the inspector as a development dependency:

```sh
pnpm add -D @priemskiyyy/anchor-devtools
```

```tsx
// src/Root.tsx
/// <reference types="vite/client" />
import { AnchorDevtools } from "@priemskiyyy/anchor-devtools/react";
import { AnchorProvider, useSession } from "@priemskiyyy/anchor-react";
import { anchor } from "src/anchor";

const Status = () => {
  const status = useSession((state) => state.status);

  return <p>{status}</p>;
};

export const Root = () => (
  <AnchorProvider anchor={anchor}>
    <Status />
    {import.meta.env.DEV ? <AnchorDevtools initialIsOpen /> : null}
  </AnchorProvider>
);
```

- The React wrapper reads the Anchor from its provider with `useAnchor()`, so it renders inside `AnchorProvider`. It removes the inspector when it unmounts.
- A condition the bundler can remove keeps the inspector out of production. Nothing in Anchor depends on it.

| Option          | Default  | Meaning                                                                         |
| --------------- | -------- | ------------------------------------------------------------------------------- |
| `anchor`        | required | The Anchor to inspect. The framework wrappers read it from the provider instead |
| `initialIsOpen` | `false`  | Opens the panel on the first visit. Later visits restore the last open state    |
| `maxEvents`     | `200`    | Timeline rows kept in memory, clamped to 1 to 1000, newest kept                 |

## Core Patterns

### Pick the entry for the framework

Use this when adding the inspector to a Vue, Solid or Svelte app, or to a React app in another place than Setup shows.

| Binding | Import                                | Use                                                                                                         |
| ------- | ------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| React   | `@priemskiyyy/anchor-devtools/react`  | `<AnchorDevtools />`, `<AnchorDevtoolsPanel />`, `anchorDevtoolsPlugin({ anchor })`                         |
| Vue     | `@priemskiyyy/anchor-devtools/vue`    | `<AnchorDevtools v-if="isDevelopment" />`                                                                   |
| Solid   | `@priemskiyyy/anchor-devtools/solid`  | `<AnchorDevtools />`                                                                                        |
| Svelte  | `@priemskiyyy/anchor-devtools/svelte` | `const devtools = createDevtoolsAttachment();` then `<div {@attach devtools}></div>` (Svelte 5.29 or newer) |

- The React and Solid wrappers follow a provider given another Anchor.
- The Vue and Svelte wrappers inspect the Anchor the provider held when they were set up. Remount them to inspect a replacement, in Svelte with `{#key anchor}`.
- On the server the wrappers render only an empty host element, and a Svelte attachment never runs.

### Mount without a framework

Use this when the app has no binding, or the inspector must live in an element you control.

```ts
import { AnchorDevtools } from "@priemskiyyy/anchor-devtools";
import { anchor } from "src/anchor";

const devtools = new AnchorDevtools({ anchor, maxEvents: 500 });

devtools.mount(document.body.appendChild(document.createElement("div")));

export const removeDevtools = () => devtools.unmount();
```

- The element must be able to host an open shadow root, such as a `div`.
- `mount` on a mounted inspector throws an `AnchorError` with `INVALID_CONFIGURATION`.
- `unmount()` twice does nothing, and recorded rows survive an unmount.
- The class also has `setAnchor(anchor)` and `setMaxEvents(count)`.

### Add it to TanStack Devtools

Use this when the app already renders TanStack Devtools.

```tsx
import { anchorDevtoolsPlugin } from "@priemskiyyy/anchor-devtools/react";
import { TanStackDevtools } from "@tanstack/react-devtools";
import { anchor } from "src/anchor";

export const Devtools = () => (
  <TanStackDevtools plugins={[anchorDevtoolsPlugin({ anchor })]} />
);
```

- The plugin takes the Anchor itself, because the TanStack shell usually sits outside `AnchorProvider`.
- Its id is `anchor` and its tab reads **Anchor**. Spread it and add `defaultOpen: true` to open that tab first. It follows the shell's light or dark theme.
- A plugin created again for the same Anchor, on a rerender or through `setConfig`, reuses its inspector and rows. So a changed `maxEvents` on a later call is ignored.
- Outside React, pass `anchorDevtoolsPlugin({ anchor })` from the app entry to `TanStackDevtoolsCore` from `@tanstack/devtools`.

### Embed the panel in your own layout

Use this when the inspector belongs in a page of your own, without the floating launcher.

```ts
import { AnchorDevtoolsPanel } from "@priemskiyyy/anchor-devtools";
import { anchor } from "src/anchor";

const panel = new AnchorDevtoolsPanel({ anchor });
const container = document.createElement("section");

document.body.append(container);
panel.mount(container, { theme: "dark" });
panel.mount(container, { theme: "light" });
```

- `AnchorDevtoolsPanel` fills its container without the launcher.
- Mounting again on the same container restyles it in place and keeps its state. Another container moves it there.
- Without a `theme` it follows the system.
- In React, `<AnchorDevtoolsPanel maxEvents={500} theme="dark" />` from `/react` does the same inside the provider.

### Read the diagnostics directly

Use this when code needs the lifecycle, the calls in flight or the timeline, such as a test helper or an overlay of your own.

```ts
import { anchor } from "src/anchor";

const stopSnapshot = anchor.diagnostics.subscribe(() => {
  const { state, session, operations } = anchor.diagnostics.get();

  const tokens = operations.filter(({ kind }) => kind === "token");

  console.debug(state, session.status, session.generation, tokens.length);
});

const stopEvents = anchor.diagnostics.events.subscribe((event) => {
  console.debug(event.type, event.session?.key ?? "no session", event.context);
});

export const stopDiagnostics = () => {
  stopSnapshot();
  stopEvents();
};
```

| Snapshot field | Holds                                                                                                 |
| -------------- | ----------------------------------------------------------------------------------------------------- |
| `state`        | The lifecycle: `idle`, `starting`, `started` or `disposed`                                            |
| `adapter`      | The adapter's name, such as `firebase`                                                                |
| `session`      | `status`, `key`, `principal`, and a `generation` that goes up with every replacement within one start |
| `operations`   | The calls in flight, each with a `kind` of `read`, `token` or `end`                                   |

- Each event is `{ type, session, timestamp, context }`. Event types include `session accepted`, `token discarded` and `callback ignored`.
- Events are assembled only while an events listener is subscribed.
- Diagnostics carry the principal but never a token, a cookie, the user's data or an identity provider's error, which appears as a code only.

## Common Mistakes

### HIGH: Shipping the inspector in production

Wrong:

```tsx
import { AnchorDevtools } from "@priemskiyyy/anchor-devtools/react";
import { AnchorProvider } from "@priemskiyyy/anchor-react";
import { anchor } from "src/anchor";

export const Root = () => (
  <AnchorProvider anchor={anchor}>
    <AnchorDevtools />
  </AnchorProvider>
);
```

Correct:

```tsx
/// <reference types="vite/client" />
import { AnchorDevtools } from "@priemskiyyy/anchor-devtools/react";
import { AnchorProvider } from "@priemskiyyy/anchor-react";
import { anchor } from "src/anchor";

export const Root = () => (
  <AnchorProvider anchor={anchor}>
    {import.meta.env.DEV ? <AnchorDevtools /> : null}
  </AnchorProvider>
);
```

The Wrong root ships the inspector and its UI runtime to every user, and it shows session keys and, with **Show values**, principals. Guard it with `import.meta.env.DEV` or your bundler's equivalent. Source: docs/devtools.md#the-devtools.

### HIGH: Rendering the React wrapper outside `AnchorProvider`

Wrong:

```tsx
/// <reference types="vite/client" />
import { AnchorDevtools } from "@priemskiyyy/anchor-devtools/react";
import { AnchorProvider } from "@priemskiyyy/anchor-react";
import type { ReactNode } from "react";
import { anchor } from "src/anchor";

type ShellProps = { children: ReactNode };

export const Shell = ({ children }: ShellProps) => (
  <>
    <AnchorProvider anchor={anchor}>{children}</AnchorProvider>
    {import.meta.env.DEV ? <AnchorDevtools /> : null}
  </>
);
```

Correct:

```tsx
/// <reference types="vite/client" />
import { AnchorDevtools } from "@priemskiyyy/anchor-devtools/react";
import { AnchorProvider } from "@priemskiyyy/anchor-react";
import type { ReactNode } from "react";
import { anchor } from "src/anchor";

type ShellProps = { children: ReactNode };

export const Shell = ({ children }: ShellProps) => (
  <AnchorProvider anchor={anchor}>
    {children}
    {import.meta.env.DEV ? <AnchorDevtools /> : null}
  </AnchorProvider>
);
```

`<AnchorDevtools />` reads the Anchor with `useAnchor()`. Outside the provider it throws an `AnchorError` with `INVALID_CONFIGURATION`. Where the shell lives outside the provider, use `anchorDevtoolsPlugin({ anchor })` instead. Source: src/react.tsx.

### MEDIUM: Mounting one inspector twice

Calling `devtools.mount(element)` again without `unmount()`, for example from an effect that runs twice, throws `INVALID_CONFIGURATION`. Unmount in the cleanup, as the framework wrappers do. Source: src/AnchorDevtools.ts.

### MEDIUM: Logging tokens to debug token problems

`console.log(await session.getToken("api"))` writes a credential to the console and to any log collector. The timeline already shows each token request with its profile, session key and error code, in these rows:

- `token requested` and `token joined`
- `token received` and `token failed`
- `token discarded`

Source: docs/security.md#tokens-and-credentials.

### MEDIUM: Expecting the inspector to change the session

The inspector accepts any object with a `diagnostics` member. It cannot start or dispose the Anchor, and it cannot call `sync`, `getToken` or `end`. Pause and Clear touch only the timeline. Use `anchor.sync()` or the SDK through `anchor.native` to change what it shows. Source: docs/devtools.md#the-devtools.

## Completion

- Run a production build and open the app: the inspector's launcher does not appear. If it does, guard the render with `import.meta.env.DEV` or your bundler's equivalent.
- Open the app in development: the inspector renders without an `AnchorError` for `INVALID_CONFIGURATION`. If it throws, move the React wrapper inside `AnchorProvider`, or give `anchorDevtoolsPlugin` the Anchor.
- Run `grep -rn "\.mount(" src`: every inspector or panel mounted by hand has an `unmount()` where its host goes away. If one does not, unmount it in that cleanup.
- Run `grep -rn "getToken(" src` and read each debugging hit: none prints a token. If one does, delete it and read the token rows of the timeline instead.
