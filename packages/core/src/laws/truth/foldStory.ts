import type { Moment } from "src/laws/types/Moment";
import type { Step, Who } from "src/laws/types/Step";

export const TIMEOUT = 1_000;

type Call = { op: string; ended: string };

type Asked = {
  op: "read" | "token" | "end";
  /** The number of the session it is for. A read is for nobody. */
  session: number;
  /** When it was asked, in the order of everything that was observed. */
  at: number;
  /** Who was there when it was asked. */
  then: Who;
  deadline: number;
  calls: Call[];
  /** Anchor waits for it. */
  isWaited: boolean;
  /** The provider has answered. */
  isAnswered: boolean;
  /** Its signal has aborted before the provider answered. */
  isGivenUp: boolean;
};

const CONTEXTS: Record<Who, string | null> = {
  ada: "ada",
  "ada renamed": "ada",
  "ada blocked": "ada",
  "ada unreadable": "ada",
  org: "org",
  bob: "bob",
  "bob unreadable": "bob",
  nobody: null,
};

const PEOPLE: Record<Who, string | null> = {
  ...CONTEXTS,
  org: "ada",
};

const isUnreadable = (who: Who) =>
  who === "ada unreadable" || who === "bob unreadable";

/**
 * The simple truth, from the docs: the list of what the provider said, in the
 * order in which it said it. The newest one is the session. A read counts from
 * when it was asked, and a push from when it came. A completed ending of this
 * application says that nobody is there.
 *
 * Nothing here is quick or clever, and nothing is taken from the runtime.
 */
export const foldStory = (steps: Step[]): Moment[] => {
  const asked: Asked[] = [];
  const calls: Call[] = [];
  const heard: string[] = [];
  const contexts: (string | null)[] = [];
  const started: Call = { op: "start", ended: "waiting" };
  let provider: Who = "ada";
  let order = 0;
  let newest = 0;
  let state = "initializing";
  let holds: Who | null = null;
  // Whom the newest push named that nobody could read.
  let named: { who: Who | null; at: number } = { who: null, at: 0 };
  let session = 0;
  let ending: Asked | null = null;
  let queued: Call[] | null = null;
  let now = 0;
  let isDisposed = false;

  const say = (next: string) => {
    if (next === state) {
      return;
    }

    state = next;
    heard.push(next);
    finish([started], "ok");
  };

  const finish = (waiting: Call[], ended: string) => {
    for (const call of waiting) {
      if (call.ended !== "waiting") {
        continue;
      }

      call.ended = ended;
    }
  };

  const giveUp = (one: Asked, ended: string) => {
    if (!one.isWaited) {
      return;
    }

    one.isWaited = false;
    one.isGivenUp = one.isGivenUp || !one.isAnswered;
    finish(one.calls, ended);
  };

  const ask = (op: Asked["op"], waiting: Call[]) => {
    order += 1;

    const one: Asked = {
      op,
      session: op === "read" ? 0 : session,
      at: order,
      then: provider,
      deadline: now + TIMEOUT,
      calls: waiting,
      isWaited: true,
      isAnswered: false,
      isGivenUp: false,
    };

    asked.push(one);

    return one;
  };

  // docs/session-state.md: at most one read runs, and at most one waits.
  const read = (waiting: Call[]) => {
    const isRunning = asked.some((one) => one.op === "read" && one.isWaited);

    if (isRunning) {
      queued = [...(queued ?? []), ...waiting];

      return;
    }

    ask("read", waiting);
  };

  const readNext = () => {
    const waiting = queued;

    queued = null;

    if (waiting === null) {
      return;
    }

    read(waiting);
  };

  // docs/session-identity.md: a change of the context replaces the session, and its work rejects.
  const leave = () => {
    for (const one of asked) {
      if (one.op !== "token") {
        continue;
      }

      giveUp(one, "SESSION_CHANGED");
    }

    if (ending === null) {
      return;
    }

    // Its caller still hears how it ended, and the provider that nobody needs it.
    ending.isGivenUp = !ending.isAnswered;
    ending = null;
  };

  // docs/session-state.md: whoever is shown stays, unless the provider holds somebody else.
  const hide = (at: number) => {
    newest = at;

    if (state.startsWith("unavailable")) {
      return;
    }

    leave();
    holds = null;
    say("unavailable READ_FAILED");
  };

  const isShown = () => holds !== null && holds !== "nobody";

  const isSomebodyElse = (who: Who, than: Who | null) =>
    than !== null && PEOPLE[than] !== PEOPLE[who];

  const observeUnreadable = (who: Who, at: number) => {
    if (!isShown() || !isSomebodyElse(who, holds)) {
      return;
    }

    hide(at);
  };

  const observe = (who: Who, at: number) => {
    // Something older cannot bring anybody once the provider has named somebody else.
    if (who !== "nobody" && at < named.at && isSomebodyElse(who, named.who)) {
      hide(named.at);

      return;
    }

    newest = at;

    const context = CONTEXTS[who];

    if (holds === null || CONTEXTS[holds] !== context) {
      leave();
    }

    if (context !== null && (holds === null || CONTEXTS[holds] !== context)) {
      contexts.push(context);
      session = contexts.length;
    }

    holds = who;
    say(who === "nobody" ? "signed-out" : `${who}#${session}`);
  };

  const failRead = (one: Asked, code: string, who: Who = "nobody") => {
    one.isWaited = false;
    one.isGivenUp = one.isGivenUp || !one.isAnswered;

    // A newer observation is there already, so nobody needs this one.
    if (one.at < newest) {
      finish(one.calls, "ok");
      readNext();

      return;
    }

    if (state === "initializing") {
      newest = one.at;
      say(`unavailable ${code}`);
    } else if (isUnreadable(who)) {
      observeUnreadable(who, one.at);
    }

    finish(one.calls, code);
    readNext();
  };

  // docs/ending-a-session.md: it did not end, so the session is usable again and the provider is asked.
  const reopen = (one: Asked) => {
    if (ending !== one) {
      return;
    }

    ending = null;
    read([]);
  };

  const isCurrent = (number: number) =>
    holds !== null && holds !== "nobody" && number === session;

  const pass = (ms: number) => {
    const until = now + ms;

    for (;;) {
      const [next] = asked
        .filter((one) => one.isWaited && one.deadline <= until)
        .sort((left, right) => left.deadline - right.deadline);

      if (next === undefined || isDisposed) {
        now = until;

        return;
      }

      now = next.deadline;

      if (next.op === "read") {
        failRead(next, "TIMEOUT");
      } else {
        giveUp(next, "TIMEOUT");
        reopen(next);
      }
    }
  };

  const requestToken = (of: number, call: Call) => {
    if (isDisposed) {
      finish([call], "DISPOSED");
    } else if (!isCurrent(of) || ending !== null) {
      finish([call], "SESSION_CHANGED");
    } else if (holds === "ada blocked") {
      finish([call], "ACTION_REQUIRED");
    } else {
      const same = asked.find((one) => one.op === "token" && one.isWaited);

      if (same === undefined) {
        ask("token", [call]);
      } else {
        same.calls.push(call);
      }
    }
  };

  const requestEnd = (of: number, call: Call) => {
    if (isDisposed) {
      finish([call], "DISPOSED");
    } else if (!isCurrent(of)) {
      finish([call], "not-applicable");
    } else if (ending !== null) {
      ending.calls.push(call);
    } else {
      for (const one of asked) {
        if (one.op !== "token") {
          continue;
        }

        giveUp(one, "SESSION_CHANGED");
      }

      ending = ask("end", [call]);
    }
  };

  const answerRead = (how: "now" | "then" | "fails" | "refused") => {
    const one = asked.find((read) => read.op === "read" && !read.isAnswered);

    if (one === undefined) {
      return;
    }

    one.isAnswered = true;

    if (!one.isWaited) {
      return;
    }

    if (how === "fails" || how === "refused") {
      failRead(one, how === "fails" ? "READ_FAILED" : "INVALID_ANSWER");

      return;
    }

    const who = how === "now" ? provider : one.then;

    if (isUnreadable(who)) {
      failRead(one, "READ_FAILED", who);

      return;
    }

    one.isWaited = false;

    if (one.at > newest) {
      observe(who, one.at);
    }

    finish(one.calls, "ok");
    readNext();
  };

  const answerToken = (how: "works" | "fails") => {
    const one = asked.find(
      (token) => token.op === "token" && !token.isAnswered,
    );

    if (one === undefined) {
      return;
    }

    one.isAnswered = true;

    const isTheirs =
      CONTEXTS[provider] === (contexts[one.session - 1] ?? "nobody");

    if (how === "fails") {
      giveUp(one, "TOKEN_FAILED");
    } else if (!isTheirs) {
      giveUp(one, "SESSION_CHANGED");
    } else if (holds === "ada blocked") {
      giveUp(one, "ACTION_REQUIRED");
    } else {
      giveUp(
        one,
        `a token of ${contexts[one.session - 1] === "bob" ? "bob" : "ada"}`,
      );
    }
  };

  const isEndingAgain = ({ session: number }: Asked) =>
    ending !== null && ending.session === number;

  // The provider signed somebody out, and it may have been whoever is shown now.
  const readShown = () => {
    // A read that runs may still have seen somebody whom this ending took along.
    if (
      !isCurrent(session) &&
      !asked.some((one) => one.op === "read" && one.isWaited)
    ) {
      return;
    }

    read([]);
  };

  const answerEnd = (how: "works" | "unknown" | "fails") => {
    const one = asked.find((end) => end.op === "end" && !end.isAnswered);

    if (one === undefined) {
      return;
    }

    one.isAnswered = true;

    const isTheirs =
      CONTEXTS[provider] === (contexts[one.session - 1] ?? "nobody");

    const isCompleted = how === "works" && isTheirs;

    if (isCompleted) {
      provider = "nobody";
    }

    if (isDisposed) {
      return;
    }

    if (!one.isWaited) {
      // It ended after nobody waited for it any more, so only the provider knows who is there.
      if (how !== "fails" && !isEndingAgain(one)) {
        readShown();
      }

      return;
    }

    const wasCurrent = ending === one;

    if (how === "fails") {
      giveUp(one, "END_FAILED");
      reopen(one);

      return;
    }

    if (!isCompleted) {
      giveUp(one, how === "unknown" ? "unknown" : "not-applicable");
      reopen(one);

      return;
    }

    giveUp(one, "completed");

    if (!wasCurrent) {
      readShown();

      return;
    }

    order += 1;
    observe("nobody", order);

    // What the running read brings is older than this, and somebody may have come meanwhile.
    const running = asked.find((read) => read.op === "read" && read.isWaited);

    if (running === undefined) {
      return;
    }

    const waiting = running.calls;

    running.calls = [];
    read(waiting);
  };

  const dispose = () => {
    isDisposed = true;
    ending = null;
    finish([started], "DISPOSED");
    finish(queued ?? [], "DISPOSED");
    queued = null;

    for (const one of asked) {
      giveUp(one, "DISPOSED");
    }
  };

  const look = (): Moment => ({
    state,
    heard: [...heard],
    calls: [started, ...calls].map(({ op, ended }) => `${op}: ${ended}`),
    asked: asked.map((one) => {
      const name =
        one.op === "read"
          ? "read"
          : `${one.op} of ${contexts[one.session - 1]}`;

      return one.isGivenUp ? `${name}, given up` : name;
    }),
  });

  const play = (step: Step) => {
    if (step.op === "push" || step.op === "change") {
      provider = step.who;

      if (step.op === "push" && !isDisposed) {
        order += 1;

        if (isUnreadable(step.who)) {
          named = { who: step.who, at: order };
          observeUnreadable(step.who, order);
        } else {
          observe(step.who, order);
        }
      }
    } else if (step.op === "invalidate") {
      if (!isDisposed) {
        read([]);
      }
    } else if (step.op === "sync") {
      const call = { op: "sync", ended: "waiting" };

      calls.push(call);

      if (isDisposed) {
        finish([call], "DISPOSED");
      } else {
        read([call]);
      }
    } else if (step.op === "read") {
      answerRead(step.how);
    } else if (step.op === "token" || step.op === "end") {
      const of = step.of === "first" ? 1 : session;

      if (contexts.length === 0 || (step.of === "current" && !isCurrent(of))) {
        return;
      }

      const call = {
        op: `${step.op} of ${contexts[of - 1]}`,
        ended: "waiting",
      };

      calls.push(call);

      if (step.op === "token") {
        requestToken(of, call);
      } else {
        requestEnd(of, call);
      }
    } else if (step.op === "minted") {
      answerToken(step.how);
    } else if (step.op === "ended") {
      answerEnd(step.how);
    } else if (step.op === "wait") {
      pass(step.ms);
    } else if (!isDisposed) {
      dispose();
    }
  };

  ask("read", []);

  return steps.map((step) => {
    play(step);

    return look();
  });
};
