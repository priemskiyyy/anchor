---
name: vue-session
description: "Use when reading an Anchor session in Vue 3.5 with
  @priemskiyyy/anchor-vue: AnchorProvider, the Register augmentation,
  useSession as a read-only computed ref with or without a selector,
  useAnchor for sync() and native SDK calls, branching templates on the five
  session states, reacting to a sign-out once at the app entry, loading
  data with TanStack Query keyed by the session, passing a
  RegisteredSession to components that mint tokens or sign out, server
  rendering and hydration, and component tests with @vue/test-utils over the
  mock adapter."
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

Read anchor-runtime and session-tokens first: this skill covers the component side. The Anchor is created, started and disposed outside Vue; the provider publishes it and the composables observe it. They never start the Anchor, read the provider, mint a token or end a session. The package needs Vue 3.5 or newer.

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

An `App.vue` that wraps its tree in `<AnchorProvider :anchor="anchor">` does the same. The `Register` augmentation types every composable and every `Registered*` type with this Anchor: its user, its token profiles and its SDK. The provider neither starts nor disposes the Anchor, so remounts leave it alone. Importing `.vue` files from TypeScript needs your project's usual `*.vue` module declaration or Volar.

## Core Patterns

### Branch the template on the five states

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
  <Projects v-else :session="state.session" />
</template>
```

`useSession()` returns a read-only `ComputedRef`. Templates unwrap it, so `state.status` narrows across the `v-if` chain. Only `signed-out` means nobody is signed in.

### Select one value in a composable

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

A selector's ref changes only when its selection changes by `Object.is`. Select a primitive or a reference the state already holds; a selector that builds a new object changes on every state update.

### React to a sign-out once, outside components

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

A reaction that concerns the whole application, such as dropping the previous user's cached data, a redirect or the analytics identity, subscribes to `anchor.session` once at the entry. A watcher on `useSession()` would act only once a component has mounted, once per mounted copy, and never after that component unmounts. `subscribe` calls its listener after each later change and never at once, so the module subscribes before `start()` runs in `src/main.ts`. Act on `signed-out`, never on "not signed in".

### Load data for the session it belongs to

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

Key the query by `props.session.key` and ask `props.session` for the token inside the query function, so a replaced session starts its own query. A request from a replaced session rejects with `SESSION_CHANGED`. `end()` rejects with `END_FAILED` when the provider refused, so the handler reports the failure instead of leaving it unhandled (end-session covers telling the user).

### Call the SDK and read again with `useAnchor`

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

`useAnchor()` returns the Anchor the provider held when the component was set up, for `anchor.native` and `anchor.sync()`; `useSession()` follows a provider given another Anchor. After a native call on an adapter that observes nothing (Auth0, HTTP, Auth.js in the same tab), await `anchor.sync()`.

### Server rendering and hydration

On the server and until a component is mounted, `useSession()` reads `initializing`, so the server markup and the hydrating client's first render agree. Request-scoped state on the server comes from `@priemskiyyy/anchor-server` (server-sessions skill).

### Test a component over the mock adapter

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

The provider takes the registered Anchor type, and the mock adapter's own `native` is `{ name }`, so the test gives it the application's SDK object as `native`. test-sessions covers `push`, `change` and held calls.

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

`useAnchor().session.get()` in `setup` or a render function copies once, and a hand-written `anchor.session.subscribe` in `onMounted` repeats what `useSession()` does while missing changes between setup and mount and breaking hydration. Use `useSession()`. Source: docs/vue.md#read-the-session.

### HIGH: Starting or disposing the Anchor in a component

`onMounted(() => anchor.start())` with `onUnmounted(() => anchor.dispose())` disposes the Anchor the first time that component unmounts, and a disposed Anchor never publishes again and rejects every operation with `DISPOSED`. Create and start it in a module; dispose it only on hot module replacement or shutdown. Source: src/context/AnchorProvider.ts.

### HIGH: Leaving out the `Register` augmentation

Without it, `session.user` is `unknown`, any string passes as a profile, and `anchor.native` is `unknown`. Augment `@priemskiyyy/anchor-vue` once, next to the Anchor. Source: src/types/Register.ts.

### MEDIUM: Expecting `useAnchor()` to follow a new Anchor

`useAnchor()` returns the provider's Anchor at setup time. A provider later given another Anchor (tests, a provider switch) moves `useSession()` but not values captured from `useAnchor()`. Source: docs/vue.md#api.

### MEDIUM: Calling the composables outside `setup` or outside a provider

They use `inject`, so they belong in `setup` or in composables called from it. Outside an `AnchorProvider` they throw an `AnchorError` with `INVALID_CONFIGURATION`. Source: src/composables/internal/useProvidedAnchorRef.ts.

## Completion

- One Anchor, created and started in a module, published once with `AnchorProvider`; no component starts or disposes it.
- `Register` is augmented on `@priemskiyyy/anchor-vue`.
- The session is kept as a ref and read through `.value` only in templates, `computed`, watchers and handlers.
- Templates branch on all five states; only `signed-out` leads to sign-in.
- Tokens are minted from the session prop inside query functions keyed by `session.key`, or in handlers.
- App-wide reactions to a session change subscribe to `anchor.session` once at the entry, never in a watcher on `useSession()`.
