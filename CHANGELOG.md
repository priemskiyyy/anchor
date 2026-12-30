# Changelog

Initial preview. APIs may change before 1.0. Real provider and native device verification is separate from the automated release checks; see [the verification matrix](docs/verification.md).

## @priemskiyyy/anchor-supabase 0.3.2 - 2026-12-30

- `getToken()` rejects with `INTERACTION_REQUIRED` when Supabase Auth refuses the refresh because the session is over: a refresh token it does not know or that is spent, an expired session, a deleted or a banned user. It was `TOKEN_FAILED`, as for a request that failed on the way.

## @priemskiyyy/anchor-firebase 0.3.2 - 2026-12-30

- `getToken()` rejects with `INTERACTION_REQUIRED` for a refresh token that Firebase refuses. It was `TOKEN_FAILED`.

## @priemskiyyy/anchor-firebase-react-native 0.3.2 - 2026-12-30

- `getToken()` rejects with `INTERACTION_REQUIRED` for an account that is disabled or deleted and for a credential that is not valid any more. It was `TOKEN_FAILED`.

## @priemskiyyy/anchor-auth0-react-native 0.3.2 - 2026-12-30

- Nothing changes in what it does. It has the version of the others.

## @priemskiyyy/anchor-workos-node 0.3.2 - 2026-12-30

- Nothing changes in what it does. It has the version of the others.

## @priemskiyyy/anchor-browser 0.3.2 - 2026-12-30

- Nothing changes in what it does. It has the version of the others.

## @priemskiyyy/anchor 0.3.2 - 2026-12-30

- Nothing changes in what it does. It has the version of the others.

## @priemskiyyy/anchor-server 0.3.2 - 2026-12-30

- Nothing changes in what it does. It has the version of the others.

## @priemskiyyy/anchor-amplify 0.3.2 - 2026-12-30

- Nothing changes in what it does. It has the version of the others.

## @priemskiyyy/anchor-auth0 0.3.2 - 2026-12-30

- Nothing changes in what it does. It has the version of the others.

## @priemskiyyy/anchor-authjs 0.3.2 - 2026-12-30

- Nothing changes in what it does. It has the version of the others.

## @priemskiyyy/anchor-better-auth 0.3.2 - 2026-12-30

- Nothing changes in what it does. It has the version of the others.

## @priemskiyyy/anchor-better-auth-node 0.3.2 - 2026-12-30

- Nothing changes in what it does. It has the version of the others.

## @priemskiyyy/anchor-clerk 0.3.2 - 2026-12-30

- Nothing changes in what it does. It has the version of the others.

## @priemskiyyy/anchor-clerk-node 0.3.2 - 2026-12-30

- Nothing changes in what it does. It has the version of the others.

## @priemskiyyy/anchor-firebase-node 0.3.2 - 2026-12-30

- Nothing changes in what it does. It has the version of the others.

## @priemskiyyy/anchor-http 0.3.2 - 2026-12-30

- Nothing changes in what it does. It has the version of the others.

## @priemskiyyy/anchor-keycloak 0.3.2 - 2026-12-30

- Nothing changes in what it does. It has the version of the others.

## @priemskiyyy/anchor-msal 0.3.2 - 2026-12-30

- Nothing changes in what it does. It has the version of the others.

## @priemskiyyy/anchor-oidc 0.3.2 - 2026-12-30

- Nothing changes in what it does. It has the version of the others.

## @priemskiyyy/anchor-okta 0.3.2 - 2026-12-30

- Nothing changes in what it does. It has the version of the others.

## @priemskiyyy/anchor-supabase-node 0.3.2 - 2026-12-30

- Nothing changes in what it does. It has the version of the others.

## @priemskiyyy/anchor-workos 0.3.2 - 2026-12-30

- Nothing changes in what it does. It has the version of the others.

## @priemskiyyy/anchor-react 0.3.2 - 2026-12-30

- Nothing changes in what it does. It has the version of the others.

## @priemskiyyy/anchor-solid 0.3.2 - 2026-12-30

- Nothing changes in what it does. It has the version of the others.

## @priemskiyyy/anchor-svelte 0.3.2 - 2026-12-30

- Nothing changes in what it does. It has the version of the others.

## @priemskiyyy/anchor-vue 0.3.2 - 2026-12-30

- Nothing changes in what it does. It has the version of the others.

## @priemskiyyy/anchor-devtools 0.3.2 - 2026-12-30

- Nothing changes in what it does. It has the version of the others.

## @priemskiyyy/anchor-auth0-react-native 0.3.1 - 2026-12-30

- It takes version 6 of `react-native-auth0` too. That version switches DPoP off by default. Logins that version 5 stored with its own default cannot be read then: the first state is `unavailable` until the user logs in again. Pass `useDPoP: true` to `new Auth0()` and they stay.
- `getToken()` rejects with `INTERACTION_REQUIRED` for `DPOP_NOT_CONFIGURED`, the error for such a login. It was `TOKEN_FAILED`.

## @priemskiyyy/anchor-workos-node 0.3.1 - 2026-12-30

- It takes versions 11 and 12 of `@workos-inc/node` too. From version 12 on, the dates of a user are `Date` objects, which your own `user` mapper sees. The default user has none of them.

## @priemskiyyy/anchor-firebase 0.3.1 - 2026-12-30

- It takes version 13 of `firebase` too. With versions 10 to 12 nothing changes.

## @priemskiyyy/anchor-firebase-react-native 0.3.1 - 2026-12-30

- It takes version 27 of `@react-native-firebase/auth` too. That one asks for more of the application: Android from API 24, Kotlin 2.4.0 or newer, and Firebase from the Swift Package Manager on iOS. With version 26 nothing changes.

## @priemskiyyy/anchor-browser 0.3.1 - 2026-12-30

- Nothing changes in what it does. It has the version of the others.

## @priemskiyyy/anchor 0.3.1 - 2026-12-30

- Nothing changes in what it does. It has the version of the others.

## @priemskiyyy/anchor-server 0.3.1 - 2026-12-30

- Nothing changes in what it does. It has the version of the others.

## @priemskiyyy/anchor-amplify 0.3.1 - 2026-12-30

- Nothing changes in what it does. It has the version of the others.

## @priemskiyyy/anchor-auth0 0.3.1 - 2026-12-30

- Nothing changes in what it does. It has the version of the others.

## @priemskiyyy/anchor-authjs 0.3.1 - 2026-12-30

- Nothing changes in what it does. It has the version of the others.

## @priemskiyyy/anchor-better-auth 0.3.1 - 2026-12-30

- Nothing changes in what it does. It has the version of the others.

## @priemskiyyy/anchor-better-auth-node 0.3.1 - 2026-12-30

- Nothing changes in what it does. It has the version of the others.

## @priemskiyyy/anchor-clerk 0.3.1 - 2026-12-30

- Nothing changes in what it does. It has the version of the others.

## @priemskiyyy/anchor-clerk-node 0.3.1 - 2026-12-30

- Nothing changes in what it does. It has the version of the others.

## @priemskiyyy/anchor-firebase-node 0.3.1 - 2026-12-30

- Nothing changes in what it does. It has the version of the others.

## @priemskiyyy/anchor-http 0.3.1 - 2026-12-30

- Nothing changes in what it does. It has the version of the others.

## @priemskiyyy/anchor-keycloak 0.3.1 - 2026-12-30

- Nothing changes in what it does. It has the version of the others.

## @priemskiyyy/anchor-msal 0.3.1 - 2026-12-30

- Nothing changes in what it does. It has the version of the others.

## @priemskiyyy/anchor-oidc 0.3.1 - 2026-12-30

- Nothing changes in what it does. It has the version of the others.

## @priemskiyyy/anchor-okta 0.3.1 - 2026-12-30

- Nothing changes in what it does. It has the version of the others.

## @priemskiyyy/anchor-supabase 0.3.1 - 2026-12-30

- Nothing changes in what it does. It has the version of the others.

## @priemskiyyy/anchor-supabase-node 0.3.1 - 2026-12-30

- Nothing changes in what it does. It has the version of the others.

## @priemskiyyy/anchor-workos 0.3.1 - 2026-12-30

- Nothing changes in what it does. It has the version of the others.

## @priemskiyyy/anchor-react 0.3.1 - 2026-12-30

- Nothing changes in what it does. It has the version of the others.

## @priemskiyyy/anchor-solid 0.3.1 - 2026-12-30

- Nothing changes in what it does. It has the version of the others.

## @priemskiyyy/anchor-svelte 0.3.1 - 2026-12-30

- Nothing changes in what it does. It has the version of the others.

## @priemskiyyy/anchor-vue 0.3.1 - 2026-12-30

- Nothing changes in what it does. It has the version of the others.

## @priemskiyyy/anchor-devtools 0.3.1 - 2026-12-30

- Nothing changes in what it does. It has the version of the others.

## @priemskiyyy/anchor-browser 0.3.0 - 2026-12-30

- **Breaking:** `visibility()` is removed. [Pulse](https://github.com/priemskiyyy/pulse) tells when the page is shown again, and the hint is one line. Install `@priemskiyyy/pulse`, start one Pulse at the entry of the application and write the hint in place of `visibility()`:

  ```ts
  const pulse = new Pulse({ adapter: browser() });

  pulse.start();

  const anchor = new Anchor({
    adapter,
    hints: [({ sync }) => pulse.on("foreground", () => sync()), online()],
  });
  ```

  A page that the browser restores from its back-forward cache reads again too.

## @priemskiyyy/anchor-react-native - Removed

- **Breaking:** the package is removed. 0.2.0 is its last version, and it does not accept `@priemskiyyy/anchor` 0.3. The hint is the same line over a Pulse that reads `AppState`. Remove `@priemskiyyy/anchor-react-native`, install `@priemskiyyy/pulse`, and write the hint in place of `appState({ sdk: AppState })`:

  ```ts
  const pulse = new Pulse({
    adapter:
      Platform.OS === "web"
        ? browser()
        : reactNative({ appState: AppState, platform: Platform.OS }),
  });

  pulse.start();

  const anchor = new Anchor({
    adapter,
    hints: [({ sync }) => pulse.on("foreground", () => sync())],
  });
  ```

  Keep `browser()`, from `@priemskiyyy/pulse/browser`, for the web build of an Expo app, where `appState()` worked. `reactNative()` stays `unknown` there without an error, and the session is not read again.

- Only a return from the background reads again. `appState()` read each time the app became `active`, so also after a system dialog, the control center or an incoming call on iOS, which take the app to `inactive` and back.

## @priemskiyyy/anchor 0.3.0 - 2026-12-30

- Nothing changes in what it does. It has the version of the others.

## @priemskiyyy/anchor-server 0.3.0 - 2026-12-30

- Nothing changes in what it does. It needs `@priemskiyyy/anchor` 0.3.

## @priemskiyyy/anchor-amplify 0.3.0 - 2026-12-30

- Nothing changes in what it does. It needs `@priemskiyyy/anchor` 0.3.

## @priemskiyyy/anchor-auth0 0.3.0 - 2026-12-30

- Nothing changes in what it does. It needs `@priemskiyyy/anchor` 0.3.

## @priemskiyyy/anchor-auth0-react-native 0.3.0 - 2026-12-30

- Nothing changes in what it does. It needs `@priemskiyyy/anchor` 0.3.

## @priemskiyyy/anchor-authjs 0.3.0 - 2026-12-30

- Nothing changes in what it does. It needs `@priemskiyyy/anchor` 0.3.

## @priemskiyyy/anchor-better-auth 0.3.0 - 2026-12-30

- Nothing changes in what it does. It needs `@priemskiyyy/anchor` 0.3.

## @priemskiyyy/anchor-better-auth-node 0.3.0 - 2026-12-30

- Nothing changes in what it does. It needs `@priemskiyyy/anchor` 0.3.

## @priemskiyyy/anchor-clerk 0.3.0 - 2026-12-30

- Nothing changes in what it does. It needs `@priemskiyyy/anchor` 0.3.

## @priemskiyyy/anchor-clerk-node 0.3.0 - 2026-12-30

- Nothing changes in what it does. It needs `@priemskiyyy/anchor` 0.3.

## @priemskiyyy/anchor-firebase 0.3.0 - 2026-12-30

- Nothing changes in what it does. It needs `@priemskiyyy/anchor` 0.3.

## @priemskiyyy/anchor-firebase-node 0.3.0 - 2026-12-30

- Nothing changes in what it does. It needs `@priemskiyyy/anchor` 0.3.

## @priemskiyyy/anchor-firebase-react-native 0.3.0 - 2026-12-30

- Nothing changes in what it does. It needs `@priemskiyyy/anchor` 0.3.

## @priemskiyyy/anchor-http 0.3.0 - 2026-12-30

- Nothing changes in what it does. It needs `@priemskiyyy/anchor` 0.3.

## @priemskiyyy/anchor-keycloak 0.3.0 - 2026-12-30

- Nothing changes in what it does. It needs `@priemskiyyy/anchor` 0.3.

## @priemskiyyy/anchor-msal 0.3.0 - 2026-12-30

- Nothing changes in what it does. It needs `@priemskiyyy/anchor` 0.3.

## @priemskiyyy/anchor-oidc 0.3.0 - 2026-12-30

- Nothing changes in what it does. It needs `@priemskiyyy/anchor` 0.3.

## @priemskiyyy/anchor-okta 0.3.0 - 2026-12-30

- Nothing changes in what it does. It needs `@priemskiyyy/anchor` 0.3.

## @priemskiyyy/anchor-supabase 0.3.0 - 2026-12-30

- Nothing changes in what it does. It needs `@priemskiyyy/anchor` 0.3.

## @priemskiyyy/anchor-supabase-node 0.3.0 - 2026-12-30

- Nothing changes in what it does. It needs `@priemskiyyy/anchor` 0.3.

## @priemskiyyy/anchor-workos 0.3.0 - 2026-12-30

- Nothing changes in what it does. It needs `@priemskiyyy/anchor` 0.3.

## @priemskiyyy/anchor-workos-node 0.3.0 - 2026-12-30

- Nothing changes in what it does. It needs `@priemskiyyy/anchor` 0.3.

## @priemskiyyy/anchor-react 0.3.0 - 2026-12-30

- Nothing changes in what it does. It needs `@priemskiyyy/anchor` 0.3.

## @priemskiyyy/anchor-solid 0.3.0 - 2026-12-30

- Nothing changes in what it does. It needs `@priemskiyyy/anchor` 0.3.

## @priemskiyyy/anchor-svelte 0.3.0 - 2026-12-30

- Nothing changes in what it does. It needs `@priemskiyyy/anchor` 0.3.

## @priemskiyyy/anchor-vue 0.3.0 - 2026-12-30

- Nothing changes in what it does. It needs `@priemskiyyy/anchor` 0.3.

## @priemskiyyy/anchor-devtools 0.3.0 - 2026-12-30

- Nothing changes in what it does. It needs `@priemskiyyy/anchor` 0.3.

## @priemskiyyy/anchor 0.2.0 - 2026-12-29

- **The session is `unavailable` as soon as the provider holds somebody else who could not be read**, because your `user` mapper threw or the answer is outside the contract. Before, the last person stayed on the screen. A failure about the same person, and one that names nobody, still keep the last session. This holds as well when the provider names them from inside an `abort` listener of the session that is being replaced.
- `dispose()` called in an `abort` listener of a session that is replaced while its `end()` runs settles that `end()` with `DISPOSED`. It used to wait until the provider answered or the time ran out.
- A `user` that an adapter answers as a getter is read by the core, and a getter that throws is a `READ_FAILED` with what it threw as the `cause`.
- `SyncHintTarget` has an optional `onLateEnd(listener)`: a hint hears of a sign-out that lands after Anchor stopped waiting for it, which may change nothing in `session`.
- Somebody who signs in while a session ends is found. They stayed signed out on the screen.
- A sign-out that completes after its timeout is read once, and so is one of a replaced session that took the next one along. The person who had left stayed on the screen.
- A `sync()` made while an `open` that fails still runs rejects. It used to wait for ever.
- `dispose()` leaves no read, no change of the state and no hint behind.

## @priemskiyyy/anchor-supabase-node 0.2.0 - 2026-12-29

- A session that was ended elsewhere is `signed-out` for a client created with `throwOnError`. It was `unavailable`.

## @priemskiyyy/anchor-vue 0.2.0 - 2026-12-29

- A composable follows the session as long as the scope that asked for it. A shared one stopped when the component that called it first was unmounted.
- A change that a synchronous watcher makes while a component mounts is not missed.

## @priemskiyyy/anchor-solid 0.2.0 - 2026-12-29

- A component reads the real state in its own `onMount`, and not `initializing`.

## @priemskiyyy/anchor-devtools 0.2.0 - 2026-12-29

- A panel size that was dragged between two pixels is remembered.

## @priemskiyyy/anchor 0.1.1 - 2026-12-14

- Ships the `anchor-runtime`, `session-tokens`, `end-session`, `write-adapter`, `test-sessions` and `migrate-to-anchor` agent skills. `npx @tanstack/intent@latest install` adds guidance to load them to an agent config file.

## @priemskiyyy/anchor 0.1.0 - 2026-10-30

- First release. `Anchor` gives application code one typed, reactive, race-safe view of the current session over one provider adapter: `initializing`, `signed-out`, `signed-in`, `action-required` or `unavailable`, where a failure to read is never taken for a sign-out.
- A session carries its principal, its user as frozen plain data, and a random `key` that changes exactly when the security context does: another user, tenant, organization, provider session, guest upgrade or impersonation.
- `session.getToken(profile)` mints a token of a declared profile for that session only. Concurrent callers of one profile share one request, each may abort its own wait, and pending work rejects with `SESSION_CHANGED` once the session is replaced or ended.
- `session.end()` ends this session in this application, never every device or the identity provider, and answers what it proved: `local` and `remote`, each `completed`, `not-applicable` or `unknown`, and a `navigation` page to open when the provider needs one.
- `start()`, `sync()` and `dispose()` own the lifecycle. Pushes during the adapter's `open` are buffered, reads are coalesced to one active and one queued, and a commit is accepted only in revision order.
- `hints` install reasons to read again, such as the page becoming visible, from `start()` to `dispose()`; a hint sees only the session's status and key.
- Errors are `AnchorError`s with a `code`. Only `INVALID_CONFIGURATION` throws synchronously, from the constructor.
- Passive diagnostics: a frozen snapshot and an event stream that never start Anchor, call the provider or carry a token, user data or a provider error.
- An adapter is a plain `{ name, native, tokens, open }`. `createMockAdapter` is under `./mock`, and the `testSessionAdapter` conformance suite under `./testing`.
- Runs on Hermes: a session key falls back to a random version 4 UUID without `crypto.randomUUID`, and nothing uses the `AbortSignal` members React Native lacks.

## @priemskiyyy/anchor-react 0.1.1 - 2026-12-14

- Ships the `react-session` agent skill. `npx @tanstack/intent@latest install` adds guidance to load it to an agent config file.

## @priemskiyyy/anchor-react 0.1.0 - 2026-10-30

- First release. `AnchorProvider`, `useAnchor` and `useSession`, with an optional selector compared by `Object.is`.
- The provider owns no lifetime: it never starts or disposes the Anchor, so Strict Mode's double mount and every unmount leave it alone. `useSession` reads `initializing` on the server and until mounted.
- `Register` types every export with the application's Anchor. Works on React Native unchanged.
- Requires `@priemskiyyy/anchor` 0.1 and React 19.2.

## @priemskiyyy/anchor-vue 0.1.1 - 2026-12-14

- Ships the `vue-session` agent skill. `npx @tanstack/intent@latest install` adds guidance to load it to an agent config file.

## @priemskiyyy/anchor-vue 0.1.0 - 2026-10-30

- First release. `AnchorProvider`, `useAnchor` and `useSession`, in Vue's composable idiom, `useSession` answering a read-only computed ref.
- The provider owns no lifetime. `useSession` reads `initializing` on the server and until mounted, so hydration never mismatches.
- Requires `@priemskiyyy/anchor` 0.1 and Vue 3.5.

## @priemskiyyy/anchor-solid 0.1.1 - 2026-12-14

- Ships the `solid-session` agent skill. `npx @tanstack/intent@latest install` adds guidance to load it to an agent config file.

## @priemskiyyy/anchor-solid 0.1.0 - 2026-10-30

- First release. `AnchorProvider`, `useAnchor` and `useSession`, as Solid primitives answering accessors.
- The provider owns no lifetime. `useSession` reads `initializing` on the server and until mounted.
- Requires `@priemskiyyy/anchor` 0.1 and Solid 1.9.

## @priemskiyyy/anchor-svelte 0.1.1 - 2026-12-14

- Ships the `svelte-session` agent skill. `npx @tanstack/intent@latest install` adds guidance to load it to an agent config file.

## @priemskiyyy/anchor-svelte 0.1.0 - 2026-10-30

- First release. `AnchorProvider`, `useAnchor` and `useSession`, over Svelte 5 runes, `useSession` answering a value read through `current`. Ships Svelte sources for the application's compiler.
- The provider owns no lifetime. `useSession` reads `initializing` on the server and until mounted.
- Requires `@priemskiyyy/anchor` 0.1 and Svelte 5.7.

## @priemskiyyy/anchor-devtools 0.1.1 - 2026-12-14

- Ships the `session-devtools` agent skill. `npx @tanstack/intent@latest install` adds guidance to load it to an agent config file.
- `anchorDevtoolsPlugin({ anchor, maxEvents })` is a TanStack Devtools plugin, with the id `anchor` and the name `Anchor`, that renders the inspector in its own pane without the launcher, docking or resizing and follows the shell's theme. The main entry's plugin is for `TanStackDevtoolsCore` in any framework, and the one under `./react` for `@tanstack/react-devtools`. Closing the pane unmounts the inspector, and the rows it recorded are still there when the pane opens again.
- `AnchorDevtoolsPanel` mounts the inspector into an element of your own and fills it, with no launcher, close button, docking or resizing. `mount(element, { theme })` takes `"light"`, `"dark"` or no theme to follow the system; mounting into the same element again only applies the theme, and another element moves the panel there. It takes `anchor` and `maxEvents`, has `unmount()`, `setAnchor(anchor)` and `setMaxEvents(count)`, and keeps the principal hidden until Show values is on, as the floating inspector does. The `AnchorDevtoolsPanelOptions` and `AnchorDevtoolsTheme` types are exported.
- `./react` adds an `AnchorDevtoolsPanel` component, typed by `AnchorDevtoolsPanelProps`, that reads the Anchor from its provider, takes `maxEvents` and `theme`, and renders an empty element on the server.
- A plugin created again for the same Anchor, as TanStack Devtools does on every render or configuration change, reuses that Anchor's panel and rows, so each inspected Anchor has one panel. A plugin for another Anchor rendered into the same pane replaces the inspector there instead of mounting a second one.

## @priemskiyyy/anchor-devtools 0.1.0 - 2026-10-30

- First release. A framework-independent inspector in a shadow root: the lifecycle, the adapter, the session's status, key and generation, the operations in flight, and a searchable, filterable timeline with pause and clear. The principal stays hidden until values are shown, and nothing in it ever carries a token, the user's data or a provider error.
- It reads `anchor.diagnostics` and nothing else, subscribes only while mounted, and creates no provider demand.
- Wrappers under `./react`, `./vue`, `./solid` and `./svelte` that read the Anchor from their provider and render an empty host on the server.
- Requires `@priemskiyyy/anchor` 0.1, and Svelte 5.29 where the Svelte wrapper is used.

## @priemskiyyy/anchor-browser 0.2.0 - 2026-12-29

- `crossTab()` tells the other tabs when this one finds a session at its start, such as after a login page, so a tab that shows nobody follows a first login. Each page that opens signed in makes every other open tab read once.
- `crossTab()` tells the other tabs of a sign-out that lands late, which may have signed out somebody who came back in one of them. It needs an `@priemskiyyy/anchor` whose hints hear it; with an older one everything else works as before.

## @priemskiyyy/anchor-browser 0.1.1 - 2026-12-14

- No code changes. The version moves with the rest of the line.

## @priemskiyyy/anchor-browser 0.1.0 - 2026-10-30

- First release. `visibility()`, `online()` and `crossTab({ name })` hints: read the session again when the page becomes visible, when the browser comes back online, or when another tab's session changes status or key. A cross-tab message carries no token, key or state.
- Requires `@priemskiyyy/anchor` 0.1.

## @priemskiyyy/anchor-react-native 0.1.1 - 2026-12-14

- No code changes. The version moves with the rest of the line.

## @priemskiyyy/anchor-react-native 0.1.0 - 2026-10-30

- First release. `appState({ sdk: AppState })` reads the session again each time the app returns to the foreground.
- Requires `@priemskiyyy/anchor` 0.1.

## @priemskiyyy/anchor-server 0.1.1 - 2026-12-14

- Ships the `server-sessions` agent skill. `npx @tanstack/intent@latest install` adds guidance to load it to an agent config file.

## @priemskiyyy/anchor-server 0.1.0 - 2026-10-30

- First release. `getRequestSession(request, { adapter })` reads one request's session through a server adapter, with the headers the provider wants set on the response, kept even when the read fails, and nothing shared between requests. `getSessionHydration(state, { select })` answers what of it may go on the page, never a token, a cookie, SDK state or a provider error.
- `testServerSessionAdapter` under `./testing`, the conformance suite every server adapter passes.
- Requires `@priemskiyyy/anchor` 0.1.

## @priemskiyyy/anchor-firebase 0.2.0 - 2026-12-29

- A `user` mapper that throws for the next person no longer leaves the one before on the screen: the session is `unavailable`. For the same person the last session stays. With a core from before this change, the last session stays in both cases.
- A `user` mapper that throws is no longer an unhandled rejection.

## @priemskiyyy/anchor-firebase 0.1.1 - 2026-12-14

- Ships the `firebase-adapter` agent skill. `npx @tanstack/intent@latest install` adds guidance to load it to an agent config file.

## @priemskiyyy/anchor-firebase 0.1.0 - 2026-10-30

- First release, for the Firebase JS SDK's modular Auth. `onIdTokenChanged` pushes, the first read waits for `authStateReady()`, `idToken()` mints the user's ID token, and ending signs out of this app only.
- Requires `@priemskiyyy/anchor` 0.1.

## @priemskiyyy/anchor-firebase-react-native 0.2.0 - 2026-12-29

- A `user` mapper that throws for the next person no longer leaves the one before on the screen: the session is `unavailable`. For the same person the last session stays. With a core from before this change, the last session stays in both cases.
- Ending a session no longer signs out somebody who signed in while the adapter asked the native SDK whose token it holds.

## @priemskiyyy/anchor-firebase-react-native 0.1.1 - 2026-12-14

- No code changes. The version moves with the rest of the line.

## @priemskiyyy/anchor-firebase-react-native 0.1.0 - 2026-10-30

- First release, for React Native Firebase 26's modular Auth. `onIdTokenChanged` pushes, the first read waits for `authStateReady()`, and `idToken()` answers a token only when the claims the native SDK decoded from it name the session's user, since the native SDK mints for whichever user it holds.
- Ending signs this app out on this device only, and signs nobody out when the native SDK holds another user.
- Requires `@priemskiyyy/anchor` 0.1.

## @priemskiyyy/anchor-supabase 0.2.0 - 2026-12-29

- Changed answer: `session.end()` no longer rejects when Supabase cannot be reached or refuses the sign-out, because supabase-js has already cleared the session on the device. It answers `{ local: "completed", remote: "unknown", navigation: null }`. It still rejects with `END_FAILED` when supabase-js holds the session afterwards or cannot say.
- A session that supabase-js answers after the timeout is shown when it comes, unless something newer happened. The state stayed `unavailable` until the next event or `sync()` before.
- A `user` mapper that throws for the next person no longer leaves the one before on the screen: the session is `unavailable`. For the same person the last session stays. With a core from before this change, the last session stays in both cases.
- A `user` mapper that throws no longer fails the application's own sign-in, and no refreshed token is lost by it.

## @priemskiyyy/anchor-supabase 0.1.1 - 2026-12-14

- Ships the `supabase-adapter` agent skill. `npx @tanstack/intent@latest install` adds guidance to load it to an agent config file.

## @priemskiyyy/anchor-supabase 0.1.0 - 2026-10-30

- First release, for supabase-js 2.27 and later, the first to require a client whose sign-out takes a scope. `onAuthStateChange` pushes, `accessToken()` mints the session's access token, refreshed only for the session's own user, and ending uses the `local` sign-out scope, never Supabase's `global` default.
- Requires `@priemskiyyy/anchor` 0.1.

## @priemskiyyy/anchor-auth0 0.2.0 - 2026-12-29

- A `user` mapper that throws for the next person no longer leaves the one before on the screen: the session is `unavailable`. For the same person the last session stays. With a core from before this change, the last session stays in both cases.
- Somebody whom auth0-spa-js signed out by itself, such as a blocked user, is signed out in Anchor too.
- A sign-out is not undone in the client by a request that was still under way.
- Another impersonator of the same user is another session, with a key of its own.

## @priemskiyyy/anchor-auth0 0.1.1 - 2026-12-14

- Ships the `auth0-adapter` agent skill. `npx @tanstack/intent@latest install` adds guidance to load it to an agent config file.

## @priemskiyyy/anchor-auth0 0.1.0 - 2026-10-30

- First release, for auth0-spa-js 2.4 and later, the first to answer a token's type. The cached ID token is the session, `accessToken({ audience, scope })` mints through `getTokenSilently`, a login Auth0 requires is `INTERACTION_REQUIRED`, a token the silent iframe minted for a login made in another tab meanwhile rejects with `SESSION_CHANGED`, and ending clears the client and hands back Auth0's logout page as `navigation`.
- Requires `@priemskiyyy/anchor` 0.1.

## @priemskiyyy/anchor-auth0-react-native 0.2.0 - 2026-12-29

- A `user` mapper that throws for the next person no longer leaves the one before on the screen: the session is `unavailable`. For the same person the last session stays. With a core from before this change, the last session stays in both cases.
- `session.end()` answers `local: "unknown"` when the keychain refused to forget the login. It answered `completed`.
- An API token that is exchanged during a sign-out does not stay on the device.
- Another impersonator of the same user is another session, with a key of its own.

## @priemskiyyy/anchor-auth0-react-native 0.1.1 - 2026-12-14

- No code changes. The version moves with the rest of the line.

## @priemskiyyy/anchor-auth0-react-native 0.1.0 - 2026-10-30

- First release, for react-native-auth0 5.8 and later. The credentials manager's stored login is the session, read again on `anchor.sync()` because react-native-auth0 emits no events, and a renewal Auth0 refuses is `INTERACTION_REQUIRED`.
- `accessToken()` answers the login's access token, and `accessToken({ audience, scope })` one API's through `getApiCredentials`. That cache names no user, so a login's first mint for each audience clears it, and exchanges run one at a time: another login's cached API token is never answered.
- Ending clears each declared audience's API credentials and the login on the device, and answers Auth0's own session as `unknown`.
- Requires `@priemskiyyy/anchor` 0.1.

## @priemskiyyy/anchor-better-auth 0.2.0 - 2026-12-29

- A `user` mapper that throws for the next person no longer leaves the one before on the screen: the session is `unavailable`. For the same person the last session stays. With a core from before this change, the last session stays in both cases.
- An ended session is not answered again while the client cannot fetch or a fetch from before still runs.
- A `user` mapper that throws no longer becomes the application's own session error.
- An aborted read lets go of its listener.

## @priemskiyyy/anchor-better-auth 0.1.1 - 2026-10-30

- `sessionToken()` is an opt-in token profile: `session.getToken("api")` mints the held session's token as a `Bearer` session token for a backend behind Better Auth's `bearer()` plugin, refusing another session with `SESSION_CHANGED` and a server that sends no token with `UNSUPPORTED`; `forceRefresh` refreshes the session atom first.
- `confirmation: { timeout }` answers a session the client holds while its fetch is in flight, such as the Expo plugin's cached one, once the server has not confirmed it within the timeout, instead of waiting for the server however long it takes. Only a settled fetch ever answers no session.
- Ending waits at most two seconds for the session atom to refresh and then signs out against the session the atom held, so a slow network never holds up a sign-out.

## @priemskiyyy/anchor-better-auth 0.1.0 - 2026-10-30

- First release, for better-auth 1.6 and later, the first to keep the session its atom holds through a failed fetch, over the Better Auth client of every framework, and on React Native with `@better-auth/expo`. The session atom behind `useSession` pushes every settled change and serves every read, so an offline start on React Native answers the Expo plugin's cached session, and an offline ending clears the session on the device.
- Requires `@priemskiyyy/anchor` 0.1.

## @priemskiyyy/anchor-better-auth-node 0.1.1 - 2026-12-14

- No code changes. The version moves with the rest of the line.

## @priemskiyyy/anchor-better-auth-node 0.1.0 - 2026-10-30

- First release. `betterAuth({ sdk: auth })` reads one request through the server's `auth.api.getSession` for `getRequestSession` from `@priemskiyyy/anchor-server`, passing Better Auth's response headers on, the cookie deletions of a 401 included, and maps a session exactly as `@priemskiyyy/anchor-better-auth` does.
- Requires `@priemskiyyy/anchor` 0.1, `@priemskiyyy/anchor-server` 0.1 and better-auth 1.6 or later.

## @priemskiyyy/anchor-supabase-node 0.1.1 - 2026-12-14

- No code changes. The version moves with the rest of the line.

## @priemskiyyy/anchor-supabase-node 0.1.0 - 2026-10-30

- First release. `supabase({ sdk: (cookies) => createServerClient(url, key, { cookies }) })` reads one request through a `@supabase/ssr` server client created over its cookies for `getRequestSession` from `@priemskiyyy/anchor-server`, verifies the session with Supabase Auth through `auth.getUser()`, never `getSession()` alone, and maps it exactly as `@priemskiyyy/anchor-supabase` does.
- The cookies Supabase refreshes or deletes, with its cache headers, reach the response, even when the read fails after a refresh rotated them. Supabase Auth refusing the session's token, user or refresh token is `signed-out`; a network failure, a `5xx` or a rate limit is `unavailable`.
- Requires `@priemskiyyy/anchor` 0.1 and `@priemskiyyy/anchor-server` 0.1.

## @priemskiyyy/anchor-firebase-node 0.1.1 - 2026-12-14

- No code changes. The version moves with the rest of the line.

## @priemskiyyy/anchor-firebase-node 0.1.0 - 2026-10-30

- First release. `firebase({ sdk: getAuth(app) })` reads one request for `getRequestSession` from `@priemskiyyy/anchor-server` by its bearer ID token or else its session cookie, `__session` unless `cookie` names another, through firebase-admin's `verifyIdToken()` and `verifySessionCookie()`, with `checkRevoked` passed on, and maps the verified claims as `@priemskiyyy/anchor-firebase` maps the same user.
- An expired, revoked, malformed, forged or foreign credential, and a disabled or deleted user, is `signed-out`; a failure to fetch Google's public keys, which firebase-admin reports under the same code as a forged credential, is `unavailable`.
- Requires `@priemskiyyy/anchor` 0.1 and `@priemskiyyy/anchor-server` 0.1.

## @priemskiyyy/anchor-clerk-node 0.1.1 - 2026-12-14

- No code changes. The version moves with the rest of the line.

## @priemskiyyy/anchor-clerk-node 0.1.0 - 2026-10-30

- First release. `clerk({ sdk: clerkClient })` reads one request, its URL, method and headers, through `@clerk/backend`'s `authenticateRequest()` for `getRequestSession` from `@priemskiyyy/anchor-server`, fetches its user from the Backend API, and maps its organization, actor and pending status as `@priemskiyyy/anchor-clerk` does.
- Clerk's response headers reach the response in every case. A handshake Clerk needs is `unavailable` with `INTERACTION_REQUIRED`, its redirect in the headers; a signed-out answer Clerk gives only because it could not verify the token is `unavailable`, never `signed-out`.
- Requires `@priemskiyyy/anchor` 0.1 and `@priemskiyyy/anchor-server` 0.1.

## @priemskiyyy/anchor-workos-node 0.1.1 - 2026-12-14

- No code changes. The version moves with the rest of the line.

## @priemskiyyy/anchor-workos-node 0.1.0 - 2026-10-30

- First release. `workos({ sdk: workos, cookiePassword })` reads one request's sealed session cookie, `wos-session` unless `cookie` names another, through `@workos-inc/node`'s `loadSealedSession()` for `getRequestSession` from `@priemskiyyy/anchor-server`, and maps it as `@priemskiyyy/anchor-workos` maps the same user.
- An expired session is refreshed and its newly sealed cookie reaches the response, even when the read fails after the refresh; a refresh WorkOS refuses for good is `signed-out` and deletes the cookie, and one that may pass is `unavailable`.
- Requires `@priemskiyyy/anchor` 0.1 and `@priemskiyyy/anchor-server` 0.1.

## @priemskiyyy/anchor-oidc 0.2.0 - 2026-12-29

- A `user` mapper that throws for the next person no longer leaves the one before on the screen: the session is `unavailable`. For the same person the last session stays. With a core from before this change, the last session stays in both cases.
- Nobody is signed in again after their sign-out by a renewal that was still under way.
- Two requests for a token spend one refresh token once, also when the first caller stopped waiting.

## @priemskiyyy/anchor-oidc 0.1.1 - 2026-12-14

- No code changes. The version moves with the rest of the line.

## @priemskiyyy/anchor-oidc 0.1.0 - 2026-10-30

- First release, for oidc-client-ts 3, over the `UserManager` you configure for any OpenID Connect provider. `userLoaded` and `userUnloaded` push, and `userSignedOut` asks for a read, because the session monitor also raises it when its check merely fails.
- `accessToken()` renews through `signinSilent()` when forced or expired, and the renewed user must still be the session's issuer, subject and context. A login the provider requires is `INTERACTION_REQUIRED`.
- Ending removes the user and hands back the provider's end-session page as `navigation`, built from its discovery document.
- Requires `@priemskiyyy/anchor` 0.1.

## @priemskiyyy/anchor-keycloak 0.2.0 - 2026-12-29

- A `user` mapper that throws for the next person no longer leaves the one before on the screen: the session is `unavailable`. For the same person the last session stays. With a core from before this change, the last session stays in both cases.
- Nobody is signed in again after their sign-out by a refresh that was still under way.
- An offline start whose tokens were kept is signed in by the next read. It never recovered.
- The session is not `signed-out` for a moment while `init()` replaces stale tokens.

## @priemskiyyy/anchor-keycloak 0.1.1 - 2026-12-14

- No code changes. The version moves with the rest of the line.

## @priemskiyyy/anchor-keycloak 0.1.0 - 2026-10-30

- First release, for keycloak-js 26. The callbacks you assigned stay chained, with Anchor's first, and are restored on dispose. `initialized` takes the promise `init()` returned, so an Anchor started while `init()` runs is never signed out early; once `init()` was called, it is required.
- `accessToken()` refreshes through `updateToken()`, forced with `-1`. Ending clears the tokens and hands back Keycloak's logout page, and never calls `logout()`, which navigates.
- Requires `@priemskiyyy/anchor` 0.1.

## @priemskiyyy/anchor-okta 0.2.0 - 2026-12-29

- A `user` mapper that throws for the next person no longer leaves the one before on the screen: the session is `unavailable`. For the same person the last session stays. With a core from before this change, the last session stays in both cases.
- A `transformAuthState` that fails no longer asks for the next read without end.
- A session whose tokens expired offline is signed in again by the next read. Reads, tokens and endings used to fail for ever.
- A `transformAuthState` that refuses the user signs them out although a refresh token is held.
- A sign-out revokes the refresh token that a renewal brought while it ran.

## @priemskiyyy/anchor-okta 0.1.1 - 2026-12-14

- No code changes. The version moves with the rest of the line.

## @priemskiyyy/anchor-okta 0.1.0 - 2026-10-30

- First release, for okta-auth-js 8. The auth state manager pushes, a read follows Okta's own `updateAuthState()`, and `accessToken()` mints from the token manager, renewed when forced. A renewal that failed on the way, offline for one, leaves Okta's refresh token and so the session; only one Okta refused as invalid signs it out.
- Ending revokes the refresh and access tokens, clears them only while they still belong to the session, and hands back Okta's sign-out page.
- Requires `@priemskiyyy/anchor` 0.1.

## @priemskiyyy/anchor-clerk 0.2.0 - 2026-12-29

- A `user` mapper that throws for the next person no longer leaves the one before on the screen: the session is `unavailable`. For the same person the last session stays. With a core from before this change, the last session stays in both cases.
- A sign-out that failed can be tried again. The second one waited until the timeout.

## @priemskiyyy/anchor-clerk 0.1.1 - 2026-12-14

- Ships the `clerk-adapter` agent skill. `npx @tanstack/intent@latest install` adds guidance to load it to an agent config file.

## @priemskiyyy/anchor-clerk 0.1.0 - 2026-10-30

- First release, for clerk-js 6 and Clerk Expo, which runs it. The listener pushes, every read, token and ending waits for `loaded`, a `pending` session is `action-required` with its task as the action, and the organization and the actor are in the context.
- `sessionToken({ template })` mints `session.getToken({ template, skipCache })` for the session's id and user only. Ending signs out exactly that session and answers what clerk-js proved, `remote: "unknown"` when it could not reach Clerk.
- Requires `@priemskiyyy/anchor` 0.1.

## @priemskiyyy/anchor-workos 0.2.0 - 2026-12-29

- A `user` mapper that throws for the next person no longer leaves the one before on the screen: the session is `unavailable`. For the same person the last session stays. With a core from before this change, the last session stays in both cases.
- The person is signed out on the screen at once, also while the server of AuthKit does not answer.
- Nobody is signed in again after their sign-out by a refresh that was still under way.

## @priemskiyyy/anchor-workos 0.1.1 - 2026-12-14

- No code changes. The version moves with the rest of the line.

## @priemskiyyy/anchor-workos 0.1.0 - 2026-10-30

- First release, for authkit-js 0.20.2 and later, the first to keep its session through a transient refresh failure. `workosRefreshes()` relays the callbacks AuthKit accepts only in `createClient()`, and each refresh asks Anchor for a read. The organization is in the context, so another organization is a new session.
- `accessToken()` mints `getAccessToken()` for the session's user. Ending signs out without navigating and answers local completed, remote unknown.
- Requires `@priemskiyyy/anchor` 0.1.

## @priemskiyyy/anchor-authjs 0.2.0 - 2026-12-29

- A `user` mapper that throws for the next person no longer leaves the one before on the screen: the session is `unavailable`. For the same person the last session stays. With a core from before this change, the last session stays in both cases.
- A `session` callback that answers a session without a user makes the session `unavailable`, with an error that says why. It was `signed-out` without evidence.

## @priemskiyyy/anchor-authjs 0.1.1 - 2026-12-14

- No code changes. The version moves with the rest of the line.

## @priemskiyyy/anchor-authjs 0.1.0 - 2026-10-30

- First release, for next-auth 4's client. Reads ask `{basePath}/session` itself, so a failed request is never taken for a sign-out, and another tab's change arrives through next-auth's broadcast. A session without the user id your session callback adds is refused.
- Ending signs out without a redirect and reads the session again, so a sign-out the server refused rejects with `END_FAILED`.
- Requires `@priemskiyyy/anchor` 0.1.

## @priemskiyyy/anchor-msal 0.2.0 - 2026-12-29

- **Changed answer for Azure AD B2C:** `principal.tenant` is `null`. It was the name of the policy, such as `B2C_1_signin`, because MSAL puts that into `tenantId` when an ID token names no tenant. What an application stored under the principal with the policy as its tenant is found under `null` from now on, so read the old key once if you need it. The user's `tenantId` stays what MSAL says, and tenants of Microsoft Entra ID do not change.
- A `user` mapper that throws for the next person no longer leaves the one before on the screen: the session is `unavailable`. For the same person the last session stays. With a core from before this change, the last session stays in both cases.
- A guest gets a token of their own tenant after the cached one expired. It was one of the home tenant.
- A login that was cancelled no longer keeps later ones out.
- `forceRefresh` brings a new token also while a plain request runs.

## @priemskiyyy/anchor-msal 0.1.1 - 2026-12-14

- No code changes. The version moves with the rest of the line.

## @priemskiyyy/anchor-msal 0.1.0 - 2026-10-30

- First release, for msal-browser 5, and `@azure/msal-react`, which uses the same client. The active account you chose with `setActiveAccount()` is the session, named by MSAL's own account key, with the ID token's `sid` as its context. MSAL's events ask for a read, and `initialized` takes the promise `initialize()` returned.
- `accessToken({ scopes })` mints through `acquireTokenSilent` for exactly the session's account, and MSAL's `InteractionRequiredAuthError` is `INTERACTION_REQUIRED`.
- Ending clears that account alone from MSAL's cache, without navigating, and answers the Microsoft Entra session as `unknown`: msal-browser 5 lets only its configuration capture the logout page, so call `logoutRedirect()` to end that too.
- Requires `@priemskiyyy/anchor` 0.1.

## @priemskiyyy/anchor-amplify 0.2.0 - 2026-12-29

- Changed answer: `session.end()` no longer rejects when Amplify throws after it has cleared this device, for a logout page it may not open or for credentials it could not clear. It answers `{ local: "completed", remote: "unknown", navigation: null }`. A sign-out that throws with the tokens still there rejects with `END_FAILED`, as before.
- The documentation says that an expired session cannot be ended offline, and what to call instead.
- A `user` mapper that throws for the next person no longer leaves the one before on the screen: the session is `unavailable`. For the same person the last session stays. With a core from before this change, the last session stays in both cases.
- A failed read no longer asks for the next one without end, as it did offline with an expired session.

## @priemskiyyy/anchor-better-auth-node 0.2.0 - 2026-12-29

- Nothing changes in what it does. It needs `@priemskiyyy/anchor` 0.2 now, like the others.

## @priemskiyyy/anchor-clerk-node 0.2.0 - 2026-12-29

- Nothing changes in what it does. It needs `@priemskiyyy/anchor` 0.2 now, like the others.

## @priemskiyyy/anchor-firebase-node 0.2.0 - 2026-12-29

- Nothing changes in what it does. It needs `@priemskiyyy/anchor` 0.2 now, like the others.

## @priemskiyyy/anchor-http 0.2.0 - 2026-12-29

- Nothing changes in what it does. It needs `@priemskiyyy/anchor` 0.2 now, like the others.

## @priemskiyyy/anchor-workos-node 0.2.0 - 2026-12-29

- Nothing changes in what it does. It needs `@priemskiyyy/anchor` 0.2 now, like the others.

## @priemskiyyy/anchor-react-native 0.2.0 - 2026-12-29

- Nothing changes in what it does. It needs `@priemskiyyy/anchor` 0.2 now, like the others.

## @priemskiyyy/anchor-react 0.2.0 - 2026-12-29

- Nothing changes in what it does. It needs `@priemskiyyy/anchor` 0.2 now, like the others.

## @priemskiyyy/anchor-server 0.2.0 - 2026-12-29

- Nothing changes in what it does. It needs `@priemskiyyy/anchor` 0.2 now, like the others.

## @priemskiyyy/anchor-svelte 0.2.0 - 2026-12-29

- Nothing changes in what it does. It needs `@priemskiyyy/anchor` 0.2 now, like the others.

## @priemskiyyy/anchor-amplify 0.1.1 - 2026-12-14

- No code changes. The version moves with the rest of the line.

## @priemskiyyy/anchor-amplify 0.1.0 - 2026-10-30

- First release, for aws-amplify 6.15.8 and later, the first to keep its tokens through a refresh error that is no refusal, over Amplify v6's Auth functions and Hub, on the web and on React Native. `getCurrentUser()` names the session, the ID token's `origin_jti` fingerprints the sign-in, every Hub auth event asks for a read, and Amplify's `signedOut` is signed out at once. An Amplify without a user pool is `unavailable`, never signed out.
- `accessToken()` and `idToken()` mint through `fetchAuthSession()` for the session's user only.
- Ending signs this device out with `signOut({ global: false })` and answers `local: "unknown"` when Amplify never said `signedOut`, as when a React Native user closes the hosted UI's logout page.
- Requires `@priemskiyyy/anchor` 0.1.

## @priemskiyyy/anchor-http 0.1.1 - 2026-12-14

- Ships the `http-adapter` agent skill. `npx @tanstack/intent@latest install` adds guidance to load it to an agent config file.

## @priemskiyyy/anchor-http 0.1.0 - 2026-10-30

- First release. Your own backend as the session provider through your own client: `read`, one function per token profile and `end`, each bound to the session that asked: a token minted for another subject, or for another tenant or context when the minter names them, rejects with `SESSION_CHANGED`.
- Requires `@priemskiyyy/anchor` 0.1.
