import { foldStory, TIMEOUT } from "src/laws/truth/foldStory";
import type { Step } from "src/laws/types/Step";

const STEPS: Step[] = [
  { op: "push", who: "ada" },
  { op: "push", who: "ada blocked" },
  { op: "push", who: "org" },
  { op: "push", who: "bob" },
  { op: "push", who: "bob unreadable" },
  { op: "push", who: "nobody" },
  { op: "change", who: "ada" },
  { op: "change", who: "bob" },
  { op: "change", who: "nobody" },
  { op: "invalidate" },
  { op: "sync" },
  { op: "read", how: "now" },
  { op: "read", how: "then" },
  { op: "read", how: "fails" },
  { op: "token", of: "current" },
  { op: "minted", how: "works" },
  { op: "end", of: "current" },
  { op: "ended", how: "works" },
  { op: "ended", how: "fails" },
  { op: "wait", ms: TIMEOUT },
  { op: "dispose" },
];

const describeEnd = (steps: Step[]) => JSON.stringify(foldStory(steps).at(-1));

/** What changes nothing is no step, or most stories would be the same one. */
const doesSomething = (steps: Step[], next: Step) => {
  const last = steps.at(-1);

  if (next.op === "change") {
    return last?.op !== "change" && last?.op !== "push";
  }

  // That it waits behind a running read cannot be seen yet.
  if (next.op === "invalidate") {
    return last?.op !== "invalidate";
  }

  // That something older brings nobody any more cannot be seen yet.
  if (next.op === "push" && next.who === "bob unreadable") {
    return last?.op !== "push" || last.who !== next.who;
  }

  // Who was there then is who is there now.
  if (next.op === "read" && next.how === "then") {
    return steps.some(({ op }) => op === "change" || op === "push");
  }

  return describeEnd(steps) !== describeEnd([...steps, next]);
};

/** Every order of so many steps after the given ones, in which each step does something. */
export function* listOrders(
  steps: Step[],
  length: number,
): Generator<Step[], void, undefined> {
  if (length === 0) {
    yield steps;

    return;
  }

  let count = 0;

  for (const next of STEPS) {
    if (!doesSomething(steps, next)) {
      continue;
    }

    count += 1;
    yield* listOrders([...steps, next], length - 1);
  }

  // After the end nothing happens any more, and the story counts as it is.
  if (count !== 0) {
    return;
  }

  yield steps;
}
