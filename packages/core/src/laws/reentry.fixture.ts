import { ANSWERS } from "src/laws/playStory";
import { TIMEOUT } from "src/laws/truth/foldStory";
import type { Who } from "src/laws/types/Step";
import type { AnchorSession } from "src/types/AnchorSession";
import type { Deferred } from "src/types/internal/Deferred";
import type { SessionAdapter } from "src/types/SessionAdapter";
import type { SessionIdentity } from "src/types/SessionIdentity";
import type { SessionObserver } from "src/types/SessionObserver";
import type { SyncHintTarget } from "src/types/SyncHintTarget";
import { Anchor } from "src/utils/Anchor";
import { AnchorError } from "src/utils/AnchorError";
import type { User } from "src/utils/answers.fixture";
import { createDeferred } from "src/utils/common/createDeferred";

export type Action =
  | "start"
  | "ada comes"
  | "bob comes"
  | "all leave"
  | "bob comes quietly"
  | "ada comes, whom nobody can read"
  | "bob comes, whom nobody can read"
  | "invalidate"
  | "sync"
  | "read works"
  | "read fails"
  | "token"
  | "token works"
  | "end"
  | "end works"
  | "end fails"
  | "dispose";

export const ACTIONS: Action[] = [
  "start",
  "ada comes",
  "bob comes",
  "all leave",
  "bob comes quietly",
  "ada comes, whom nobody can read",
  "bob comes, whom nobody can read",
  "invalidate",
  "sync",
  "read works",
  "read fails",
  "token",
  "token works",
  "end",
  "end works",
  "end fails",
  "dispose",
];

/** Every callback in which somebody else's code runs. */
export type Moment =
  | "nowhere"
  | "a listener of the session"
  | "a second listener of the session"
  | "a listener of the events"
  | "a listener of the diagnostics"
  | "the install of a hint"
  | "the removal of a hint"
  | "a hint's listener of the session"
  | "a hint's listener of a late end"
  | "open"
  | "read"
  | "getToken"
  | "the adapter's end"
  | "the adapter's dispose"
  | "the abort of a read"
  | "the abort of a token"
  | "the abort of an end";

export const MOMENTS: Moment[] = [
  "nowhere",
  "a listener of the session",
  "a second listener of the session",
  "a listener of the events",
  "a listener of the diagnostics",
  "the install of a hint",
  "the removal of a hint",
  "a hint's listener of the session",
  "a hint's listener of a late end",
  "open",
  "read",
  "getToken",
  "the adapter's end",
  "the adapter's dispose",
  "the abort of a read",
  "the abort of a token",
  "the abort of an end",
];

type Session = AnchorSession<User, "api">;

type Held = { session: SessionIdentity; answer: Deferred<string> };

type Call = { op: string; isOver: boolean };

const UNREADABLE: Partial<Record<Who, string>> = {
  "ada unreadable": "ada",
  "bob unreadable": "bob",
};

const getFirst = (): Who => "ada";

/** Every order of so many actions. */
export function* listActions(
  length: number,
): Generator<Action[], void, undefined> {
  if (length === 0) {
    yield [];

    return;
  }

  for (const steps of listActions(length - 1)) {
    for (const action of ACTIONS) {
      yield [...steps, action];
    }
  }
}

/** Plays actions with one more inside of a callback, and names every promise that broke. */
export const playInside = async (
  steps: Action[],
  inside: { at: Moment; then: Action; skip: number },
) => {
  const problems = new Set<string>();
  const observers = new Set<SessionObserver<User>>();
  const listeners = new Set<string>();
  const calls: Call[] = [];
  // Everything that the first listener heard. It is told of each state first.
  const told: unknown[] = [];
  const contexts = new Map<string, string>();
  let reads: Deferred<Who>[] = [];
  let tokens: Held[] = [];
  let ends: Held[] = [];
  let who = getFirst();
  let skip = inside.skip;
  let isSprung = false;
  let isDisposed = false;
  // Whether Anchor had a chance to know who is there now.
  let isKnown = true;
  let asks = 1;
  let started = 0;
  let running = 0;
  let secondAt = -1;

  const spring = (at: Moment) => {
    if (at !== inside.at || isSprung) {
      return;
    }

    if (skip > 0) {
      skip -= 1;

      return;
    }

    isSprung = true;
    act(inside.then);
  };

  const holds = ({ principal, context }: SessionIdentity) => {
    const answer = ANSWERS[who];

    return (
      answer.status !== "signed-out" &&
      answer.principal.subject === principal.subject &&
      answer.context === context
    );
  };

  const hold = (at: Moment, session: SessionIdentity, signal: AbortSignal) => {
    const held: Held = { session, answer: createDeferred<string>() };

    signal.addEventListener("abort", () => spring(at));

    return held;
  };

  const adapter: SessionAdapter<User, null, "api"> = {
    name: "laws",
    native: null,
    tokens: { api: {} },
    open: (observer) => {
      observers.add(observer);
      spring("open");

      return {
        read: async ({ signal }) => {
          const answer = createDeferred<Who>();

          reads = [...reads, answer];
          started += 1;
          running += 1;
          signal.addEventListener("abort", () => spring("the abort of a read"));

          if (running > 1) {
            problems.add("two reads run at once");
          }

          spring("read");

          try {
            return ANSWERS[await answer.promise];
          } finally {
            running -= 1;
          }
        },
        getToken: ({ session, signal }) => {
          const held = hold("the abort of a token", session, signal);

          tokens = [...tokens, held];
          spring("getToken");

          return held.answer.promise.then((value) => ({
            value,
            kind: "access-token",
            scheme: null,
          }));
        },
        end: ({ session, signal }) => {
          const held = hold("the abort of an end", session, signal);

          ends = [...ends, held];
          spring("the adapter's end");

          return held.answer.promise.then((local) => ({
            local: local === "completed" ? "completed" : "not-applicable",
            remote: "not-applicable",
            navigation: null,
          }));
        },
        dispose: () => {
          observers.delete(observer);
          spring("the adapter's dispose");
        },
      };
    },
  };

  const hint = ({ session, onLateEnd }: SyncHintTarget) => {
    const id = `hint ${listeners.size}`;

    listeners.add(id);

    const stop = session.subscribe(() =>
      spring("a hint's listener of the session"),
    );

    const stopLateEnds = onLateEnd?.(() =>
      spring("a hint's listener of a late end"),
    );

    spring("the install of a hint");

    return () => {
      stop();
      stopLateEnds?.();
      listeners.delete(id);
      spring("the removal of a hint");
    };
  };

  const anchor = new Anchor({ adapter, timeout: TIMEOUT, hints: [hint] });

  const getSession = (): Session | null => {
    const state = anchor.session.get();

    return state.status === "signed-in" || state.status === "action-required"
      ? state.session
      : null;
  };

  const follow = (op: string, promise: Promise<unknown>) => {
    const call: Call = { op, isOver: false };

    calls.push(call);
    promise.then(
      () => {
        call.isOver = true;
      },
      (error: unknown) => {
        call.isOver = true;

        if (error instanceof AnchorError) {
          return;
        }

        problems.add(`${op} rejects with a stranger: ${String(error)}`);
      },
    );
  };

  const come = (next: Who) => {
    who = next;
    isKnown = observers.size > 0;

    for (const observer of observers) {
      observer.session(ANSWERS[next]);
    }
  };

  const ACTS: Record<Action, () => void> = {
    start: () => follow("start", anchor.start()),
    "ada comes": () => come("ada"),
    "bob comes": () => come("bob"),
    "all leave": () => come("nobody"),
    "ada comes, whom nobody can read": () => come("ada unreadable"),
    "bob comes, whom nobody can read": () => come("bob unreadable"),
    "bob comes quietly": () => {
      isKnown = who === "bob" && isKnown;
      who = "bob";
    },
    invalidate: () => {
      asks += 1;

      if (observers.size > 0) {
        isKnown = true;
      }

      for (const observer of observers) {
        observer.invalidate();
      }
    },
    sync: () => {
      asks += 1;

      if (observers.size > 0) {
        isKnown = true;
      }

      follow("sync", anchor.sync());
    },
    "read works": () => {
      const [first, ...rest] = reads;

      reads = rest;
      first?.resolve(who);
    },
    "read fails": () => {
      const [first, ...rest] = reads;

      if (first !== undefined) {
        isKnown = false;
      }

      reads = rest;
      first?.reject(new Error("offline"));
    },
    token: () => {
      const session = getSession();

      if (session === null) {
        return;
      }

      const { principal } = session;

      follow(
        "token",
        session.getToken("api").then(({ value }) => {
          if (value === principal.subject) {
            return;
          }

          problems.add(`${principal.subject} got a token of ${value}`);
        }),
      );
    },
    "token works": () => {
      const [first, ...rest] = tokens;

      tokens = rest;

      if (first === undefined) {
        return;
      }

      const { subject } = first.session.principal;
      const isTheirs = getSession()?.principal.subject === subject;

      // Whatever comes for somebody who is gone may never be handed out.
      first.answer.resolve(isTheirs ? subject : "somebody who is gone");
    },
    end: () => {
      const session = getSession();

      if (session === null) {
        return;
      }

      follow("end", session.end());
    },
    "end works": () => {
      const [first, ...rest] = ends;

      ends = rest;

      if (first === undefined) {
        return;
      }

      asks += 2;

      if (!holds(first.session)) {
        first.answer.resolve("not-applicable");

        return;
      }

      // Anchor hears of it when it is still about the session that it shows.
      isKnown = false;
      who = "nobody";
      first.answer.resolve("completed");
    },
    "end fails": () => {
      const [first, ...rest] = ends;

      ends = rest;

      if (first !== undefined) {
        asks += 1;
      }

      first?.answer.reject(new Error("offline"));
    },
    dispose: () => {
      isDisposed = true;
      anchor.dispose();
    },
  };

  const act = (action: Action) => {
    try {
      ACTS[action]();
    } catch (error) {
      problems.add(`${action} threw ${String(error)}`);
    }
  };

  const look = () => {
    const state = anchor.session.get();
    const session = getSession();

    if (session === null) {
      return state;
    }

    const known = contexts.get(session.key);

    if (known !== undefined && known !== session.principal.subject) {
      problems.add("one key belonged to two people");
    }

    contexts.set(session.key, session.principal.subject);

    return state;
  };

  const settle = async () => {
    for (let turn = 0; turn < 16; turn += 1) {
      await Promise.resolve();
      look();
    }
  };

  anchor.session.subscribe(() => {
    told.push(look());

    if (isDisposed) {
      problems.add("a listener heard something after the end");
    }

    spring("a listener of the session");
  });

  anchor.session.subscribe(() => {
    const at = told.lastIndexOf(anchor.session.get());

    if (at <= secondAt) {
      problems.add("a listener heard an older state after a newer one");
    }

    secondAt = at;
    spring("a second listener of the session");
  });

  anchor.diagnostics.events.subscribe(() => spring("a listener of the events"));
  anchor.diagnostics.subscribe(() => spring("a listener of the diagnostics"));

  const listWaiting = () => calls.filter(({ isOver }) => !isOver);

  for (const step of steps) {
    act(step);
    await settle();

    if (!isDisposed) {
      continue;
    }

    for (const { op } of listWaiting()) {
      problems.add(`${op} waits on after the end`);
    }
  }

  // Everything that is still open is answered as an honest provider would.
  for (let round = 0; round < 6; round += 1) {
    for (const action of [
      "read works",
      "token works",
      "end works",
    ] satisfies Action[]) {
      act(action);
      await settle();
    }
  }

  const state = anchor.session.get();
  const isStarted = observers.size > 0;

  if (state !== (told.at(-1) ?? state)) {
    problems.add("the last state that a listener heard is not what is there");
  }

  if (isStarted && !isDisposed && isKnown) {
    const now = getSession()?.principal.subject ?? state.status;
    const right = who === "nobody" ? "signed-out" : who;
    const unreadable = UNREADABLE[who];

    // Whoever was there before somebody unreadable is gone, and that one stays as they were.
    const isRight =
      unreadable === undefined
        ? now === right
        : getSession() === null || now === unreadable;

    if (!isRight) {
      problems.add(`the provider holds ${right}, and Anchor shows ${now}`);
    }
  }

  if (started > asks) {
    problems.add(`${started} reads for ${asks} questions`);
  }

  for (const { op } of listWaiting()) {
    problems.add(`${op} never ends`);
  }

  anchor.dispose();
  await settle();

  if (observers.size > 0) {
    problems.add("the adapter is still open after the end");
  }

  if (listeners.size > 0) {
    problems.add("a hint is still installed after the end");
  }

  return { problems: [...problems], isSprung };
};
