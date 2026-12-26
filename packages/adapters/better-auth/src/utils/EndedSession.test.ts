import { EndedSession } from "src/utils/EndedSession";
import { expect, test } from "vitest";

const createSession = (id: string) => ({
  user: {
    id: "user_ada",
    name: "Ada",
    email: "ada@example.com",
    emailVerified: true,
  },
  session: { id },
});

test("the session that was ended is no session any more, and a new login of the same user is one", () => {
  const ended = new EndedSession();
  const first = createSession("session_1");
  const second = createSession("session_2");

  expect(ended.exclude(first)).toBe(first);

  ended.note(first);

  expect(ended.exclude(first)).toBe(null);
  expect(ended.exclude(second)).toBe(second);
  expect(ended.exclude(null)).toBe(null);
});

test("ending nothing leaves what was ended before", () => {
  const ended = new EndedSession();
  const first = createSession("session_1");

  ended.note(first);
  ended.note(null);

  expect(ended.exclude(first)).toBe(null);
});

test("a fetch from before two endings brings neither of the ended sessions back", () => {
  const ended = new EndedSession();
  const first = createSession("session_1");
  const second = createSession("session_2");

  ended.note(first);
  ended.note(second);

  expect(ended.exclude(first)).toBe(null);
  expect(ended.exclude(second)).toBe(null);
});
