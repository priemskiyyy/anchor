import { AUTHORITY, unreadable } from "src/utils/answers.fixture";
import { getNamedPrincipal } from "src/utils/internal/answers/getNamedPrincipal";
import { expect, test } from "vitest";

const getNamed = (answer: unknown) =>
  // @ts-expect-error An adapter written in JavaScript can answer anything.
  getNamedPrincipal(answer);

const principal = { authority: AUTHORITY, subject: "bob", tenant: null };

test("an answer names its principal, whatever else is wrong with it", () => {
  expect(
    getNamedPrincipal(unreadable("bob", new Error("The mapper failed."))),
  ).toEqual(principal);
  expect(getNamed({ status: "action-required", principal })).toEqual(principal);
});

test.each([
  ["nothing", null],
  ["a sign-out", { status: "signed-out", principal }],
  ["a status outside the contract", { status: "who knows", principal }],
  ["no principal", { status: "signed-in" }],
  ["half a principal", { status: "signed-in", principal: { subject: "bob" } }],
])("%s names nobody", (_, answer) => {
  expect(getNamed(answer)).toBe(null);
});
