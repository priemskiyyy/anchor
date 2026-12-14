---
name: vue-session
description: "Use when adding Anchor to a Vue 3.5 app with
  @priemskiyyy/anchor-vue: providing the Anchor, typing it with Register,
  showing a screen for each session state, reading one value with useSession,
  loading data with the session's token, signing in through the SDK, clearing
  cached data on sign-out, and testing components over the mock adapter. Not
  for creating or starting the Anchor (anchor-runtime), minting tokens
  (session-tokens), ending a session (end-session) or reading the session on
  the server (server-sessions)."
metadata:
  purpose: "Teach Vue components to keep the session as the computed ref useSession returns and read .value only in templates, computed values, watchers and handlers, since the ref subscribes only once mounted, while the Anchor is created, started and disposed outside Vue."
  type: framework
  framework: vue
  library: "@priemskiyyy/anchor-vue"
  library_version: "0.1.1"
sources:
  - src/index.ts
  - src/composables/useSession.ts
  - src/composables/useAnchor.ts
  - src/composables/internal/useObservableValue.ts
  - priemskiyyy/anchor:docs/vue.md
requires:
  - "@priemskiyyy/anchor#anchor-runtime"
  - "@priemskiyyy/anchor#session-tokens"
---

# Anchor in Vue

Read anchor-runtime and session-tokens first: this skill covers the component side. The Anchor is created, started and disposed outside Vue. The composables only observe it: they never start the Anchor, read the identity provider, mint a token or end a session.

## Rules

- Create and start the Anchor in a module, publish it once with `AnchorProvider`, and never start or dispose it in a component. [Setup](#setup).
- Keep the ref `useSession()` returns and read `.value` only in templates, `computed`, watchers and handlers. [Select one value with a selector](#select-one-value-with-a-selector).
- Branch on all five states, and send only `signed-out` to sign-in. [Show a screen for each session state](#show-a-screen-for-each-session-state).
- Mint tokens from the session prop inside a query function keyed by `session.key`, or in a handler. [Load data for the signed-in session](#load-data-for-the-signed-in-session).
- React to a session change app-wide by subscribing to `anchor.session` once at the app entry, never in a watcher on `useSession()`. [Clear cached data on sign-out at the app entry](#clear-cached-data-on-sign-out-at-the-app-entry).
- After a provider SDK call the adapter does not observe, await `anchor.sync()`. [Sign in through the SDK and retry a read](#sign-in-through-the-sdk-and-retry-a-read).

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

declare module "@priemskiyyy/anchor-vue" {
  interface Register {
    anchor: typeof anchor;
  }
}
```

```ts
// src/main.ts
import { AnchorProvider } from "@priemskiyyy/anchor-vue";
import { VueQueryPlugin } from "@tanstack/vue-query";
import { createApp, h } from "vue";
import { anchor } from "src/anchor";
import Account from "src/Account.vue";
import { queryClient } from "src/queryClient";

anchor.start().catch(reportError);

createApp({
  render: () => h(AnchorProvider, { anchor }, () => h(Account)),
})
  .use(VueQueryPlugin, { queryClient })
  .mount("#app");
```

- The package needs Vue 3.5 or newer.
- An `App.vue` that wraps its tree in `<AnchorProvider :anchor="anchor">` does the same.
- The `Register` augmentation types every composable and every `Registered*` type with this Anchor: its user, its token profiles and its SDK.
- `AnchorProvider` publishes the Anchor to the composables. It neither starts nor disposes the Anchor, so remounts leave it alone.
- Importing `.vue` files from TypeScript needs your project's usual `*.vue` module declaration or Volar.

## Core Patterns

### Show a screen for each session state

Use this when a component renders something different for each session state.

```vue
<!-- src/Account.vue -->
<script setup lang="ts">
import { useSession } from "@priemskiyyy/anchor-vue";
import Projects from "./Projects.vue";

const state = useSession();
</script>

<template>
  <p v-if="state.status === 'initializing'">Restoring your session</p>
  <p v-else-if="state.status === 'unavailable'">
    The sign-in service cannot be reached ({{ state.error.code }}).
  </p>
  <p v-else-if="state.status === 'action-required'">
    Finish {{ state.action.kind }} to continue.
  </p>
  <p v-else-if="state.status === 'signed-out'">Signed out</p>
  <Projects v-else-if="state.status === 'signed-in'" :session="state.session" />
</template>
```

- `useSession()` returns a read-only `ComputedRef`. Templates unwrap it, so `state.status` narrows across the `v-if` chain.
- The last branch names `signed-in` too, with no `v-else`, so a state added later renders nothing instead of the signed-in screen. Only `signed-out` means nobody is signed in.
- On the server and until a component is mounted, `useSession()` reads `initializing`, so the server markup and the hydrating client's first render agree.
- Request-scoped state on the server comes from `@priemskiyyy/anchor-server` (server-sessions skill).

### Select one value with a selector

Use this when a component or composable needs one value of the state, such as the user's name.

```ts
// src/useDisplayName.ts
import { useSession } from "@priemskiyyy/anchor-vue";
import { computed } from "vue";

export const useDisplayName = () => {
  const name = useSession((state) =>
    state.status === "signed-in" ? state.session.user.displayName : null,
  );

  return computed(() => name.value ?? "Welcome");
};
```

- A selector's ref changes only when its selection changes by `Object.is`.
- Select a primitive or a reference the state already holds. A selector that builds a new object changes on every state update.

### Clear cached data on sign-out at the app entry

Use this when a reaction concerns the whole application, such as dropping the previous user's cached data, a redirect or the analytics identity.

```ts
// src/queryClient.ts
import { QueryClient } from "@tanstack/vue-query";
import { anchor } from "src/anchor";

export const queryClient = new QueryClient();

anchor.session.subscribe(() => {
  if (anchor.session.get().status === "signed-out") {
    queryClient.clear();
  }
});
```

- Subscribe to `anchor.session` once at the app entry.
- A watcher on `useSession()` would act only once a component has mounted, once per mounted copy, and never after that component unmounts.
- `subscribe` calls its listener after each later change and never at once. So this module subscribes before `start()` runs in `src/main.ts`.
- Act on `signed-out`, never on "not signed in".

### Load data for the signed-in session

Use this when a component fetches data with the session's token or signs the user out.

```vue
<!-- src/Projects.vue -->
<script setup lang="ts">
import type { RegisteredSession } from "@priemskiyyy/anchor-vue";
import { useQuery } from "@tanstack/vue-query";
import { computed } from "vue";
import { z } from "zod";

type ProjectsProps = { session: RegisteredSession };

const projectsSchema = z.array(z.object({ id: z.string(), name: z.string() }));

const props = defineProps<ProjectsProps>();

const { data: projects } = useQuery({
  queryKey: computed(() => ["projects", props.session.key]),
  queryFn: async ({ signal }) => {
    const token = await props.session.getToken("api", { signal });
    const response = await fetch("https://api.example.com/projects", {
      headers: { authorization: `${token.scheme ?? "Bearer"} ${token.value}` },
      signal,
    });

    return projectsSchema.parse(await response.json());
  },
});

const handleSignOutClick = () =>
  props.session
    .end()
    .then((result) => {
      if (result.navigation !== null) {
        location.assign(result.navigation.url);
      }
    })
    .catch(reportError);
</script>

<template>
  <ul>
    <li v-for="project in projects ?? []" :key="project.id">
      {{ project.name }}
    </li>
  </ul>
  <button type="button" @click="handleSignOutClick">Sign out</button>
</template>
```

- Key the query by `props.session.key` and ask `props.session` for the token inside the query function, so a replaced session starts its own query.
- A request from a replaced session rejects with `SESSION_CHANGED`.
- `end()` rejects with `END_FAILED` when the identity provider refused, so the handler reports the failure instead of leaving it unhandled. The end-session skill covers telling the user.

### Sign in through the SDK and retry a read

Use this when a component calls the provider SDK directly or offers a retry after `unavailable`.

```vue
<!-- src/SignInButtons.vue -->
<script setup lang="ts">
import { useAnchor } from "@priemskiyyy/anchor-vue";
import { GoogleAuthProvider, signInWithPopup } from "firebase/auth";

const anchor = useAnchor();

const handleSignInClick = () =>
  signInWithPopup(anchor.native, new GoogleAuthProvider()).catch(reportError);

const handleRetryClick = () => anchor.sync().catch(reportError);
</script>

<template>
  <button type="button" @click="handleSignInClick">Sign in with Google</button>
  <button type="button" @click="handleRetryClick">Try again</button>
</template>
```

- `useAnchor()` returns the Anchor the provider held when the component was set up. Use it for `anchor.native` and `anchor.sync()`.
- `useSession()` follows a provider given another Anchor.
- After a native call on an adapter that observes nothing, await `anchor.sync()`. Those adapters are Auth0, HTTP, and Auth.js in the same tab.

### Test a component over the mock adapter

Use this when a component test needs a signed-in user without the real SDK.

```ts
// src/Greeting.test.ts
import { Anchor } from "@priemskiyyy/anchor";
import { createMockAdapter } from "@priemskiyyy/anchor/mock";
import { AnchorProvider } from "@priemskiyyy/anchor-vue";
import type {
  RegisteredTokenProfile,
  RegisteredUser,
} from "@priemskiyyy/anchor-vue";
import { mount } from "@vue/test-utils";
import { expect, test } from "vitest";
import { defineComponent, h, nextTick } from "vue";
import { auth } from "src/anchor";
import { useDisplayName } from "src/useDisplayName";

const Greeting = defineComponent(() => {
  const name = useDisplayName();

  return () => h("p", name.value);
});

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
  const view = mount(() => h(AnchorProvider, { anchor }, () => h(Greeting)));

  await anchor.start();
  await nextTick();

  expect(view.text()).toBe("Ada");

  view.unmount();
  anchor.dispose();
});
```

- The provider takes the registered Anchor type.
- The mock adapter's own `native` is `{ name }`, so the test gives it the application's SDK object as `native`.
- The test-sessions skill covers `push`, `change` and held calls.

## Common Mistakes

### CRITICAL: Reading `.value` once in `setup`

Wrong:

```ts
import { useSession } from "@priemskiyyy/anchor-vue";

export const useIsSignedIn = () => {
  const state = useSession().value;

  return state.status === "signed-in";
};
```

Correct:

```ts
import { useSession } from "@priemskiyyy/anchor-vue";

export const useIsSignedIn = () =>
  useSession((state) => state.status === "signed-in");
```

The ref subscribes only once the component is mounted, so during `setup` its value is always `initializing`, even when the Anchor has already resolved. A value read there, or destructured out of the ref, never changes. Keep the ref and read `.value` in templates, `computed`, watchers and handlers. Source: src/composables/internal/useObservableValue.ts.

### HIGH: Copying the state with `anchor.session.get()` or a manual subscription

Wrong:

```vue
<script setup lang="ts">
import { useAnchor } from "@priemskiyyy/anchor-vue";
import { onMounted, shallowRef } from "vue";

const anchor = useAnchor();
const state = shallowRef(anchor.session.get());

onMounted(() => {
  anchor.session.subscribe(() => {
    state.value = anchor.session.get();
  });
});
</script>

<template>
  <p>{{ state.status }}</p>
</template>
```

Correct:

```vue
<script setup lang="ts">
import { useSession } from "@priemskiyyy/anchor-vue";

const state = useSession();
</script>

<template>
  <p>{{ state.status }}</p>
</template>
```

`anchor.session.get()` in `setup` or a render function copies the state once. A hand-written subscription in `onMounted` repeats what `useSession()` does, misses changes between setup and mount, and breaks hydration. Source: docs/vue.md#read-the-session.

### HIGH: Starting or disposing the Anchor in a component

Wrong:

```vue
<script setup lang="ts">
import { onMounted, onUnmounted } from "vue";
import { anchor } from "src/anchor";

onMounted(() => anchor.start().catch(reportError));
onUnmounted(() => anchor.dispose());
</script>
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

The Wrong component disposes the Anchor the first time it unmounts. A disposed Anchor never publishes again and rejects every operation with `DISPOSED`, so create and start it in a module and dispose it only on hot module replacement or shutdown. Source: src/context/AnchorProvider.ts.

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

declare module "@priemskiyyy/anchor-vue" {
  interface Register {
    anchor: typeof anchor;
  }
}
```

Without the augmentation, `session.user` is `unknown`, any string passes as a profile, and `anchor.native` is `unknown`. Augment `@priemskiyyy/anchor-vue` once, next to the Anchor. Source: src/types/Register.ts.

### MEDIUM: Expecting `useAnchor()` to follow a new Anchor

`useAnchor()` returns the provider's Anchor at setup time. A provider later given another Anchor, in a test or a provider switch, moves `useSession()` but not values captured from `useAnchor()`. Source: docs/vue.md#api.

### MEDIUM: Calling the composables outside `setup` or outside a provider

They use `inject`, so they belong in `setup` or in composables called from it. Outside an `AnchorProvider` they throw an `AnchorError` with `INVALID_CONFIGURATION`. Source: src/composables/internal/useProvidedAnchorRef.ts.

## Completion

- `grep -rnE "anchor\.(start|dispose)\(" src --include="*.vue"` prints nothing, and `AnchorProvider` appears once. If it fails, move `start()` to the app entry and dispose only on hot module replacement or shutdown.
- `grep -rn 'declare module "@priemskiyyy/anchor-vue"' src` finds the `Register` augmentation once, and `vue-tsc --noEmit` passes. If it fails, add the augmentation next to the Anchor as in Setup.
- `grep -rn "useSession(.*).value" src` prints nothing. If it fails, keep the ref and read `.value` in a template, `computed`, watcher or handler.
- Rendering the account screen under the mock adapter shows a different screen for each of the five states, and only `signed-out` offers sign-in. If it fails, add the missing `v-else-if` branch.
- `grep -rn "getToken(" src` matches only inside query functions keyed by `session.key` or inside handlers. If it fails, move the call into the query function.
- `grep -rn "watch(" src` finds no watcher on `useSession()` that clears caches, redirects or sets the analytics identity. If it fails, move that reaction into an `anchor.session.subscribe` at the app entry, as in `src/queryClient.ts`.
