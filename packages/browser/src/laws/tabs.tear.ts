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
 * Two tabs over one stored session. Each tab has an SDK that tells only its own page about a sign-in,
 * and the other one hears through `crossTab()`, whose messages take their time. Reads, tokens and
 * endings are answered whenever Tear says so, a read also with what was stored when it was asked.
 *
 * docs/browser-lifecycle.md and docs/race-conditions.md say what has to stay true: a token names who
 * asked for it, a sign-out ends only its own session, also when somebody else signed in from the other
 * tab, and once every message is heard and every read answered, both tabs show who is stored.
 *
 * Three limits follow from the rule in the docs that a tab posts when its status or key changes. The first
 * resolution of a tab posts nothing, so both have resolved before the story begins. Whoever signs in
 * again in a tab that still shows them changes nothing there, so the other tab hears nothing, although
 * it may have stored somebody else a moment before. And a sign-out that lands late, when its tab shows
 * nobody already, changes nothing there either, although it signs out who came back in the other tab.
 * And a tab whose read fails does not know what it should tell. The other one is `untold` until a
 * message reaches it or it reads.
 */

type Person = "ada" | "bob";
type Tab = 0 | 1;

type Act =
  | { op: "sign in"; tab: Tab; who: Person }
  | { op: "sign out"; tab: Tab }
  | { op: "sign out works"; tab: Tab }
  | { op: "token"; tab: Tab }
  | { op: "token works"; tab: Tab }
  | { op: "read"; tab: Tab; how: "now" | "then" | "fails" }
  | { op: "sync"; tab: Tab }
  | { op: "message"; tab: Tab };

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
  const mail: [(() => void)[], (() => void)[]] = [[], []];
  const real = globalThis.BroadcastChannel;
  let opened = 0;
  let posted = 0;

  // A message reaches the other tab on a later task, in the order in which it was sent.
  class Channel extends EventTarget {
    static other: Channel[] = [];
    #tab = opened;
    #isOpen = true;

    constructor() {
      super();
      opened += 1;
      Channel.other.push(this);
    }

    postMessage = (data: unknown) => {
      posted += 1;

      for (const channel of Channel.other) {
        if (channel === this) {
          continue;
        }

        mail[channel.#tab === 0 ? 0 : 1].push(() => {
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

        isUntold = isUntold && shows !== (stored.who ?? "signed-out");

        return {
          shows,
          isBlind: isBlind || isUntold,
          open: reads.length + ends.length,
        };
      },
    };
  };

  const tabs = [createTab(), createTab()] satisfies unknown[];

  const settle = async () => {
    for (let turn = 0; turn < 30; turn += 1) {
      await Promise.resolve();
    }
  };

  const start = async () => {
    for (const tab of tabs) {
      tab.anchor.start().catch(() => {});
      tab.answer.read("now");
    }

    await settle();
  };

  const isStarted = start();

  const perform = (act: Act) => {
    const tab = tabs[act.tab];

    if (tab === undefined) {
      return;
    }

    if (act.op === "sign in") {
      if (stored.who !== act.who && tab.observe().shows === act.who) {
        tabs[act.tab === 0 ? 1 : 0]?.miss();
      }

      tab.signIn(act.who);
    } else if (act.op === "sign out") {
      tab.signOut();
    } else if (act.op === "sign out works") {
      const { shows } = tab.observe();
      const before = stored.who;

      tab.answer.end();

      if (before !== stored.who && shows === "signed-out") {
        tabs[act.tab === 0 ? 1 : 0]?.miss();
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
        tabs[act.tab === 0 ? 1 : 0]?.miss();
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

  return {
    act: async (act: Act) => {
      await isStarted;
      perform(act);
      await settle();
    },
    close: () => {
      for (const { anchor } of tabs) {
        anchor.dispose();
      }

      Object.assign(globalThis, { BroadcastChannel: real });
    },
    observe: () => ({
      problems: [...problems],
      stored: stored.who ?? "signed-out",
      tabs: tabs.map((tab) => tab.observe()),
      mail: mail[0].length + mail[1].length,
      posted,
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

const TABS: Tab[] = [0, 1];

const CHOICES: Choice<Act>[] = TABS.flatMap((tab) => [
  choice<Act>({ op: "sign in", tab, who: "ada" }, 4),
  choice<Act>({ op: "sign in", tab, who: "bob" }, 5),
  choice<Act>({ op: "sign out", tab }, 6),
  choice<Act>({ op: "sign out works", tab }, 9),
  choice<Act>({ op: "token", tab }, 5),
  choice<Act>({ op: "token works", tab }, 5),
  choice<Act>({ op: "read", tab, how: "now" }, 14),
  choice<Act>({ op: "read", tab, how: "then" }, 8),
  choice<Act>({ op: "read", tab, how: "fails" }, 2),
  choice<Act>({ op: "sync", tab }, 2),
  choice<Act>({ op: "message", tab }, 16),
]);

export default test<Act, undefined, { application: typeof application }>({
  id: "two-tabs",
  description:
    "Two tabs over one stored session, with slow messages, late reads and sign-outs that cross each other: both show who is stored once everything is heard.",
  maxSteps: 40,
  hosts: { application },
  cover: {
    "both show bob": 10,
    "both are signed out": 10,
    "the tabs disagree while a message is on its way": 20,
    "a sign-out waits while somebody else is stored": 2,
  },
  choices: () => CHOICES,
  act: ({ hosts }, act) => {
    hosts.application.send(act);
  },
  check: (world) => {
    const seen = world.snapshots.application;
    const shown = seen.tabs.map(({ shows }) => shows);
    const isSame = shown.every((one) => one === shown[0]);

    if (isSame && shown[0] === "bob") {
      world.collect("both show bob");
    }

    if (isSame && shown[0] === "signed-out") {
      world.collect("both are signed out");
    }

    if (!isSame && seen.mail > 0) {
      world.collect("the tabs disagree while a message is on its way");
    }

    if (
      seen.tabs.some(({ open, shows }) => open > 0 && shows !== seen.stored)
    ) {
      world.collect("a sign-out waits while somebody else is stored");
    }

    expect(seen.problems, "nobody gets what is somebody else's").toEqual([]);

    const isQuiet =
      seen.mail === 0 && seen.tabs.every(({ open }) => open === 0);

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
