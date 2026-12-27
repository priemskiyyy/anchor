import { TIMEOUT } from "src/laws/truth/foldStory";
import type { Moment } from "src/laws/types/Moment";
import type { Step, Who } from "src/laws/types/Step";
import { createMockAdapter } from "src/mock/createMockAdapter";
import type { AnchorSession } from "src/types/AnchorSession";
import type { EndRequest } from "src/types/EndRequest";
import type { SessionAnswer } from "src/types/SessionAnswer";
import type { SessionState } from "src/types/SessionState";
import { Anchor } from "src/utils/Anchor";
import { AnchorError } from "src/utils/AnchorError";
import {
  actionRequired,
  signedIn,
  signedOut,
  unreadable,
} from "src/utils/answers.fixture";
import type { User } from "src/utils/answers.fixture";

export const ANSWERS: Record<Who, SessionAnswer<User>> = {
  ada: signedIn("ada"),
  "ada renamed": signedIn("ada", { user: { name: "ada renamed" } }),
  "ada blocked": actionRequired("ada", "setup-mfa"),
  org: signedIn("ada", { context: "org", user: { name: "org" } }),
  bob: signedIn("bob"),
  "ada unreadable": unreadable("ada", new Error("The mapper failed.")),
  "bob unreadable": unreadable("bob", new Error("The mapper failed.")),
  nobody: signedOut,
};

type Session = AnchorSession<User, "api">;

type Asked = {
  name: string;
  signal: AbortSignal;
  isAnswered: boolean;
  isGivenUp: boolean;
};

type StoryOptions = {
  steps: Step[];
  /** Lets the time pass, and everything that waits for a turn have it. */
  passTime: (ms: number) => Promise<unknown>;
};

/** Plays a story with a real Anchor, and writes down what can be seen after each step. */
export const playStory = async ({ steps, passTime }: StoryOptions) => {
  const mock = createMockAdapter<User, "api">({
    answer: ANSWERS.ada,
    tokens: { api: {} },
    hold: true,
  });

  const anchor = new Anchor({ adapter: mock.adapter, timeout: TIMEOUT });
  const keys: string[] = [];
  const sessions: Session[] = [];
  const heard: string[] = [];
  const calls: { op: string; ended: string }[] = [];
  // Reads, tokens and ends are three lists at the mock, and one order here.
  const asked: Asked[] = [];
  const thens: SessionAnswer<User>[] = [];
  const answered = { reads: 0, tokens: 0, ends: 0 };
  const seen = { reads: 0, tokens: 0, ends: 0 };

  const describe = (state: SessionState<User, "api">) => {
    if (state.status === "unavailable") {
      return `unavailable ${state.error.code}`;
    }

    if (state.status !== "signed-in" && state.status !== "action-required") {
      return state.status;
    }

    const { session } = state;

    if (!keys.includes(session.key)) {
      keys.push(session.key);
      sessions.push(session);
    }

    const name =
      state.status === "action-required"
        ? `${session.user.name} blocked`
        : session.user.name;

    return `${name}#${keys.indexOf(session.key) + 1}`;
  };

  const getCurrent = () => {
    const state = anchor.session.get();

    return state.status === "signed-in" || state.status === "action-required"
      ? state.session
      : null;
  };

  const getName = ({ user, principal }: Session) =>
    user.name === "org" ? "org" : principal.subject;

  const follow = <TValue>(
    op: string,
    promise: Promise<TValue>,
    getEnd: (value: TValue) => string = () => "ok",
  ) => {
    const call = { op, ended: "waiting" };

    calls.push(call);
    promise.then(
      (value) => {
        call.ended = getEnd(value);
      },
      (error: unknown) => {
        call.ended =
          error instanceof AnchorError
            ? error.code
            : `a stranger: ${String(error)}`;
      },
    );
  };

  const noteAsked = (op: string, { session, signal }: EndRequest) => {
    asked.push({
      name: `${op} of ${session.context ?? session.principal.subject}`,
      signal,
      isAnswered: false,
      isGivenUp: false,
    });
  };

  const collect = () => {
    for (const { context } of mock.reads.slice(seen.reads)) {
      thens.push(mock.current());
      asked.push({
        name: "read",
        signal: context.signal,
        isAnswered: false,
        isGivenUp: false,
      });
    }

    for (const { request } of mock.tokens.slice(seen.tokens)) {
      noteAsked("token", request);
    }

    for (const { request } of mock.ends.slice(seen.ends)) {
      noteAsked("end", request);
    }

    for (const one of asked) {
      one.isGivenUp = one.isGivenUp || (one.signal.aborted && !one.isAnswered);
    }

    seen.reads = mock.reads.length;
    seen.tokens = mock.tokens.length;
    seen.ends = mock.ends.length;
  };

  const noteAnswer = (op: string) => {
    const one = asked.find(
      ({ name, isAnswered }) => name.startsWith(op) && !isAnswered,
    );

    if (one === undefined) {
      return;
    }

    one.isAnswered = true;
  };

  const play = async (step: Step) => {
    if (step.op === "push") {
      mock.push(ANSWERS[step.who]);
    } else if (step.op === "change") {
      mock.change(ANSWERS[step.who]);
    } else if (step.op === "invalidate") {
      mock.invalidate();
    } else if (step.op === "sync") {
      follow("sync", anchor.sync());
    } else if (step.op === "read") {
      const read = mock.reads[answered.reads];

      if (read === undefined) {
        return;
      }

      noteAnswer("read");

      if (step.how === "fails") {
        read.fail(new Error("offline"));
      } else if (step.how === "refused") {
        read.settle(JSON.parse('{"status":"who knows"}'));
      } else {
        read.settle(step.how === "now" ? undefined : thens[answered.reads]);
      }

      answered.reads += 1;
    } else if (step.op === "token" || step.op === "end") {
      const session = step.of === "first" ? sessions[0] : getCurrent();

      if (session === undefined || session === null) {
        return;
      }

      const op = `${step.op} of ${getName(session)}`;

      if (step.op === "token") {
        follow(
          op,
          session.getToken("api"),
          ({ value }) => `a token of ${value.split(":")[1]}`,
        );
      } else {
        follow(op, session.end(), ({ local }) => local);
      }
    } else if (step.op === "minted") {
      const token = mock.tokens[answered.tokens];

      if (token === undefined) {
        return;
      }

      noteAnswer("token");
      answered.tokens += 1;

      if (step.how === "fails") {
        token.fail(new Error("offline"));
      } else {
        token.settle();
      }
    } else if (step.op === "ended") {
      const end = mock.ends[answered.ends];

      if (end === undefined) {
        return;
      }

      noteAnswer("end");
      answered.ends += 1;

      if (step.how === "fails") {
        end.fail(new Error("offline"));
      } else if (step.how === "unknown") {
        end.settle({ local: "unknown", remote: "unknown", navigation: null });
      } else {
        end.settle();
      }
    } else if (step.op === "wait") {
      await passTime(step.ms);
    } else {
      anchor.dispose();
    }
  };

  anchor.session.subscribe(() => {
    heard.push(describe(anchor.session.get()));
  });
  follow("start", anchor.start());
  await passTime(0);
  collect();

  const moments: Moment[] = [];

  for (const step of steps) {
    await play(step);
    await passTime(0);
    collect();
    moments.push({
      state: describe(anchor.session.get()),
      heard: [...heard],
      calls: calls.map(({ op, ended }) => `${op}: ${ended}`),
      asked: asked.map(({ name, isGivenUp }) =>
        isGivenUp ? `${name}, given up` : name,
      ),
    });
  }

  anchor.dispose();

  return moments;
};
