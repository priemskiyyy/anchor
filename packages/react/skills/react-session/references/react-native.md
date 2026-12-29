# React Native

React Native uses `@priemskiyyy/anchor-react` as it is: the provider, the hooks and the patterns of the react-session skill do not change. What changes is the adapter package, the hint that reads again on the foreground, and pull to refresh.

## Read again when the app returns to the foreground

Use this when a React Native app creates its Anchor.

```tsx
// src/native/anchor.ts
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
```

- The hint reads again when the app returns from the background. `@priemskiyyy/pulse` reads `AppState`, and a system dialog on iOS is no return.
- Start the Pulse once, at the entry of the application.
- A web build needs `browser()`. `reactNative()` alone stays `unknown` there without an error, and the session is not read again.

## Refresh the session with a pull to refresh

Use this when a screen offers pull to refresh.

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

- A pull to refresh is `anchor.sync()` inside a transition. The transition's pending flag lasts as long as the sync's promise.
- A failed sync leaves the state as it was.

## Pick the adapter package

| Provider SDK on React Native             | Adapter package                |
| ---------------------------------------- | ------------------------------ |
| React Native Firebase                    | `anchor-firebase-react-native` |
| react-native-auth0                       | `anchor-auth0-react-native`    |
| supabase-js                              | its web package                |
| Better Auth with its Expo plugin         | its web package                |
| Clerk Expo, through `getClerkInstance()` | its web package                |
| Amplify                                  | its web package                |
| The HTTP adapter                         | its web package                |
