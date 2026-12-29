---
description: "Read the session again when the page is shown again, when the browser comes back online, or when another tab's session changes, with hints that carry no token and prove nothing, and write a hint of your own."
---

# Browser lifecycle

A provider SDK tells its adapter about the changes it knows of. Some changes it cannot see: a session ended while the laptop slept, a sign-out in another tab of an SDK that keeps tabs apart, a network that came back. Hints read the session again at those moments. `@priemskiyyy/anchor-browser` ships two, and [Pulse](https://github.com/priemskiyyy/pulse) tells when the page is shown again.

```sh
pnpm add @priemskiyyy/anchor @priemskiyyy/anchor-browser @priemskiyyy/pulse
```

```ts
import { Anchor } from "@priemskiyyy/anchor";
import { crossTab, online } from "@priemskiyyy/anchor-browser";
import { Pulse } from "@priemskiyyy/pulse";
import { browser } from "@priemskiyyy/pulse/browser";

const pulse = new Pulse({ adapter: browser() });

pulse.start();

export const browserAnchor = new Anchor({
  adapter,
  hints: [
    ({ sync }) => pulse.on("foreground", () => sync()),
    online(),
    crossTab({ name: "dashboard" }),
  ],
});
```

`start()` installs the hints before the adapter opens, and `dispose()` removes them. Constructing the Anchor installs nothing. The Pulse is yours: start it once, at the entry of the application, or it never says anything.

## The hints

| Hint                          | Reads again when                                        | Installs                                   |
| ----------------------------- | ------------------------------------------------------- | ------------------------------------------ |
| `pulse.on("foreground", ...)` | the page was hidden and is shown again                  | a listener on the Pulse                    |
| `online()`                    | the browser comes back online                           | an `online` listener on `window`           |
| `crossTab({ name })`          | another tab of the same `name` says its session changed | a `BroadcastChannel` named `anchor:<name>` |

A hint is only a reason to read. It never proves that a session is valid, never refreshes a token, and never tells one tab who is signed in in another: the read that follows asks the provider. Every read goes through Anchor's own read path, so a burst of hints costs one read and one queued read at most, and a read that fails is recorded in `anchor.diagnostics` instead of reaching the hint.

Hiding the page, going offline and a tab's own messages read nothing. Outside a browser, the Pulse says nothing, `online()` installs nothing, and `crossTab()` installs nothing where there is no `BroadcastChannel`, so the same Anchor runs on a server and in tests.

The hint over a Pulse takes the place of `visibility()`, which `@priemskiyyy/anchor-browser` had up to 0.2.0. A page that the browser restores from its back-forward cache reads again too.

## Across tabs

`crossTab({ name })` reads again when another tab posts a message, and posts one itself when this tab

- finds a session at its start, because somebody may just have come back from a login page,
- sees its session change status or key, such as a sign-out or a switch of account,
- signs out late: the sign-out lands after Anchor stopped waiting for it, and may have signed out somebody who came back in another tab.

A tab that finds nobody at its start posts nothing, and neither does a user update that keeps the key. So each page that opens signed in makes every other open tab read once. A read that changes nothing posts nothing, so the tabs come to rest by themselves.

The message is the string `invalidate` and nothing else: no token, no key, no user and no state. A tab therefore never takes another tab's word for who is signed in; it asks its own provider. Give each application on an origin its own `name`, so two of them never wake each other.

A tab tells only what it notices, so two things are not told, and the other tab goes on showing what it knew until it reads again:

- **The same person again.** When somebody signs in again in a tab that still shows them, nothing changes there, although another account was signed in elsewhere a moment before.
- **What a tab could not read.** When its read fails, it does not know that something changed, and tells nobody.

The hint over a Pulse beside it repairs both as soon as somebody looks at the other tab.

Use it for providers that keep tabs apart, such as auth0-spa-js with its memory cache or a cookie session behind the `http` adapter. Firebase, Supabase and Better Auth already tell their own tabs. MSAL with a `localStorage` cache broadcasts an active account change to the other tabs, and next-auth broadcasts its session changes, which the Auth.js adapter hears.

## Write a hint of your own

A hint is a function that `start()` calls with a target and that answers its own removal:

```ts
import type { SyncHint } from "@priemskiyyy/anchor";

export const focus =
  (): SyncHint =>
  ({ sync }) => {
    window.addEventListener("focus", sync);

    return () => window.removeEventListener("focus", sync);
  };
```

The target is `{ sync, session, onLateEnd }`. `sync()` asks for a read through the same path as an adapter's invalidation and never throws: a hint cannot act on a failed read, and diagnostics record it. `session` is an observable of the session's `status` and `key` only, never the user, a token or an operation, notified after every committed change. `onLateEnd(listener)` calls the listener when a sign-out lands after Anchor stopped waiting for it, which may change nothing in `session`, and answers its removal. It is optional, because an older core does not have it, so call it as `onLateEnd?.(listener)`. A hint that throws while it installs fails the start with `START_FAILED`, removing the hints installed before it; a removal that throws is contained: the other removals still run, and its error is rethrown in a microtask, where your error reporting sees it.

There is no background refresh scheduler. The provider SDK refreshes its own tokens, and on React Native the [foreground hint](react-native.md#read-again-in-the-foreground) reads when the app returns.
