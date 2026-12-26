import { idToken } from "src/idToken";
import { expect, test } from "vitest";

test("the profile mints the user's ID token, and is frozen", () => {
  expect(idToken()).toEqual({ kind: "id-token" });
  expect(Object.isFrozen(idToken())).toBe(true);
});
