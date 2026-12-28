import {
  ACTIONS,
  listActions,
  MOMENTS,
  playInside,
} from "src/laws/reentry.fixture";
import type { Action } from "src/laws/reentry.fixture";
import { expect, test } from "vitest";

/*
 * Every short order of actions, with one more from inside of each callback in which somebody else's
 * code runs: a listener that signs out, an SDK that reports while it is asked, a hint that disposes.
 *
 * Nothing here is computed the way Anchor does it. It is looked at from outside: a token names who asked
 * for it, a key belongs to one person, nobody hears an older state after a newer one, each call ends,
 * what the provider holds is what is shown once Anchor could know it, and what was opened is closed.
 *
 * ANCHOR_INSIDE says how long the orders are. Each step more takes sixteen times longer.
 */
const LENGTH = Number(process.env.ANCHOR_INSIDE ?? "1");

const BEGINNINGS: Action[][] = [
  ["start"],
  ["start", "read works"],
  ["start", "read works", "token"],
  ["start", "read works", "token", "end", "sync"],
  ["start", "read works", "end", "all leave"],
];

test.for(MOMENTS)(
  "every order holds, with one more action inside of: %s",
  { timeout: 1_800_000 },
  async (at) => {
    const wrong = new Map<string, string>();
    let reached = 0;

    for (const beginning of BEGINNINGS) {
      for (const order of listActions(LENGTH)) {
        const steps = [...beginning, ...order];

        for (const then of at === "nowhere" ? ACTIONS.slice(0, 1) : ACTIONS) {
          // Some callbacks run many times in one story, and the later ones are other places in the code.
          for (const skip of at === "nowhere" ? [0] : [0, 1, 2, 3]) {
            const { problems, isSprung } = await playInside(steps, {
              at,
              then,
              skip,
            });

            for (const problem of problems) {
              if (wrong.has(problem)) {
                continue;
              }

              wrong.set(
                problem,
                `${steps.join(", ")}, with ${then} inside of ${at}, number ${skip}`,
              );
            }

            reached += Number(isSprung);
          }
        }
      }
    }

    expect(Object.fromEntries(wrong)).toEqual({});

    // A callback that nothing reaches would make all of this empty.
    if (at === "nowhere") {
      return;
    }

    expect(reached).toBeGreaterThan(0);
  },
);
