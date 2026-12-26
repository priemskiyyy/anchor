# Our cashiers sign in with Gatekeeper

We use `@priemskiyyy/anchor` for sessions. The cashiers of the till app sign in with Gatekeeper, and its client is `src/gatekeeper.ts`. Nothing connects the two yet. Several cashiers share one till during a day, and one cashier can work in several shops.

## 1. `src/fromGatekeeper.ts`

Export `fromGatekeeper({ client })`, an Anchor adapter for Gatekeeper. Its name is `gatekeeper`, and it has one token profile, `api`, which is the token of Gatekeeper. The authority is `https://gatekeeper.example.com`.

- The user of a session is `{ id, name, shop }`.
- When Gatekeeper says that something changed, the session follows.
- `session.end()` signs the cashier out at Gatekeeper.
- After `anchor.dispose()`, nothing of the adapter is left at the client. The client belongs to the app, and goes on.

## 2. `src/createSession.ts`

Export `createSession({ client })`. It returns an `Anchor` over that adapter that is not started yet.

`npm run check` has to be green. Write tests for what you build. Do not use `any`, casts or `!`.
