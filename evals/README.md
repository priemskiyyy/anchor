# Do the skills help?

`run.mjs` gives an agent that has never seen this repository a small app and one ticket, with the skills of the package or without them. Tests that the agent does not see grade the work. `pnpm test:evals` proves that the ticket can be solved and that the app does not solve it by itself. The runs with agents are made by hand.

`gatekeeper` asks for an adapter over an SDK that hides its failures: a refresh and a sign-out that failed only log, and a token is minted for whoever has the till now. The ticket says that several cashiers share a till and that one cashier works in several shops, and not what follows from it. Published adapters had each of these mistakes.

## What came out

One round with a small model, two runs with the skills and two without.

| Ticket       | With the skills | Without them  |
| ------------ | --------------- | ------------- |
| `gatekeeper` | 8 of 8, twice   | 8 of 8, twice |

**It shows nothing about the skills.** Everybody solved it. The package brings its types, their JSDoc and `testSessionAdapter`, and each of the four ran that suite, which refuses most of the mistakes that this ticket hoped for. A ticket that tells the two groups apart needs what the suite cannot see: a refresh that ends after the sign-out, or an event that a read causes itself.

- The runs with the skills cost 148,000 and 173,000 tokens. The runs without them cost 129,000 and 152,000.
- The agents were started from a session inside of this repository, whose `AGENTS.md` may have been in front of them. These runs are not as clean as an agent on another machine.
