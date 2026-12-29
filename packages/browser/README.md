# @priemskiyyy/anchor-browser

Browser lifecycle hints for Anchor: read the session again when the browser comes back online, or when another tab's session changes. A hint is only a reason to read. It never proves that a session is valid, never refreshes a token, and never tells one tab who is signed in in another: the read that follows asks the provider.

Version 0.3.0 is a preview. APIs may change before 1.0. See the [verification limits](https://github.com/priemskiyyy/anchor/blob/main/docs/verification.md) before adopting an adapter.

## Installation

```sh
pnpm add @priemskiyyy/anchor @priemskiyyy/anchor-browser
```

## Use it

```ts
import { Anchor } from "@priemskiyyy/anchor";
import { crossTab, online } from "@priemskiyyy/anchor-browser";

export const anchor = new Anchor({
  adapter,
  hints: [online(), crossTab({ name: "dashboard" })],
});
```

`start()` installs the hints and `dispose()` removes them. Constructing the Anchor installs nothing.

## The hints

| Hint                 | Reads again when                                        | Installs                                   |
| -------------------- | ------------------------------------------------------- | ------------------------------------------ |
| `online()`           | the browser comes back online                           | an `online` listener on `window`           |
| `crossTab({ name })` | another tab of the same `name` says its session changed | a `BroadcastChannel` named `anchor:<name>` |

Every read goes through Anchor's own read path, so a burst of hints costs one read and one queued read at most, and a read that fails is recorded in `anchor.diagnostics` instead of reaching the hint.

## When the page is shown again

[Pulse](https://github.com/priemskiyyy/pulse) tells when a page comes back, and a hint over it is one line:

```ts
import { Anchor } from "@priemskiyyy/anchor";
import { Pulse } from "@priemskiyyy/pulse";
import { browser } from "@priemskiyyy/pulse/browser";

const pulse = new Pulse({ adapter: browser() });

pulse.start();

export const anchor = new Anchor({
  adapter,
  hints: [({ sync }) => pulse.on("foreground", () => sync())],
});
```

It takes the place of `visibility()`, which this package had up to 0.2.0.

## Across tabs

`crossTab({ name })` reads again when another tab posts a message, and posts one itself when this tab

- finds a session at its start, because somebody may just have come back from a login page,
- sees its session change status or key, such as a sign-out or a switch of account,
- signs out late: the sign-out lands after Anchor stopped waiting for it, and may have signed out somebody who came back in another tab.

A tab that finds nobody at its start posts nothing, and neither does a user update that keeps the key. So each page that opens signed in makes every other open tab read once. A read that changes nothing posts nothing, so the tabs come to rest by themselves.

The message is the string `invalidate` and nothing else: no token, no key, no user and no state. A tab therefore never takes another tab's word for who is signed in; it asks its own provider. Give each application on an origin its own `name`, so two of them never wake each other.

Use it for providers that keep tabs apart, such as auth0-spa-js with its memory cache or a cookie session behind the `http` adapter. Firebase, Supabase and Better Auth already tell their own tabs.

## Behavior

- Outside a browser, `online()` installs nothing, and `crossTab()` installs nothing where there is no `BroadcastChannel`, so the same Anchor runs on a server and in tests.
- Going offline and this tab's own messages read nothing.
- Removing `crossTab()` unsubscribes from the session and closes its channel.

## Tests

The hints run in jsdom against a real Anchor over the core's mock adapter. `crossTab()` runs against an in-process fake modelled on the HTML `BroadcastChannel` and once against Node's real one.

## License

MIT
