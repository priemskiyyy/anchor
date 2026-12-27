import { differs, oracleProperty, pass } from "@tanstack/oracles";
import type { Observation } from "@tanstack/oracles";
import fc from "fast-check";
import { playStory } from "src/laws/playStory";
import { foldStory, TIMEOUT } from "src/laws/truth/foldStory";
import type { Moment } from "src/laws/types/Moment";
import type { Step, Who } from "src/laws/types/Step";
import { afterEach, beforeEach, vi } from "vitest";

/*
 * Who is signed in, and what belongs to them.
 *
 *   read                                // -> ada, whom the provider held at the start
 *   ..., push bob, minted               // -> bob, and the token that ada asked for is nobody's
 *   push nobody, read (then)            // -> signed out: the read is older than the push
 *   ..., end, ended                     // -> signed out at once, without asking the provider
 *   ..., read fails                     // -> ada still, and `sync` hears READ_FAILED
 *   read fails                          // -> unavailable, and never signed out
 *   ..., push bob, whom nobody can read // -> unavailable, and ada is not shown any more
 *
 * How the oracle knows: `foldStory` keeps the list of what the provider said, and the newest one is
 * the session. It is compared after each step, so a wrong moment is found and not only a wrong end.
 *
 * Not here: calls from inside of callbacks (orders.test.ts), and three tabs (tabs.tear.ts of the browser
 * package).
 */
const LAWS = {
  state:
    "The newest thing that the provider said is the session, who cannot be reached is not signed out, and nobody is shown while the provider holds somebody else",
  heard: "A listener hears each state once, and no older one after a newer one",
  calls:
    "Work for one session ends with it, and nobody gets a token or a sign-out of somebody else",
  asked:
    "One read runs and one waits, and the provider hears what nobody needs any more",
};

const HISTORY_LENGTH = 24;

const whoArbitrary = fc.constantFrom<Who[]>(
  "ada",
  "ada",
  "ada renamed",
  "ada blocked",
  "org",
  "bob",
  "bob",
  "ada unreadable",
  "bob unreadable",
  "nobody",
);

const ofArbitrary = fc.constantFrom<("current" | "first")[]>(
  "current",
  "current",
  "current",
  "first",
);

const stepArbitrary: fc.Arbitrary<Step> = fc.oneof(
  {
    weight: 8,
    arbitrary: fc.record({ op: fc.constant("push"), who: whoArbitrary }),
  },
  {
    weight: 6,
    arbitrary: fc.record({ op: fc.constant("change"), who: whoArbitrary }),
  },
  { weight: 5, arbitrary: fc.record({ op: fc.constant("invalidate") }) },
  { weight: 5, arbitrary: fc.record({ op: fc.constant("sync") }) },
  {
    weight: 12,
    arbitrary: fc.record({
      op: fc.constant("read"),
      how: fc.constantFrom("now", "now", "now", "then", "fails", "refused"),
    }),
  },
  {
    weight: 8,
    arbitrary: fc.record({ op: fc.constant("token"), of: ofArbitrary }),
  },
  {
    weight: 6,
    arbitrary: fc.record({
      op: fc.constant("minted"),
      how: fc.constantFrom("works", "works", "works", "fails"),
    }),
  },
  {
    weight: 6,
    arbitrary: fc.record({ op: fc.constant("end"), of: ofArbitrary }),
  },
  {
    weight: 6,
    arbitrary: fc.record({
      op: fc.constant("ended"),
      how: fc.constantFrom("works", "works", "unknown", "fails"),
    }),
  },
  {
    weight: 4,
    arbitrary: fc.record({
      op: fc.constant("wait"),
      // One before, at, and long after the limit.
      ms: fc.constantFrom(1, TIMEOUT - 1, TIMEOUT, TIMEOUT * 3),
    }),
  },
  { weight: 1, arbitrary: fc.record({ op: fc.constant("dispose") }) },
);

const read = (how: "now" | "then" | "fails" | "refused" = "now") =>
  ({ op: "read", how }) satisfies Step;

const push = (who: Who) => ({ op: "push", who }) satisfies Step;
const change = (who: Who) => ({ op: "change", who }) satisfies Step;
const invalidate: Step = { op: "invalidate" };
const sync: Step = { op: "sync" };
const token: Step = { op: "token", of: "current" };
const minted: Step = { op: "minted", how: "works" };
const end: Step = { op: "end", of: "current" };
const ended: Step = { op: "ended", how: "works" };
const pause: Step = { op: "wait", ms: TIMEOUT };

// Left to luck, a third of the stories never has a session.
const BEGINNINGS: Step[][] = [[], [read()], [read()], [read(), token]];

const isStory = (value: unknown): value is Step[] => Array.isArray(value);

const storyArbitrary = fc
  .tuple(
    fc.nat({ max: BEGINNINGS.length - 1 }),
    fc.array(stepArbitrary, { maxLength: HISTORY_LENGTH, size: "max" }),
  )
  .map(
    ([beginning, rest]) => [...(BEGINNINGS[beginning] ?? []), ...rest],
    // What fails is shortened as a story without a beginning.
    (story): [number, Step[]] => {
      if (!isStory(story)) {
        throw new Error("This is no story.");
      }

      return [0, story];
    },
  );

const append =
  (...story: Step[]) =>
  (generated: Step[]) => [
    ...generated
      .filter(({ op }) => op === "minted" || op === "ended")
      .slice(0, HISTORY_LENGTH - story.length),
    ...story,
  ];

const hasCall = (text: string) => (moment: Moment) =>
  moment.calls.some((call) => call.endsWith(text));

const STATES: { name: string; isReached: (moment: Moment) => boolean }[] = [
  { name: "signed in", isReached: ({ state }) => state.startsWith("ada#") },
  { name: "signed out", isReached: ({ state }) => state === "signed-out" },
  { name: "blocked", isReached: ({ state }) => state.includes("blocked") },
  {
    name: "another organization",
    isReached: ({ state }) => state.startsWith("org"),
  },
  {
    name: "a second key",
    isReached: ({ state }) => /#[2-9]$/.test(state),
  },
  {
    name: "unavailable",
    isReached: ({ state }) => state.startsWith("unavailable"),
  },
  {
    name: "a stranger hides who was there",
    isReached: ({ state, heard }) =>
      state === "unavailable READ_FAILED" && heard.length > 1,
  },
  {
    name: "a session outlives a failed read",
    isReached: (moment) =>
      moment.state.includes("#") && hasCall("sync: READ_FAILED")(moment),
  },
  { name: "a token", isReached: hasCall("a token of ada") },
  {
    name: "work of somebody who is gone",
    isReached: hasCall("SESSION_CHANGED"),
  },
  { name: "ended", isReached: hasCall("completed") },
  { name: "too late", isReached: hasCall("TIMEOUT") },
  { name: "disposed", isReached: hasCall("DISPOSED") },
  {
    name: "given up",
    isReached: ({ asked }) => asked.some((one) => one.endsWith("given up")),
  },
];

type Trace = Iterable<Observation, unknown, unknown>;

const ASPECTS = [
  { name: "state", pick: ({ state }: Moment) => state },
  { name: "heard", pick: ({ heard }: Moment) => heard },
  { name: "calls", pick: ({ calls }: Moment) => calls },
  { name: "asked", pick: ({ asked }: Moment) => asked },
] satisfies { name: keyof typeof LAWS; pick: (moment: Moment) => unknown }[];

/** Changes the last text in which `from` stands, as if Anchor had said something else. */
const rewrite = (
  trace: Trace,
  { of, from, to }: { of: keyof typeof LAWS; from: string; to: string },
) => {
  const observations = [...trace];

  const at = observations
    .map(
      ({ value }, index) =>
        ASPECTS[index % ASPECTS.length]?.name === of &&
        JSON.stringify(value).includes(from),
    )
    .lastIndexOf(true);

  if (at === -1) {
    return undefined;
  }

  return observations.map((observation, index) => {
    if (index !== at) {
      return observation;
    }

    const text = JSON.stringify(observation.value).replace(from, to);
    const value: unknown = JSON.parse(text);

    return { ...observation, value };
  });
};

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

oracleProperty({
  id: "anchor/session",
  law: {
    statement: `${Object.values(LAWS).join(". ")}.`,
    authority:
      "docs/race-conditions.md, docs/session-state.md, docs/session-identity.md, docs/token-profiles.md, docs/ending-a-session.md and docs/errors.md",
    limits:
      "One thing happens after the other, and one token profile is asked for.",
  },
  owns: [
    "src/utils/Anchor.ts",
    "src/utils/common/ValueStore.ts",
    "src/utils/internal/runtime/SessionRuntime.ts",
    "src/utils/internal/sessions/SessionRecord.ts",
    "src/utils/internal/sessions/TokenRequest.ts",
    "src/utils/internal/answers/getSecurityContextFingerprint.ts",
  ],
  histories: {
    arbitrary: storyArbitrary,
    runs: 300,
    fixedSeeds: [20_261_226],
    states: STATES.map(({ name }) => name),
    constructed: [
      {
        name: "ada's token comes after bob",
        enters: ["work of somebody who is gone", "given up", "a second key"],
        build: append(read(), token, push("bob"), minted, token, minted),
      },
      {
        name: "an old read comes after a sign-out",
        enters: ["signed out"],
        build: append(push("nobody"), read("then")),
      },
      {
        name: "the same ada comes back",
        enters: ["signed out", "a second key", "a token"],
        build: append(read(), push("nobody"), push("ada"), token, minted),
      },
      {
        name: "bob comes while ada leaves, and nobody says who it is",
        enters: ["ended", "a second key"],
        build: append(
          read(),
          end,
          invalidate,
          ended,
          change("bob"),
          read("then"),
          read(),
        ),
      },
      {
        name: "the ending works after nobody waits for it any more",
        enters: ["too late", "signed out"],
        build: append(read(), end, pause, read(), ended, read()),
      },
      {
        name: "ada comes back, and her old sign-out takes her along",
        enters: ["signed out"],
        build: append(
          read(),
          end,
          push("nobody"),
          change("ada"),
          sync,
          ended,
          read("then"),
          read(),
        ),
      },
      {
        name: "the server cannot be reached",
        enters: ["unavailable", "a session outlives a failed read"],
        build: append(read("fails"), sync, read(), sync, read("fails")),
      },
      {
        name: "nobody can read who comes after ada",
        enters: ["a stranger hides who was there", "a second key"],
        build: append(
          read(),
          token,
          push("ada unreadable"),
          push("bob unreadable"),
          minted,
          sync,
          read(),
          push("ada"),
          change("bob unreadable"),
          sync,
          read(),
        ),
      },
      {
        name: "ada has to do something first",
        enters: ["blocked", "a token", "another organization"],
        build: append(
          read(),
          token,
          push("ada blocked"),
          minted,
          push("ada"),
          token,
          minted,
          push("org"),
        ),
      },
      {
        name: "the end comes halfway",
        enters: ["disposed", "given up", "signed in"],
        build: append(read(), token, sync, sync, end, { op: "dispose" }, sync),
      },
    ],
  },
  resolve: (steps) => steps,
  model: foldStory,
  reached: (_steps, _trace, moments) =>
    STATES.filter(({ isReached }) => moments.some(isReached)).map(
      ({ name }) => name,
    ),
  driver: async (steps, observe) => {
    const moments = await playStory({
      steps,
      passTime: (ms) => vi.advanceTimersByTimeAsync(ms),
    });

    for (const moment of moments) {
      for (const { name, pick } of ASPECTS) {
        observe(name, pick(moment));
      }
    }
  },
  check: (_steps, trace, moments) => {
    const seen = [...trace];

    for (const [at, moment] of moments.entries()) {
      for (const [index, { name, pick }] of ASPECTS.entries()) {
        const verdict = differs(
          `${name} ${at}`,
          LAWS[name],
          seen[at * ASPECTS.length + index]?.value ?? "nothing",
          pick(moment),
        );

        if (verdict === undefined) {
          continue;
        }

        return verdict;
      }
    }

    return pass;
  },
  calibrations: [
    {
      name: "an old read brings ada back",
      law: LAWS.state,
      history: { constructed: "an old read comes after a sign-out" },
      corrupt: (trace) =>
        rewrite(trace, { of: "state", from: "signed-out", to: "ada#1" }),
    },
    {
      name: "bob gets ada's key",
      law: LAWS.state,
      history: { constructed: "ada's token comes after bob" },
      corrupt: (trace) =>
        rewrite(trace, { of: "state", from: "bob#2", to: "bob#1" }),
    },
    {
      name: "nobody can be reached, so ada is signed out",
      law: LAWS.state,
      history: { constructed: "the server cannot be reached" },
      corrupt: (trace) =>
        rewrite(trace, {
          of: "state",
          from: "unavailable READ_FAILED",
          to: "signed-out",
        }),
    },
    {
      name: "ada stays on the screen while bob is there, whom nobody can read",
      law: LAWS.state,
      history: { constructed: "nobody can read who comes after ada" },
      corrupt: (trace) =>
        rewrite(trace, {
          of: "state",
          from: "unavailable READ_FAILED",
          to: "ada#1",
        }),
    },
    {
      name: "a state is heard twice",
      law: LAWS.heard,
      history: { constructed: "the same ada comes back" },
      corrupt: (trace) =>
        rewrite(trace, {
          of: "heard",
          from: '"signed-out"',
          to: '"signed-out","signed-out"',
        }),
    },
    {
      name: "ada's token is handed out after bob came",
      law: LAWS.calls,
      history: { constructed: "ada's token comes after bob" },
      corrupt: (trace) =>
        rewrite(trace, {
          of: "calls",
          from: "token of ada: SESSION_CHANGED",
          to: "token of ada: a token of ada",
        }),
    },
    {
      name: "the provider mints on for somebody who is gone",
      law: LAWS.asked,
      history: { constructed: "ada's token comes after bob" },
      corrupt: (trace) =>
        rewrite(trace, { of: "asked", from: ", given up", to: "" }),
    },
  ],
});
