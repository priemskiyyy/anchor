# Session Lab on Expo

Harbor from the [React example](../react/README.md), rebuilt on React Native with [`@priemskiyyy/anchor-react`](../../packages/react), the same provider and hooks the web uses: there is no separate React Native binding. It is the same app over the same provider catalog from `example-shared`, each provider the real adapter over its simulated SDK, with the session card and the misbehave list below it. A hint over a [Pulse](https://github.com/priemskiyyy/pulse) reads the provider again when the app returns to the foreground.

```sh
pnpm install
pnpm build
pnpm --filter example-expo dev
```

The packages are linked from the workspace, so build them first.

## How it fits together

| File                            | Role                                                                                                                 |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `index.tsx`                     | Starts the Pulse, creates the lab once, outside React, with the foreground hint, and registers the root.             |
| `src/pulse.ts`                  | The Pulse, which reads `AppState` on a device and the page's events on the web.                                      |
| `src/Application.tsx`           | Publishes the current Anchor with `AnchorProvider`; the hooks follow it when the provider changes or Harbor reloads. |
| `src/components/Harbor/`        | Harbor's screens, one per state of `useSession()`, in React Native's own primitives.                                 |
| `src/components/Lab/`           | The provider picker, the session card and the misbehave list.                                                        |
| `src/utils/constants/colors.ts` | Each tone's color, since React Native has no Tailwind classes.                                                       |

This example has no tours, timeline or devtools: the devtools render in a web page's shadow root, and the React example carries all three.

## Tests

None: Expo is typechecked (`pnpm --filter example-expo lint:typescript`) and bundled for the web (`pnpm --filter example-expo build`, which runs `expo export --platform web`). `pnpm check` does not run it on a device. On 2026-12-28 and 2026-12-29 it ran by hand on an iPhone 12 Pro (iOS 18.3) and a Samsung Galaxy A14 (Android 15), the second time with [the hint over a Pulse](../../docs/verification.md#the-foreground-hint-on-two-phones). `build:native` bundles iOS and Android too.
