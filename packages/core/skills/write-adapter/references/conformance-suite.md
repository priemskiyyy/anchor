# What the conformance suite checks

`testSessionAdapter` from `@priemskiyyy/anchor/testing` registers one `describe` block. Through a real Anchor, it checks that:

- the adapter names itself, and creating it installs no listener;
- `native` is the fixture's SDK;
- an initial signed-out state and an initial signed-in state resolve;
- later sign-ins and sign-outs are observed: by push when `observes` is `true`, and by `sync()` always;
- every answer is within the contract;
- each declared profile mints for the current session;
- the adapter refuses to mint for a session its SDK no longer holds;
- ending a replaced session signs nobody out;
- ending completes locally, or says it cannot tell;
- `dispose()` removes every listener.

A fixture that declares profiles must provide `switchSilently`, or the suite fails.

The suite cannot prove refresh, persistence, remote revocation or event ordering. Test those against your fake and, where it runs in Node or jsdom, against the real SDK.
