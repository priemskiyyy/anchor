import { getIdTokenError } from "src/utils/getIdTokenError";
import { expect, test } from "vitest";

test.each([
  "auth/user-token-expired",
  "auth/user-disabled",
  "auth/invalid-refresh-token",
])(
  "a credential refused with %s becomes INTERACTION_REQUIRED with the Firebase error as its cause",
  (code) => {
    const refused = { code };

    expect(getIdTokenError(refused)).toMatchObject({
      name: "AnchorError",
      code: "INTERACTION_REQUIRED",
      cause: refused,
    });
  },
);

test("any other failure is kept as Firebase threw it", () => {
  const offline = { code: "auth/network-request-failed" };
  const plain = new Error("boom");

  expect(getIdTokenError(offline)).toBe(offline);
  expect(getIdTokenError(plain)).toBe(plain);
  expect(getIdTokenError(null)).toBe(null);
});
