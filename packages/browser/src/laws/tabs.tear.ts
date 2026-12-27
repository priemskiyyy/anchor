import { assert, choice, expect, host, test } from "@anomaly/tear/mbt";
import type { Choice } from "@anomaly/tear/mbt";
import { Anchor, AnchorError } from "@priemskiyyy/anchor";
import type {
  EndResult,
  SessionAdapter,
  SessionAnswer,
  SessionIdentity,
  SessionObserver,
} from "@priemskiyyy/anchor";
import { crossTab } from "src/crossTab";

/*
 * Three tabs over one stored session. Each tab has an SDK that tells only its own page about a sign-in,
 * and the others hear through `crossTab()`, whose messages take their time. Reads, tokens and endings are
 * answered whenever Tear says so, a read also with what was stored when it was asked. A tab opens in the
 * middle of the story, also one that comes back from a login page, where nobody could tell anything yet.
 *
 * docs/browser-lifecycle.md and docs/race-conditions.md say what has to stay true: a token names who
 * asked for it, a sign-out ends only its own session, also when somebody else signed in from another tab,
 * and once every message is heard and every read answered, all tabs show who is stored. They also come to
 * rest: when nobody does anything any more, a message is answered by a read, and not by messages for ever.
 *
 * Two limits follow from the rule in the docs that a tab tells what it notices. Whoever signs in again in
 * a tab that still shows them changes nothing there, so the others hear nothing, although one of them may
 * have stored somebody else a moment before. And a tab whose read fails does not know what it should tell.
 * The others are `untold` until a tab notices something, or they read.
 */

type Person = "ada" | "bob";
type Tab = 0 | 1 | 2;

type Act =
  | { op: "open"; tab: Tab }
  | { op: "sign in"; tab: Tab; who: Person }
  | { op: "sign out"; tab: Tab }
  | { op: "sign out works"; tab: Tab }
  | { op: "token"; tab: Tab }
  | { op: "token works"; tab: Tab }
  | { op: "read"; tab: Tab; how: "now" | "then" | "fails" }
  | { op: "sync"; tab: Tab }
  | { op: "message"; tab: Tab }
  | { op: "rest"; tab: Tab };

/** More than enough: everybody hears what is on its way, reads, tells what changed, and reads once more. */
const MAX_ROUNDS = 6;

const SIGNED_OUT: SessionAnswer<null> = { status: "signed-out" };

const getAnswer = (who: Person | null): SessionAnswer<null> => {
  if (who === null) {
    return SIGNED_OUT;
  }

  return {
    status: "signed-in",
    principal: {
      authority: "https://login.example.com",
      subject: who,
      tenant: null,
    },
    user: null,
    context: null,
    guest: false,
    impersonated: false,
  };
};

const TABS: Tab[] = [0, 1, 2];

type Read = {
  then: Person | null;
  resolve: (answer: SessionAnswer<null>) => void;
  reject: (error: Error) => void;
};

/** What a test answers later: whether it is allowed is looked up then, as a server does. */
type Work = { session: SessionIdentity; answer: () => void };

const takeFirst = <TValue>(values: TValue[]) => values.splice(0, 1)[0];

const createApp = () => {
  const stored: { who: Person | null } = { who: "ada" };
  const problems = new Set<string>();
  const mail: Record<Tab, (() => void)[]> = { 0: [], 1: [], 2: [] };
  const real = globalThis.BroadcastChannel;
  let opening: Tab = 0;
  let posted = 0;
  let late = 0;

  // A message reaches every other open tab on a later task, in the order in which it was sent.
  class Channel extends EventTarget {
    static other: Channel[] = [];
    #tab = opening;
    #isOpen = true;

    constructor() {
      super();
      Channel.other.push(this);
    }

    postMessage = (data: unknown) => {
      posted += 1;

      for (const channel of Channel.other) {
        if (channel === this) {
          continue;
        }

        mail[channel.#tab].push(() => {
          if (!channel.#isOpen) {
            return;
          }

          channel.dispatchEvent(new MessageEvent("message", { data }));
        });
      }
    };

    close = () => {
      this.#isOpen = false;
    };
  }

  Object.assign(globalThis, { BroadcastChannel: Channel });

  const createTab = () => {
    const observers = new Set<SessionObserver<null>>();
    let isOpen = false;
    const reads: Read[] = [];
    const tokens: Work[] = [];
    const ends: Work[] = [];
    let running = 0;
    let isBlind = false;
    let isUntold = false;

    const holds = ({ principal }: SessionIdentity) =>
      stored.who === principal.subject;

    const adapter: SessionAdapter<null, null, "api"> = {
      name: "tabs",
      native: null,
      tokens: { api: {} },
      open: (observer) => {
        observers.add(observer);

        return {
          read: async () => {
            running += 1;

            if (running > 1) {
              problems.add("a tab reads twice at once");
            }

            try {
              return await new Promise<SessionAnswer<null>>(
                (resolve, reject) => {
                  reads.push({ then: stored.who, resolve, reject });
                },
              );
            } finally {
              running -= 1;
            }
          },
          getToken: ({ session }) =>
            new Promise((resolve, reject) => {
              tokens.push({
                session,
                answer: () => {
                  if (!holds(session)) {
                    reject(
                      new AnchorError({
                        code: "SESSION_CHANGED",
                        message: "Somebody else is stored.",
                      }),
                    );

                    return;
                  }

                  resolve({
                    value: session.principal.subject,
                    kind: "access-token",
                    scheme: null,
                  });
                },
              });
            }),
          end: ({ session }) =>
            new Promise<EndResult>((resolve) => {
              ends.push({
                session,
                answer: () => {
                  const isTheirs = holds(session);

                  if (isTheirs) {
                    stored.who = null;
                  }

                  resolve({
                    local: isTheirs ? "completed" : "not-applicable",
                    remote: "not-applicable",
                    navigation: null,
                  });
                },
              });
            }),
          dispose: () => {
            observers.delete(observer);
          },
        };
      },
    };

    const anchor = new Anchor({
      adapter,
      timeout: 2_147_483_647,
      hints: [crossTab({ name: "tabs" })],
    });

    const getSession = () => {
      const state = anchor.session.get();

      return state.status === "signed-in" ? state.session : null;
    };

    return {
      anchor,
      open: () => {
        if (isOpen) {
          return;
        }

        isOpen = true;
        anchor.start().catch(() => {});
      },
      signIn: (who: Person) => {
        stored.who = who;
        isBlind = false;
        isUntold = false;

        for (const observer of observers) {
          observer.session(getAnswer(who));
        }
      },
      miss: () => {
        isUntold = true;
      },
      hear: () => {
        isUntold = false;
      },
      signOut: () => {
        getSession()
          ?.end()
          .catch(() => {});
      },
      requestToken: () => {
        const session = getSession();

        session
          ?.getToken("api")
          .then(({ value }) => {
            if (value === session.principal.subject) {
              return;
            }

            problems.add(`${session.principal.subject} got ${value}'s token`);
          })
          .catch(() => {});
      },
      sync: () => {
        if (!isOpen) {
          return;
        }

        anchor.sync().catch(() => {});
      },
      answer: {
        read: (how: "now" | "then" | "fails") => {
          const read = takeFirst(reads);

          if (read === undefined) {
            return;
          }

          isBlind = how === "fails";

          if (how === "fails") {
            read.reject(new Error("offline"));
          } else {
            read.resolve(getAnswer(how === "now" ? stored.who : read.then));
          }
        },
        token: () => takeFirst(tokens)?.answer(),
        end: () => takeFirst(ends)?.answer(),
      },
      observe: () => {
        const shows =
          getSession()?.principal.subject ?? anchor.session.get().status;

        const isRight = shows === (stored.who ?? "signed-out");

        // A read that runs may still bring what was stored before.
        isUntold = isUntold && (!isRight || reads.length > 0);

        return {
          shows,
          isOpen,
          // A tab that nobody opened yet shows nothing at all.
          isBlind: !isOpen || isBlind || isUntold,
          isEnding: ends.length > 0,
          waiting: reads.length + ends.length,
        };
      },
    };
  };

  const tabs = {
    0: createTab(),
    1: createTab(),
    2: createTab(),
  } satisfies Record<Tab, unknown>;

  const all = Object.values(tabs);

  const settle = async () => {
    for (let turn = 0; turn < 30; turn += 1) {
      await Promise.resolve();
    }
  };

  const missOthers = (tab: Tab) => {
    for (const other of all) {
      if (other === tabs[tab]) {
        continue;
      }

      other.miss();
    }
  };

  const perform = (act: Exclude<Act, { op: "rest" }>) => {
    const tab = tabs[act.tab];

    if (act.op === "open") {
      opening = act.tab;
      tab.open();
    } else if (act.op === "sign in") {
      const { shows } = tab.observe();

      // Nobody hears of a login page before its tab opens again.
      if (
        stored.who !== act.who &&
        (shows === act.who || shows === "initializing")
      ) {
        missOthers(act.tab);
      }

      tab.signIn(act.who);
    } else if (act.op === "sign out") {
      tab.signOut();
    } else if (act.op === "sign out works") {
      const before = stored.who;
      const { shows } = tab.observe();

      tab.answer.end();

      if (before !== stored.who && shows === "signed-out") {
        late += 1;
      }
    } else if (act.op === "token") {
      tab.requestToken();
    } else if (act.op === "token works") {
      tab.answer.token();
    } else if (act.op === "read") {
      tab.answer.read(act.how);

      if (
        act.how === "fails" &&
        tab.observe().shows !== (stored.who ?? "signed-out")
      ) {
        missOthers(act.tab);
      }
    } else if (act.op === "sync") {
      tab.sync();
    } else {
      const deliver = takeFirst(mail[act.tab]);

      if (deliver === undefined) {
        return;
      }

      tab.hear();
      deliver();
    }
  };

  const isPerson = (shows: string) => shows === "ada" || shows === "bob";

  const play = async (act: Exclude<Act, { op: "rest" }>) => {
    const before = all.map((tab) => tab.observe().shows);

    perform(act);
    await settle();

    for (const [index, tab] of all.entries()) {
      const { shows } = tab.observe();

      const isNoticed =
        before[index] === "initializing"
          ? isPerson(shows)
          : shows !== before[index];

      if (!isNoticed) {
        continue;
      }

      // What a tab notices it has to tell, so from here on nobody has an excuse.
      for (const other of all) {
        if (other === tab) {
          continue;
        }

        other.hear();
      }
    }
  };

  const isAtRest = () =>
    TABS.every(
      (tab) => mail[tab].length === 0 && tabs[tab].observe().waiting === 0,
    );

  // Nobody does anything any more, and everything that is on its way arrives.
  const rest = async () => {
    for (let round = 0; round < MAX_ROUNDS && !isAtRest(); round += 1) {
      for (const tab of TABS) {
        for (let left = mail[tab].length; left > 0; left -= 1) {
          await play({ op: "message", tab });
        }
      }

      for (const tab of TABS) {
        for (let left = tabs[tab].observe().waiting; left > 0; left -= 1) {
          await play({ op: "sign out works", tab });
          await play({ op: "read", tab, how: "now" });
        }
      }
    }

    if (isAtRest()) {
      return;
    }

    problems.add("the tabs never come to rest");
  };

  return {
    act: (act: Act) => (act.op === "rest" ? rest() : play(act)),
    close: () => {
      for (const { anchor } of all) {
        anchor.dispose();
      }

      Object.assign(globalThis, { BroadcastChannel: real });
    },
    observe: () => ({
      problems: [...problems],
      stored: stored.who ?? "signed-out",
      tabs: all.map((tab) => tab.observe()),
      mail: Object.values(mail).flat().length,
      posted,
      late,
    }),
  };
};

type App = ReturnType<typeof createApp>;

const application = host<App, Act, null, ReturnType<App["observe"]>>({
  open: () => createApp(),
  act: async (app, act) => {
    await app.act(act);

    return null;
  },
  observe: (app) => app.observe(),
  close: (app) => app.close(),
});

// Somebody may sign in on a login page, and only then does its tab open again.
const getSignIns = (tab: Tab): Choice<Act>[] => [
  choice<Act>({ op: "sign in", tab, who: "ada" }, 5),
  choice<Act>({ op: "sign in", tab, who: "bob" }, 3),
];

const getClosedChoices = (tab: Tab): Choice<Act>[] => [
  ...getSignIns(tab),
  choice<Act>({ op: "open", tab }, 10),
];

const getOpenChoices = (tab: Tab): Choice<Act>[] => [
  ...getSignIns(tab),
  choice<Act>({ op: "sign out", tab }, 9),
  choice<Act>({ op: "sign out works", tab }, 5),
  choice<Act>({ op: "token", tab }, 2),
  choice<Act>({ op: "token works", tab }, 2),
  choice<Act>({ op: "read", tab, how: "now" }, 14),
  choice<Act>({ op: "read", tab, how: "then" }, 8),
  choice<Act>({ op: "read", tab, how: "fails" }, 2),
  choice<Act>({ op: "sync", tab }, 2),
  choice<Act>({ op: "message", tab }, 16),
  choice<Act>({ op: "rest", tab }, 1),
];

export default test<Act, undefined, { application: typeof application }>({
  id: "three-tabs",
  description:
    "Three tabs over one stored session, with slow messages, late reads and sign-outs that cross each other: all show who is stored once everything is heard, and then they are quiet.",
  maxSteps: 80,
  hosts: { application },
  cover: {
    "all show bob": 10,
    "all are signed out": 10,
    "the tabs disagree while a message is on its way": 20,
    "a sign-out waits while somebody else is stored": 2,
    "everything is heard, and nobody has an excuse": 20,
  },
  choices: ({ snapshots }) =>
    TABS.flatMap((tab) =>
      snapshots.application.tabs[tab]?.isOpen === true
        ? getOpenChoices(tab)
        : getClosedChoices(tab),
    ),
  act: ({ hosts }, act) => {
    hosts.application.send(act);
  },
  check: (world) => {
    const seen = world.snapshots.application;
    const shown = seen.tabs.map(({ shows }) => shows);
    const isSame = shown.every((one) => one === shown[0]);

    if (isSame && shown[0] === "bob") {
      world.collect("all show bob");
    }

    if (isSame && shown[0] === "signed-out") {
      world.collect("all are signed out");
    }

    if (!isSame && seen.mail > 0) {
      world.collect("the tabs disagree while a message is on its way");
    }

    if (
      seen.tabs.some(({ isEnding, shows }) => isEnding && shows !== seen.stored)
    ) {
      world.collect("a sign-out waits while somebody else is stored");
    }

    if (seen.late > 0) {
      world.collect("a sign-out lands where nobody is shown");
    }

    expect(seen.problems, "nobody gets what is somebody else's").toEqual([]);

    const isQuiet =
      seen.mail === 0 && seen.tabs.every(({ waiting }) => waiting === 0);

    if (isQuiet && seen.tabs.every(({ isBlind }) => !isBlind)) {
      world.collect("everything is heard, and nobody has an excuse");
    }

    // One tab that cannot know says nothing about the other one.
    assert(
      !isQuiet ||
        seen.tabs.every(
          ({ isBlind, shows }) => isBlind || shows === seen.stored,
        ),
      `everything is heard, ${seen.stored} is stored, and the tabs show ${shown.join(" and ")}`,
    );
  },
});
