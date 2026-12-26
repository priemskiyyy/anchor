# Agent guide

Anchor is one typed, reactive, race-safe view of the current session over one
provider adapter. Its siblings are Trace, Silo and Simulcast, and it follows
their conventions. Before changing code, read `CONTRIBUTING.md` for layout,
style and the adapter rules, `docs/race-conditions.md` for the commit rule and
the invariants, `docs/internals/architecture.md` for the owners, and the tests
beside the file you touch. Where this file and `CONTRIBUTING.md` differ,
`CONTRIBUTING.md` wins.

- The model: one `Anchor` per application over one adapter. The core owns the
  order of observations, the session's key, its token requests, its ending,
  deadlines and diagnostics. An adapter translates one provider SDK and nothing
  more. The core never branches on an adapter name.
- The promises about people come first. Work accepted for one session never
  touches another one: not a token, not a sign-out. Nobody is `signed-out`
  because a server could not be reached, and nobody stays signed in on the
  screen after a sign-out. A key changes exactly when the security context
  does. Nobody hears an older state after a newer one.
- Ask of every fix who gets a worse answer now: after a restart, on an offline
  start with a stored session, while the network drops during a refresh, when
  the same person signs in twice, when the provider's sign-out fails, and when
  a listener calls `sync()` or `end()` at every failure. Count the requests.
- The application owns its SDK. It is injected and typed structurally, so an
  adapter package imports no provider SDK. A fake is modelled on a named
  version of its SDK: read that source in `node_modules` before you change
  either.
- Anchor never throws into the host application at runtime. Only
  misconfiguration throws, and `CONTRIBUTING.md` lists every case.
- A public name, type or answer changes only when the owner says so, also to
  fix a bug. Write the question down, with what you recommend.
- Style: `CONTRIBUTING.md` has the rules, and ESLint enforces what it can. No
  inline comment can switch a rule off. The ones that are easy to miss: no
  `as`, no `readonly`, no `switch`, no logical assignment, no generic guard
  helpers, no `if` that wraps the work at the end of a function, one arrow
  function per file, handlers named `handle*`, `src/...` imports, and comments
  only for what the code cannot say.
- A new test is watched failing before it is trusted. When the implementation
  came first, break it on purpose and confirm the test goes red. A mistake
  worth remembering goes into `scripts/mutants.mjs`.
- `docs/verification.md` says what never ran. Move a line from there only when
  it really ran, and never call a fake or a simulator a device.
- Never put a real token, key or address into a test, a log or a commit. Tests
  make their own.
- Use plain punctuation and no em dashes in code, comments, prose and commit
  messages.
- Verify with `pnpm check`. Do not commit, push or publish unless asked, and
  never add an agent attribution trailer or footer anywhere.
