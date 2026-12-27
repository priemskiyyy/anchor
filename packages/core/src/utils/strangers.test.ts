import { createMockAdapter } from "src/mock/createMockAdapter";
import type { AnchorDiagnosticEvent } from "src/types/AnchorDiagnosticEvent";
import type { SessionAnswer } from "src/types/SessionAnswer";
import type { SessionState } from "src/types/SessionState";
import { Anchor } from "src/utils/Anchor";
import {
  signedIn,
  signedOut,
  tick,
  unreadable,
} from "src/utils/answers.fixture";
import type { User } from "src/utils/answers.fixture";
import { expect, test } from "vitest";

const FAILURE = new TypeError("The mapper cannot map this person.");

const start = async (
  answer: SessionAnswer<User>,
  hold: { read?: boolean; getToken?: boolean } = {},
) => {
  const mock = createMockAdapter<User, "api">({
    answer,
    tokens: { api: {} },
    hold,
  });

  const anchor = new Anchor({ adapter: mock.adapter });
  const started = anchor.start();

  if (hold.read === true) {
    mock.reads[0]?.settle();
  }

  await started;

  return { mock, anchor };
};

const getSession = <TUser, TProfile extends string>(
  state: SessionState<TUser, TProfile>,
) => {
  if (state.status !== "signed-in") {
    throw new Error(`Expected a session, got ${state.status}.`);
  }

  return state.session;
};

test("a push about somebody else whom the application cannot read takes the one who is shown off the screen", async () => {
  const { mock, anchor } = await start(signedIn("ada"), { getToken: true });
  const ada = getSession(anchor.session.get());
  const token = ada.getToken("api");
  const events: AnchorDiagnosticEvent[] = [];

  anchor.diagnostics.events.subscribe((event) => events.push(event));
  mock.push(unreadable("bob", FAILURE));

  expect(anchor.session.get()).toMatchObject({
    status: "unavailable",
    error: { code: "READ_FAILED", cause: FAILURE },
  });
  await expect(token).rejects.toMatchObject({ code: "SESSION_CHANGED" });
  expect(events.map(({ type, session }) => [type, session?.key])).toEqual([
    ["answer invalid", ada.key],
    ["session unavailable", ada.key],
  ]);
  await expect(ada.end()).resolves.toMatchObject({ local: "not-applicable" });
});

test("a read that names somebody else whom the application cannot read takes the one who is shown off the screen, and rejects", async () => {
  const { mock, anchor } = await start(signedIn("ada"));

  mock.change(unreadable("bob", FAILURE));

  await expect(anchor.sync()).rejects.toMatchObject({
    code: "READ_FAILED",
    cause: FAILURE,
  });
  expect(anchor.session.get()).toMatchObject({
    status: "unavailable",
    error: { code: "READ_FAILED" },
  });
});

test("an answer outside the contract about somebody else takes the one who is shown off the screen too", async () => {
  const { mock, anchor } = await start(signedIn("ada"));

  // @ts-expect-error An adapter written in JavaScript can answer anything.
  mock.push({ ...signedIn("bob"), guest: "no" });

  expect(anchor.session.get()).toMatchObject({
    status: "unavailable",
    error: { code: "INVALID_ANSWER" },
  });
});

test("an answer about the same person that the application cannot read keeps the session, also in another context", async () => {
  const { mock, anchor } = await start(signedIn("ada"));
  const state = anchor.session.get();

  mock.push(unreadable("ada", FAILURE));
  mock.push(unreadable("ada", FAILURE, "org_2"));

  await expect(anchor.sync()).rejects.toMatchObject({ code: "READ_FAILED" });
  expect(anchor.session.get()).toBe(state);
});

test("a failure that names nobody keeps the session: it does not say that anybody else is there", async () => {
  const { mock, anchor } = await start(signedIn("ada"), { read: true });
  const state = anchor.session.get();
  const synced = anchor.sync();

  mock.reads[1]?.fail(FAILURE);

  await expect(synced).rejects.toMatchObject({ code: "READ_FAILED" });
  // @ts-expect-error An adapter written in JavaScript can answer anything.
  mock.push({ status: "who knows", principal: signedIn("bob").principal });

  expect(anchor.session.get()).toBe(state);
});

test("an older read that names somebody else changes nothing after a newer push", async () => {
  const { mock, anchor } = await start(signedIn("ada"), { read: true });
  const synced = anchor.sync();

  mock.push(signedIn("grace"));

  const state = anchor.session.get();

  mock.reads[1]?.settle(unreadable("bob", FAILURE));
  await synced;

  expect(anchor.session.get()).toBe(state);
});

test("somebody else whom the application cannot read is nobody new while nobody is shown", async () => {
  const { mock, anchor } = await start(signedOut);

  mock.push(unreadable("bob", FAILURE));

  expect(anchor.session.get()).toEqual({ status: "signed-out" });
});

test("the next answer that can be read shows a new session, also of the person from before", async () => {
  const { mock, anchor } = await start(signedIn("ada"));
  const before = getSession(anchor.session.get());

  mock.push(unreadable("bob", FAILURE));
  mock.push(signedIn("ada"));

  const after = getSession(anchor.session.get());

  expect(after.user).toEqual({ name: "ada" });
  expect(after.key).not.toBe(before.key);
});

test("a person who was pushed while the adapter opened is never shown once the adapter named somebody else", async () => {
  const heard: string[] = [];

  const mock = createMockAdapter<User, "api">({
    hold: { read: true },
    onOpen: (observer) => {
      observer.session(signedIn("ada"));
      observer.session(unreadable("bob", FAILURE));
    },
  });

  const anchor = new Anchor({ adapter: mock.adapter });

  anchor.session.subscribe(() => {
    heard.push(anchor.session.get().status);
  });

  const started = anchor.start();

  await started;

  expect(heard).toEqual(["unavailable"]);

  mock.reads[0]?.settle(unreadable("bob", FAILURE));
  await tick();

  expect(heard).toEqual(["unavailable"]);
});

test("an older first read brings nobody after a push named somebody else, and brings the same person", async () => {
  const start = async (subject: string) => {
    const mock = createMockAdapter<User>({ hold: { read: true } });
    const anchor = new Anchor({ adapter: mock.adapter });
    const started = anchor.start();

    mock.push(unreadable("bob", FAILURE));
    mock.reads[0]?.settle(signedIn(subject));
    await started;

    return anchor.session.get();
  };

  expect(await start("ada")).toMatchObject({
    status: "unavailable",
    error: { code: "READ_FAILED", cause: FAILURE },
  });
  expect(getSession(await start("bob")).user).toEqual({ name: "bob" });
});

test("a listener of the diagnostics that brings somebody newer wins over the answer that names a stranger", async () => {
  const { mock, anchor } = await start(signedIn("ada"));

  anchor.diagnostics.events.subscribe(({ type }) => {
    if (type !== "answer invalid") {
      return;
    }

    mock.push(signedIn("grace"));
  });
  mock.push(unreadable("bob", FAILURE));

  expect(getSession(anchor.session.get()).user).toEqual({ name: "grace" });
});
