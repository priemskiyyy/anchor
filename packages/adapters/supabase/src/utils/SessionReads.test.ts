import type { SessionAnswer } from "@priemskiyyy/anchor";
import { createFakeSupabase } from "src/fakeSupabase.fixture";
import { SessionReads } from "src/utils/SessionReads";
import { expect, test, vi } from "vitest";

const createReads = () => {
  const fake = createFakeSupabase();
  const held: { answer: () => void; fail: (error: Error) => void }[] = [];
  const pushes: SessionAnswer<string>[] = [];

  vi.spyOn(fake.sdk.auth, "getSession").mockImplementation(async () => {
    await new Promise<void>((resolve, reject) => {
      held.push({ answer: resolve, fail: reject });
    });

    return { data: { session: fake.current() }, error: null };
  });

  const reads = new SessionReads<string>({
    sdk: fake.sdk,
    observer: {
      session: (answer) => pushes.push(answer),
      invalidate: () => {},
    },
    mapUser: ({ id }) => id,
  });

  return {
    fake,
    reads,
    pushes,
    answer: () => held.shift()?.answer(),
    fail: (error: Error) => held.shift()?.fail(error),
  };
};

const createAbortedSignal = () => {
  const controller = new AbortController();

  controller.abort();

  return controller.signal;
};

const ADA = {
  status: "signed-in",
  principal: { authority: "supabase", subject: "ada", tenant: null },
  user: "ada",
  context: null,
  guest: false,
  impersonated: false,
};

test("an answer that Anchor still waits for is returned and not pushed", async () => {
  const { fake, reads, pushes, answer } = createReads();

  fake.signIn("ada");

  const read = reads.read({ signal: new AbortController().signal });

  answer();

  await expect(read).resolves.toEqual(ADA);
  expect(pushes).toEqual([]);
});

test("an answer after Anchor stopped waiting is pushed, whether it is a session or a sign-out", async () => {
  const { fake, reads, pushes, answer } = createReads();
  const signedOut = reads.read({ signal: createAbortedSignal() });

  answer();
  await signedOut;
  fake.signIn("ada");

  const signedIn = reads.read({ signal: createAbortedSignal() });

  answer();
  await signedIn;

  expect(pushes).toEqual([{ status: "signed-out" }, ADA]);
});

test("a late answer is dropped once something newer happened", async () => {
  const { fake, reads, pushes, answer } = createReads();

  fake.signIn("ada");

  const read = reads.read({ signal: createAbortedSignal() });

  reads.noteChange();
  answer();
  await read;

  expect(pushes).toEqual([]);
});

test("of two late answers only the one of the newer read is pushed", async () => {
  const { fake, reads, pushes, answer } = createReads();
  const first = reads.read({ signal: createAbortedSignal() });
  const second = reads.read({ signal: createAbortedSignal() });

  answer();
  await first;

  expect(pushes).toEqual([]);

  fake.signIn("ada");
  answer();
  await second;

  expect(pushes).toEqual([ADA]);
});

test("a late error proves nothing, so nothing is pushed", async () => {
  const { reads, pushes, fail } = createReads();
  const failure = new Error("The storage cannot be read.");
  const read = reads.read({ signal: createAbortedSignal() });

  fail(failure);

  await expect(read).rejects.toBe(failure);
  expect(pushes).toEqual([]);
});
