---
name: session-devtools
description: "Use when inspecting an Anchor session during development:
  anchor.diagnostics (get, subscribe, events.subscribe), the floating
  AnchorDevtools inspector from @priemskiyyy/anchor-devtools in React, Vue,
  Solid or Svelte or mounted into any element, the embedded
  AnchorDevtoolsPanel, anchorDevtoolsPlugin for TanStack Devtools,
  maxEvents, unmounting, and keeping the inspector out of production
  bundles. For debugging lost sessions, stuck initializing states, token
  requests in flight and session replacements without hand-written logging."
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

Read anchor-runtime first. `anchor.diagnostics` is a passive view of an Anchor: a frozen snapshot of its lifecycle, session and calls in flight, and a timeline of events. The devtools are an in-page inspector built on it, rendered in a shadow root. Observing either never starts the Anchor, reads the provider, mints a token or ends a session. Install the inspector as a development dependency: `pnpm add -D @priemskiyyy/anchor-devtools`.

## Setup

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

The React wrapper reads the Anchor from its provider with `useAnchor()`, so it renders inside `AnchorProvider`, and it removes the inspector when it unmounts. A condition the bundler can remove keeps it out of production; nothing in Anchor depends on it.

| Option          | Default  | Meaning                                                                         |
| --------------- | -------- | ------------------------------------------------------------------------------- |
| `anchor`        | required | The Anchor to inspect; the framework wrappers read it from the provider instead |
| `initialIsOpen` | `false`  | Opens the panel on the first visit; later visits restore the last open state    |
| `maxEvents`     | `200`    | Timeline rows kept in memory, clamped to 1 to 1000, newest kept                 |

## Core Patterns

### Pick the entry for the framework

| Binding | Import                                | Use                                                                                                         |
| ------- | ------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| React   | `@priemskiyyy/anchor-devtools/react`  | `<AnchorDevtools />`, `<AnchorDevtoolsPanel />`, `anchorDevtoolsPlugin({ anchor })`                         |
| Vue     | `@priemskiyyy/anchor-devtools/vue`    | `<AnchorDevtools v-if="isDevelopment" />`                                                                   |
| Solid   | `@priemskiyyy/anchor-devtools/solid`  | `<AnchorDevtools />`                                                                                        |
| Svelte  | `@priemskiyyy/anchor-devtools/svelte` | `const devtools = createDevtoolsAttachment();` then `<div {@attach devtools}></div>` (Svelte 5.29 or newer) |

The React and Solid wrappers follow a provider given another Anchor; the Vue and Svelte wrappers inspect the Anchor the provider held when they were set up, so remount them to inspect a replacement (in Svelte with `{#key anchor}`). On the server the wrappers render only an empty host element, and a Svelte attachment never runs.

### Mount without a framework

```ts
import { AnchorDevtools } from "@priemskiyyy/anchor-devtools";
import { anchor } from "src/anchor";

const devtools = new AnchorDevtools({ anchor, maxEvents: 500 });

devtools.mount(document.body.appendChild(document.createElement("div")));

export const removeDevtools = () => devtools.unmount();
```

The element must be able to host an open shadow root, such as a `div`. `mount` on a mounted inspector throws an `AnchorError` with `INVALID_CONFIGURATION`; `unmount()` twice does nothing, and recorded rows survive an unmount. The class also has `setAnchor(anchor)` and `setMaxEvents(count)`.

### Add it to TanStack Devtools

```tsx
import { anchorDevtoolsPlugin } from "@priemskiyyy/anchor-devtools/react";
import { TanStackDevtools } from "@tanstack/react-devtools";
import { anchor } from "src/anchor";

export const Devtools = () => (
  <TanStackDevtools plugins={[anchorDevtoolsPlugin({ anchor })]} />
);
```

The plugin takes the Anchor itself, because the TanStack shell usually sits outside `AnchorProvider`. Its id is `anchor` and its tab reads **Anchor**; spread it and add `defaultOpen: true` to open that tab first. It follows the shell's light or dark theme. A plugin created again for the same Anchor, on a rerender or through `setConfig`, reuses its inspector and rows, so a changed `maxEvents` on a later call is ignored. Outside React, pass `anchorDevtoolsPlugin({ anchor })` from the main entry to `TanStackDevtoolsCore` from `@tanstack/devtools`.

### Embed the panel in your own layout

```ts
import { AnchorDevtoolsPanel } from "@priemskiyyy/anchor-devtools";
import { anchor } from "src/anchor";

const panel = new AnchorDevtoolsPanel({ anchor });
const container = document.createElement("section");

document.body.append(container);
panel.mount(container, { theme: "dark" });
panel.mount(container, { theme: "light" });
```

`AnchorDevtoolsPanel` fills its container without the launcher. Mounting again on the same container restyles it in place and keeps its state; another container moves it there. Without a `theme` it follows the system. In React, `<AnchorDevtoolsPanel maxEvents={500} theme="dark" />` from `/react` does the same inside the provider.

### Read the diagnostics directly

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

The snapshot holds `state` (`idle`, `starting`, `started`, `disposed`), `adapter`, `session` (`status`, `key`, `principal`, and a `generation` that goes up with every replacement within one start) and `operations`, the calls in flight, each with a `kind` of `read`, `token` or `end`. Events are `{ type, session, timestamp, context }` with types such as `session accepted`, `token discarded` or `callback ignored`; they are assembled only while an events listener is subscribed. Diagnostics carry the principal but never a token, a cookie, the user's data or a provider's error, which appears as a code only.

## Common Mistakes

### HIGH: Shipping the inspector in production

Rendering `<AnchorDevtools />` unconditionally ships the inspector and its UI runtime to every user and shows session keys and, with **Show values**, principals. Guard it with `import.meta.env.DEV` or your bundler's equivalent. Source: docs/devtools.md#the-devtools.

### HIGH: Rendering the React wrapper outside `AnchorProvider`

`<AnchorDevtools />` reads the Anchor with `useAnchor()`, so outside the provider it throws an `AnchorError` with `INVALID_CONFIGURATION`. Render it inside the provider, or use `anchorDevtoolsPlugin({ anchor })` where the shell lives outside it. Source: src/react.tsx.

### MEDIUM: Mounting one inspector twice

Calling `devtools.mount(element)` again without `unmount()`, for example from an effect that runs twice, throws `INVALID_CONFIGURATION`. Unmount in the cleanup, as the framework wrappers do. Source: src/AnchorDevtools.ts.

### MEDIUM: Logging tokens to debug token problems

`console.log(await session.getToken("api"))` writes a credential to the console and to any log collector. The timeline already shows `token requested`, `token joined`, `token received`, `token failed` and `token discarded` with the profile, session key and error code. Source: docs/security.md#tokens-and-credentials.

### MEDIUM: Expecting the inspector to change the session

The inspector accepts any object with a `diagnostics` member and cannot call `start`, `sync`, `getToken`, `end` or `dispose`; Pause and Clear touch only the timeline. Use `anchor.sync()` or the SDK through `anchor.native` to change what it shows. Source: docs/devtools.md#the-devtools.

## Completion

- The inspector renders only in development builds.
- The React wrapper sits inside `AnchorProvider`, or the TanStack plugin is given the Anchor explicitly.
- Every manually mounted inspector or panel is unmounted when its host goes away.
- No debugging code prints tokens; token problems are read from the timeline.
