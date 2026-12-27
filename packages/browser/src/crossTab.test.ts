import { Anchor } from "@priemskiyyy/anchor";
import type { EndResult, SessionAnswer } from "@priemskiyyy/anchor";
import { createMockAdapter } from "@priemskiyyy/anchor/mock";
import { crossTab } from "src/crossTab";
import { createFakeBroadcastChannel } from "src/fakeBroadcastChannel.fixture";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

type User = { name: string };

const signedIn = (subject: string, name = subject): SessionAnswer<User> => ({
  status: "signed-in",
  principal: { authority: "https://login.example.com", subject, tenant: null },
  user: { name },
  context: null,
  guest: false,
  impersonated: false,
});

const actionRequired = (subject: string): SessionAnswer<User> => ({
  status: "action-required",
  action: { kind: "accept-terms" },
  principal: { authority: "https://login.example.com", subject, tenant: null },
  user: { name: subject },
  context: null,
  guest: false,
  impersonated: false,
});

const fake = createFakeBroadcastChannel();

// Every other message task has run once a macrotask does.
const tick = () =>
  new Promise((resolve) => {
    setTimeout(resolve, 0);
  });

// Another tab of the application, seen from this one.
const openChannel = (name: string) => new BroadcastChannel(name);

beforeEach(() => {
  vi.stubGlobal("BroadcastChannel", fake.FakeBroadcastChannel);
});

afterEach(() => {
  for (const channel of fake.open) {
    channel.close();
  }

  vi.unstubAllGlobals();
});

test("through the real BroadcastChannel, another tab's invalidation reads the session again", async () => {
  vi.unstubAllGlobals();

  const mock = createMockAdapter<User>({ answer: { status: "signed-out" } });
  const other = new BroadcastChannel("anchor:real");

  const anchor = new Anchor({
    adapter: mock.adapter,
    hints: [crossTab({ name: "real" })],
  });

  await anchor.start();
  other.postMessage("invalidate");

  await expect.poll(() => mock.reads.length).toBe(2);
  other.close();
  anchor.dispose();
});

test("another tab's invalidation reads the session again", async () => {
  const mock = createMockAdapter<User>({ answer: { status: "signed-out" } });

  const anchor = new Anchor({
    adapter: mock.adapter,
    hints: [crossTab({ name: "dashboard" })],
  });

  await anchor.start();
  openChannel("anchor:dashboard").postMessage("invalidate");
  await tick();

  expect(mock.reads).toHaveLength(2);
  anchor.dispose();
});

test("a message on another name, or any other message, reads nothing", async () => {
  const mock = createMockAdapter<User>({ answer: { status: "signed-out" } });

  const anchor = new Anchor({
    adapter: mock.adapter,
    hints: [crossTab({ name: "dashboard" })],
  });

  await anchor.start();
  openChannel("anchor:billing").postMessage("invalidate");
  openChannel("anchor:dashboard").postMessage({ status: "signed-out" });
  await tick();

  expect(mock.reads).toHaveLength(1);
  anchor.dispose();
});

const collectMessages = () => {
  const messages: unknown[] = [];

  openChannel("anchor:dashboard").addEventListener("message", ({ data }) =>
    messages.push(data),
  );

  return messages;
};

test("a first session and each later change of this tab's status or key tell the other tabs to read, a user update does not, and the message is only a reason", async () => {
  const mock = createMockAdapter<User>({ answer: signedIn("ada") });
  const messages = collectMessages();

  const anchor = new Anchor({
    adapter: mock.adapter,
    hints: [crossTab({ name: "dashboard" })],
  });

  await anchor.start();
  await tick();

  expect(messages).toEqual(["invalidate"]);

  mock.push(signedIn("ada", "Ada Lovelace"));
  await tick();

  expect(messages).toHaveLength(1);

  mock.push(signedIn("grace"));
  mock.push(actionRequired("grace"));
  mock.push({ status: "signed-out" });
  await tick();

  expect(messages).toEqual([
    "invalidate",
    "invalidate",
    "invalidate",
    "invalidate",
  ]);
  anchor.dispose();
});

test("a tab that finds nobody at its start, or cannot tell, has no news for the others", async () => {
  const messages = collectMessages();
  const nobody = createMockAdapter<User>({ answer: { status: "signed-out" } });

  const unreachable = createMockAdapter<User>({ hold: { read: true } });

  const tabs = [nobody, unreachable].map(
    ({ adapter }) =>
      new Anchor({ adapter, hints: [crossTab({ name: "dashboard" })] }),
  );

  const started = tabs.map((tab) => tab.start());

  unreachable.reads[0]?.fail(new Error("offline"));
  await Promise.all(started);
  await tick();

  expect(tabs.map((tab) => tab.session.get().status)).toEqual([
    "signed-out",
    "unavailable",
  ]);
  expect(messages).toEqual([]);

  for (const tab of tabs) {
    tab.dispose();
  }
});

test("a tab that comes back from a login page tells a tab that shows nobody", async () => {
  const first = createMockAdapter<User>({ answer: { status: "signed-out" } });
  const second = createMockAdapter<User>({ answer: signedIn("ada") });

  const [waiting, returning] = [first, second].map(
    ({ adapter }) =>
      new Anchor({ adapter, hints: [crossTab({ name: "dashboard" })] }),
  );

  await waiting?.start();
  first.change(signedIn("ada"));
  await returning?.start();
  await tick();

  expect(waiting?.session.get()).toMatchObject({
    status: "signed-in",
    session: { principal: { subject: "ada" } },
  });
  waiting?.dispose();
  returning?.dispose();
});

test("a sign-out that lands late in a tab that shows nobody already tells the others, one message each", async () => {
  const mock = createMockAdapter<User>({
    answer: signedIn("ada"),
    hold: { end: true },
  });

  const messages = collectMessages();

  const anchor = new Anchor({
    adapter: mock.adapter,
    hints: [crossTab({ name: "dashboard" })],
  });

  await anchor.start();

  const state = anchor.session.get();
  const late = state.status === "signed-in" ? state.session.end() : null;

  mock.push({ status: "signed-out" });
  await tick();
  messages.splice(0);
  mock.ends[0]?.settle({
    local: "completed",
    remote: "completed",
    navigation: null,
  });
  await late;
  await tick();

  expect(messages).toEqual(["invalidate"]);
  anchor.dispose();
});

test("three tabs follow a login page, a sign-out and one that lands late, and come to rest after each: a tab tells what it notices once, and a message that changes nothing is answered by nobody", async () => {
  const messages = collectMessages();

  const createTab = () => {
    const mock = createMockAdapter<User>({
      answer: { status: "signed-out" },
      hold: { end: true },
    });

    const anchor = new Anchor({
      adapter: mock.adapter,
      hints: [crossTab({ name: "dashboard" })],
    });

    return { mock, anchor };
  };

  const first = createTab();
  const second = createTab();
  const third = createTab();
  const tabs = [first, second, third];

  const store = (answer: SessionAnswer<User>) => {
    for (const { mock } of tabs) {
      mock.change(answer);
    }
  };

  const end = ({ anchor }: ReturnType<typeof createTab>) => {
    const state = anchor.session.get();

    return state.status === "signed-in" ? state.session.end() : null;
  };

  // Everything that is on its way has arrived long before the last of these. Tabs that answer each other would never end.
  const rest = async () => {
    for (let turn = 0; turn < 20 && messages.length < 100; turn += 1) {
      await tick();
    }

    return {
      shown: tabs.map(({ anchor }) => anchor.session.get().status),
      told: messages.splice(0).length,
      reads: tabs.map(({ mock }) => mock.reads.splice(0).length),
    };
  };

  const completed: EndResult = {
    local: "completed",
    remote: "completed",
    navigation: null,
  };

  await first.anchor.start();
  await second.anchor.start();

  expect(await rest()).toMatchObject({ told: 0, reads: [1, 1, 0] });

  store(signedIn("ada"));
  await third.anchor.start();

  expect(await rest()).toMatchObject({
    shown: ["signed-in", "signed-in", "signed-in"],
    told: 3,
  });

  // One more page of somebody who is signed in everywhere costs each other tab one read.
  const page = createTab();

  page.mock.change(signedIn("ada"));
  await page.anchor.start();

  expect(await rest()).toMatchObject({ told: 1, reads: [1, 1, 1] });

  page.anchor.dispose();

  const late = end(second);
  const inTime = end(first);

  store({ status: "signed-out" });
  first.mock.ends[0]?.settle(completed);
  await inTime;

  expect(await rest()).toMatchObject({
    shown: ["signed-out", "signed-out", "signed-out"],
    told: 3,
  });

  // Ada is back in the third tab, and before anybody hears it the old sign-out of the second one lands.
  store({ status: "signed-out" });
  third.mock.push(signedIn("ada"));
  third.mock.change({ status: "signed-out" });
  second.mock.ends[0]?.settle(completed);
  await late;

  expect(third.anchor.session.get().status).toBe("signed-in");
  expect(await rest()).toMatchObject({
    shown: ["signed-out", "signed-out", "signed-out"],
    told: 3,
  });
  expect(await rest()).toMatchObject({ told: 0, reads: [0, 0, 0] });

  for (const { anchor } of tabs) {
    anchor.dispose();
  }
});

test("a sign-out in one tab reaches another tab whose SDK emits nothing", async () => {
  const first = createMockAdapter<User>({ answer: signedIn("ada") });
  const second = createMockAdapter<User>({ answer: signedIn("ada") });

  const firstTab = new Anchor({
    adapter: first.adapter,
    hints: [crossTab({ name: "dashboard" })],
  });

  const secondTab = new Anchor({
    adapter: second.adapter,
    hints: [crossTab({ name: "dashboard" })],
  });

  await firstTab.start();
  await secondTab.start();
  second.change({ status: "signed-out" });
  first.push({ status: "signed-out" });
  await tick();

  expect(secondTab.session.get()).toEqual({ status: "signed-out" });
  firstTab.dispose();
  secondTab.dispose();
});

test("removing the hint unsubscribes from the session and its late ends, and closes its channel", () => {
  const unsubscribe = vi.fn();
  const stopLateEnds = vi.fn();

  const remove = crossTab({ name: "dashboard" })({
    sync: () => {},
    session: {
      get: () => ({ status: "signed-out", key: null }),
      subscribe: () => unsubscribe,
    },
    onLateEnd: () => stopLateEnds,
  });

  expect([...fake.open].map(({ name }) => name)).toEqual(["anchor:dashboard"]);

  remove();

  expect(unsubscribe).toHaveBeenCalledTimes(1);
  expect(stopLateEnds).toHaveBeenCalledTimes(1);
  expect(fake.open.size).toBe(0);
});

test("a target of an older core, which has no late ends, is enough", () => {
  const remove = crossTab({ name: "dashboard" })({
    sync: () => {},
    session: {
      get: () => ({ status: "signed-out", key: null }),
      subscribe: () => () => {},
    },
  });

  expect(remove).not.toThrow();
});

test("where there is no BroadcastChannel, it installs nothing and the Anchor starts", async () => {
  vi.stubGlobal("BroadcastChannel", undefined);

  const mock = createMockAdapter<User>({ answer: { status: "signed-out" } });

  const anchor = new Anchor({
    adapter: mock.adapter,
    hints: [crossTab({ name: "dashboard" })],
  });

  await anchor.start();

  expect(anchor.session.get()).toEqual({ status: "signed-out" });
});
