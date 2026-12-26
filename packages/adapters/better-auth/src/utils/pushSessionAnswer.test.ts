import { pushSessionAnswer } from "src/utils/pushSessionAnswer";
import { expect, test, vi } from "vitest";

test("an answer is pushed to the observer as it is", () => {
  const observer = { session: vi.fn(), invalidate: vi.fn() };

  pushSessionAnswer(observer, () => ({ status: "signed-out" }));

  expect(observer.session.mock.calls).toEqual([[{ status: "signed-out" }]]);
});

test("an answer that cannot be made is dropped, and asks for no read, whose fetch would push again", () => {
  const observer = { session: vi.fn(), invalidate: vi.fn() };

  expect(() =>
    pushSessionAnswer(observer, () => {
      throw new Error("The mapper failed.");
    }),
  ).not.toThrow();
  expect(observer.session.mock.calls).toEqual([]);
  expect(observer.invalidate.mock.calls).toEqual([]);
});
