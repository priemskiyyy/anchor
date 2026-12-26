import { createMockAdapter } from "src/mock/createMockAdapter";
import type { AnchorSession } from "src/types/AnchorSession";
import type { EndResult } from "src/types/EndResult";
import { Anchor } from "src/utils/Anchor";
import { signedIn, tick } from "src/utils/answers.fixture";
import type { User } from "src/utils/answers.fixture";
import { afterEach, expect, test, vi } from "vitest";

afterEach(() => {
  vi.useRealTimers();
});

const start = async (hold: { read?: boolean; end?: boolean } = {}) => {
  const mock = createMockAdapter<User, "api">({
    answer: signedIn("ada"),
    tokens: { api: {} },
    hold,
  });

  const anchor = new Anchor({ adapter: mock.adapter });
  const started = anchor.start();

  mock.reads[0]?.settle();
  await started;

  return { mock, anchor };
};

const getSignedInSession = (
  anchor: Anchor<User, unknown, "api">,
): AnchorSession<User, "api"> => {
  const state = anchor.session.get();

  if (state.status !== "signed-in") {
    throw new Error(`Expected a session, got ${state.status}.`);
  }

  return state.session;
};

test("an end whose local step completed is the evidence: the state is signed out before the provider says so", async () => {
  const { mock, anchor } = await start();

  await expect(getSignedInSession(anchor).end()).resolves.toEqual({
    local: "completed",
    remote: "not-applicable",
    navigation: null,
  });
  expect(anchor.session.get()).toEqual({ status: "signed-out" });
  expect(
    mock.ends.map(({ request }) => request.session.principal.subject),
  ).toEqual(["ada"]);
  expect(mock.reads).toHaveLength(1);
});

test("an end whose local step did not complete keeps the session usable and reads to reconcile", async () => {
  const { mock, anchor } = await start({ read: true, end: true });
  const session = getSignedInSession(anchor);
  const ending = session.end();

  mock.ends[0]?.settle({
    local: "unknown",
    remote: "completed",
    navigation: null,
  });

  await expect(ending).resolves.toMatchObject({ local: "unknown" });
  expect(mock.reads).toHaveLength(2);

  mock.reads[1]?.settle();
  await tick();

  expect(getSignedInSession(anchor).key).toBe(session.key);
  await expect(session.getToken("api")).resolves.toMatchObject({
    value: "api:ada:1",
  });
});

test("an end the provider must finish in a page hands the page to the caller", async () => {
  const { mock, anchor } = await start({ end: true });
  const ending = getSignedInSession(anchor).end();

  mock.ends[0]?.settle({
    local: "completed",
    remote: "unknown",
    navigation: { url: "https://example.auth0.com/v2/logout" },
  });

  await expect(ending).resolves.toEqual({
    local: "completed",
    remote: "unknown",
    navigation: { url: "https://example.auth0.com/v2/logout" },
  });
  expect(anchor.session.get()).toEqual({ status: "signed-out" });
});

test("a failed end leaves the session signed in, rejects END_FAILED and reads to reconcile", async () => {
  const { mock, anchor } = await start({ read: true, end: true });
  const session = getSignedInSession(anchor);
  const ending = session.end();

  mock.ends[0]?.fail(new TypeError("fetch failed"));

  await expect(ending).rejects.toMatchObject({ code: "END_FAILED" });
  expect(anchor.session.get()).toMatchObject({
    status: "signed-in",
    session: { key: session.key },
  });
  expect(mock.reads).toHaveLength(2);
});

test("two ends of one session share one adapter call and one result", async () => {
  const { mock, anchor } = await start({ end: true });
  const session = getSignedInSession(anchor);
  const first = session.end();
  const second = session.end();

  mock.ends[0]?.settle();

  expect(second).toBe(first);
  await expect(first).resolves.toMatchObject({ local: "completed" });
  expect(mock.ends).toHaveLength(1);
});

test("an adapter without end refuses to end with UNSUPPORTED and leaves the session alone", async () => {
  const mock = createMockAdapter<User>({ answer: signedIn("ada"), end: false });
  const anchor = new Anchor({ adapter: mock.adapter });

  await anchor.start();

  const state = anchor.session.get();

  if (state.status !== "signed-in") {
    throw new Error("Expected a session.");
  }

  await expect(state.session.end()).rejects.toMatchObject({
    code: "UNSUPPORTED",
  });
  expect(anchor.session.get()).toBe(state);
});

const COMPLETED = {
  local: "completed",
  remote: "completed",
  navigation: null,
} satisfies EndResult;

test("somebody who signs in while a session ends is found, although the read that saw them began before the end", async () => {
  const { mock, anchor } = await start({ read: true, end: true });
  const ending = getSignedInSession(anchor).end();

  mock.change(signedIn("grace"));
  mock.invalidate();
  mock.ends[0]?.settle(COMPLETED);
  await ending;

  expect(anchor.session.get()).toEqual({ status: "signed-out" });

  mock.reads[1]?.settle();
  await tick();
  mock.reads[2]?.settle();
  await tick();

  expect(getSignedInSession(anchor).principal.subject).toBe("grace");
  expect(mock.reads).toHaveLength(3);
});

test("a sync() after a sign-in, made while the session before it ends, resolves with who signed in", async () => {
  const { mock, anchor } = await start({ read: true, end: true });
  const ending = getSignedInSession(anchor).end();

  mock.change(signedIn("grace"));

  const synced = anchor
    .sync()
    .then(() => getSignedInSession(anchor).principal.subject);

  mock.ends[0]?.settle(COMPLETED);
  await ending;
  mock.reads[1]?.settle();
  await tick();
  mock.reads[2]?.settle();

  await expect(synced).resolves.toBe("grace");
});

test("an end that nobody asked anything beside reads nothing", async () => {
  const { mock, anchor } = await start();

  await getSignedInSession(anchor).end();
  await tick();

  expect(anchor.session.get()).toEqual({ status: "signed-out" });
  expect(mock.reads).toHaveLength(1);
});

test("an end that completes after its timeout is read once, so nobody stays signed in on the screen", async () => {
  vi.useFakeTimers();

  const { mock, anchor } = await start({ end: true });

  const ending = expect(getSignedInSession(anchor).end()).rejects.toMatchObject(
    { code: "TIMEOUT" },
  );

  await vi.advanceTimersByTimeAsync(10_000);
  await ending;

  expect(anchor.session.get().status).toBe("signed-in");
  expect(mock.reads).toHaveLength(2);

  mock.ends[0]?.settle();
  await vi.advanceTimersByTimeAsync(0);

  expect(anchor.session.get()).toEqual({ status: "signed-out" });
  expect(mock.reads).toHaveLength(3);
});

test("an end that completes late while the next one runs leaves the reading to that one", async () => {
  vi.useFakeTimers();

  const { mock, anchor } = await start({ end: true });
  const session = getSignedInSession(anchor);
  const late = session.end().catch(() => null);

  await vi.advanceTimersByTimeAsync(10_000);
  await late;

  const next = session.end();

  mock.ends[0]?.settle();
  await vi.advanceTimersByTimeAsync(0);

  expect(mock.reads).toHaveLength(2);

  mock.ends[1]?.settle();

  await expect(next).resolves.toMatchObject({ local: "not-applicable" });
  await vi.advanceTimersByTimeAsync(0);

  expect(anchor.session.get()).toEqual({ status: "signed-out" });
  expect(mock.reads).toHaveLength(3);
});

test("an end that fails after its timeout asks the provider for nothing more", async () => {
  vi.useFakeTimers();

  const { mock, anchor } = await start({ end: true });

  const late = getSignedInSession(anchor)
    .end()
    .catch(() => null);

  await vi.advanceTimersByTimeAsync(10_000);
  await late;
  mock.ends[0]?.fail(new Error("aborted"));
  await vi.advanceTimersByTimeAsync(0);

  expect(getSignedInSession(anchor).principal.subject).toBe("ada");
  expect(mock.reads).toHaveLength(2);
});

test("an end of a replaced session that took the next one along is noticed", async () => {
  const { mock, anchor } = await start({ end: true });
  const ending = getSignedInSession(anchor).end();

  mock.push(signedIn("grace"));
  mock.change({ status: "signed-out" });
  mock.ends[0]?.settle(COMPLETED);
  await ending;
  await tick();

  expect(anchor.session.get()).toEqual({ status: "signed-out" });
  expect(mock.reads).toHaveLength(2);
});

test("an end of a replaced session that lands while nobody is shown repeats the read that may still have seen the next one", async () => {
  const { mock, anchor } = await start({ read: true, end: true });
  const ending = getSignedInSession(anchor).end();

  mock.push({ status: "signed-out" });
  mock.change(signedIn("ada"));

  const synced = anchor.sync();

  mock.change({ status: "signed-out" });
  mock.ends[0]?.settle(COMPLETED);
  await ending;

  // It was asked while Ada was signed in again.
  mock.reads[1]?.settle(signedIn("ada"));
  await synced;
  mock.reads[2]?.settle();
  await tick();

  expect(anchor.session.get()).toEqual({ status: "signed-out" });
  expect(mock.reads).toHaveLength(3);
});

test("an end whose provider reported the sign-out first reads nothing, and neither does one that ended nothing", async () => {
  const { mock, anchor } = await start({ end: true });
  const ending = getSignedInSession(anchor).end();

  mock.push({ status: "signed-out" });
  mock.ends[0]?.settle(COMPLETED);
  await ending;
  await tick();

  expect(mock.reads).toHaveLength(1);

  mock.push(signedIn("ada"));

  const replaced = getSignedInSession(anchor).end();

  mock.push(signedIn("grace"));
  mock.ends[1]?.settle();
  await expect(replaced).resolves.toMatchObject({ local: "not-applicable" });
  await tick();

  expect(getSignedInSession(anchor).principal.subject).toBe("grace");
  expect(mock.reads).toHaveLength(1);
});
