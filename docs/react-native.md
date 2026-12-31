---
description: "Anchor on React Native and Expo: the adapter for each SDK, the React binding as it is, the foreground hint, pull to refresh with anchor.sync(), each SDK's persistence, Hermes, and what was verified."
---

# React Native and Expo

React Native is a first-class runtime. The core runs on Hermes, the React binding is the React Native binding, and the providers whose SDK runs its web API on React Native are served by their web adapter. Two SDKs have a React Native API of their own, and each has its own package whose factory keeps the provider's name.

| SDK on React Native                                  | Package                                                                          |
| ---------------------------------------------------- | -------------------------------------------------------------------------------- |
| React Native Firebase, `@react-native-firebase/auth` | [`@priemskiyyy/anchor-firebase-react-native`](adapters/firebase-react-native.md) |
| react-native-auth0                                   | [`@priemskiyyy/anchor-auth0-react-native`](adapters/auth0-react-native.md)       |
| The Firebase JS SDK, `firebase`                      | [`@priemskiyyy/anchor-firebase`](adapters/firebase.md)                           |
| supabase-js                                          | [`@priemskiyyy/anchor-supabase`](adapters/supabase.md)                           |
| Better Auth with `@better-auth/expo`                 | [`@priemskiyyy/anchor-better-auth`](adapters/better-auth.md)                     |
| Clerk Expo, through `getClerkInstance()`             | [`@priemskiyyy/anchor-clerk`](adapters/clerk.md)                                 |
| Amplify v6 with `@aws-amplify/react-native`          | [`@priemskiyyy/anchor-amplify`](adapters/amplify.md)                             |
| Your own backend                                     | [`@priemskiyyy/anchor-http`](adapters/http.md)                                   |

The adapters for auth0-spa-js, MSAL.js, oidc-client-ts, keycloak-js, okta-auth-js, AuthKit and next-auth name browsers as their runtime.

## Set it up

```ts
import { Anchor } from "@priemskiyyy/anchor";
import { firebase, idToken } from "@priemskiyyy/anchor-firebase-react-native";
import { Pulse } from "@priemskiyyy/pulse";
import { browser } from "@priemskiyyy/pulse/browser";
import { reactNative } from "@priemskiyyy/pulse/react-native";
import { getAuth } from "@react-native-firebase/auth";
import { AppState, Platform } from "react-native";

const pulse = new Pulse({
  adapter:
    Platform.OS === "web"
      ? browser()
      : reactNative({ appState: AppState, platform: Platform.OS }),
});

pulse.start();

export const anchor = new Anchor({
  adapter: firebase({ sdk: getAuth(), tokens: { api: idToken() } }),
  hints: [({ sync }) => pulse.on("foreground", () => sync())],
});

anchor.start().catch((error: unknown) => {
  console.warn("The session adapter could not open", error);
});
```

Publish it with `AnchorProvider` from [`@priemskiyyy/anchor-react`](react.md) and read it with `useSession()`, exactly as on the web: `useSyncExternalStore` works on React Native unchanged, and nothing in the binding touches the DOM.

```tsx
import { AnchorProvider, useSession } from "@priemskiyyy/anchor-react";
import { Text } from "react-native";

const Account = () => {
  const name = useSession((state) =>
    state.status === "signed-in" ? state.session.user.displayName : null,
  );

  return <Text>{name ?? "Welcome"}</Text>;
};

export const Root = () => (
  <AnchorProvider anchor={anchor}>
    <Account />
  </AnchorProvider>
);
```

## Read again in the foreground

[Pulse](https://github.com/priemskiyyy/pulse) reads React Native's `AppState` and says when the app returns. The hint is the one line above, `({ sync }) => pulse.on("foreground", () => sync())`.

The Pulse of a web build needs `browser()`. `reactNative()` reads iOS and Android only: on the web it stays `unknown`, says nothing about it, and the session is not read again. An app without a web build can pass `reactNative()` alone.

```sh
pnpm add @priemskiyyy/pulse
```

- A return from the background reads again. Going there reads nothing.
- On iOS a system dialog, the control center or an incoming call takes the app to `inactive` and back. That is no return, and reads nothing.
- An app started in the background reads again the first time it comes to the foreground.
- The Pulse is yours: start it once, at the entry of the application, or it never says anything.
- A quick background and foreground costs one read and one queued read at most, because reads go through Anchor's own read path.

Foregrounding is a reason to read, never proof that a session is valid, and nothing refreshes in the background: the provider SDK refreshes its own tokens. It works the same on Expo and in bare React Native.

### From `appState()`

`@priemskiyyy/anchor-react-native` had this hint as `appState({ sdk: AppState })`. Its last version is 0.2.0. Remove the package, install `@priemskiyyy/pulse` and write the hint as above. One thing is different: `appState()` read again each time the app became `active`, so also after a system dialog on iOS. For a read at such a moment, call `anchor.sync()`.

## Pull to refresh

A pull to refresh is `anchor.sync()`:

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

The transition stays pending until the sync's promise settles, so the spinner needs no state of its own. A `sync()` that fails leaves the state as it was: a failed read is never a sign-out.

## Persistence stays with the SDK

Secure storage and restoring a session after a restart are the SDK's. Each adapter's first read waits for its SDK's restoration, so a slow restore is `initializing`, never `signed-out`:

- **React Native Firebase** restores its user natively; the first read awaits `authStateReady()`, which settles once the native SDK reported its first auth state.
- **The Firebase JS SDK** restores from the persistence you configure; the first read awaits `authStateReady()`.
- **supabase-js** restores its stored session itself; the first state comes from `auth.getSession()`. supabase-js's `startAutoRefresh` and `stopAutoRefresh` around `AppState` changes stay in your application.
- **Better Auth** with the Expo plugin keeps the session cookie in the storage you pass, such as `expo-secure-store`. Every read is the session atom's own fetch, so a start without a network answers the session the plugin cached, and an ending without a network still clears the session on the device. The plugin refetches when the app returns to the foreground, so the hint is optional there.
- **Clerk Expo** loads its instance headless; Anchor is `initializing` until `<ClerkProvider>` has loaded it.
- **Amplify** keeps its tokens in AsyncStorage and the first read waits for them. Amplify dispatches `signedOut` without waiting for AsyncStorage to finish removing the tokens, so the adapter pushes `signed-out` on that event instead of reading. With the hosted UI, a user who closes the logout page leaves `session.end()` answering `local: "unknown"`, and the session stays.
- **react-native-auth0** keeps the login in its credentials manager, and every call waits for its native module to initialize. It emits no events, so call `anchor.sync()` after `saveCredentials()` or `clearCredentials()`.

## Hermes

- A session key is `crypto.randomUUID()` where it exists and a random version 4 UUID where it does not, as on Hermes.
- Anchor never calls `signal.throwIfAborted()`, the static `AbortSignal` helpers or `signal.reason`, which React Native's `AbortController` polyfill lacks; the library's ESLint configuration refuses them. One caller's aborted token request rejects with `ABORTED` and no cause on every platform for the same reason.
- A core test runs the lifecycle under a React Native style `AbortSignal` and without `crypto`: a session starts, mints, aborts one caller and disposes, and a read that outlives the timeout makes the first state `unavailable`.
- Every package React Native can use pairs `import` with `default` in its `exports`, so Jest resolves it.

## Expo

Anchor's packages are plain JavaScript and need no config plugin. Your provider SDK may: React Native Firebase and react-native-auth0 need their native modules, so they run in a development build or a bare app, never in Expo Go. Better Auth needs `expoClient` from `@better-auth/expo/client` on the client and the `expo()` plugin with your app's scheme on the server; its page shows both.

## What was verified

Of the providers' SDKs, only Clerk Expo has run on a device. The Expo example ran on an iPhone 12 Pro (iOS 18.3) and a Samsung Galaxy A14 (Android 15) with simulated SDKs. The React Native adapters run against fakes typechecked against the real SDKs' declarations, and against the real SDKs' JavaScript in Node where it runs there: react-native-auth0's over a replaced native module that answers with the codes its iOS bridge gives, React Native Firebase's over the module it registers for platforms without the native SDKs, and Better Auth's Expo plugin against a real server with only the native modules replaced. The hint runs against the real Pulse 0.1.1 over a fake `AppState`, and the example typechecks it against React Native 0.86.3's own. On the two phones, a return to the application read the session again, and the notification shade over it read nothing. See the [verification matrix](verification.md#the-foreground-hint-on-two-phones).
