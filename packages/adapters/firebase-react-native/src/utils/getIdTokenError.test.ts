import { getIdTokenError } from "src/utils/getIdTokenError";
import { expect, test } from "vitest";

test.each([
  "auth/user-token-expired",
  "auth/invalid-user-token",
  "auth/user-disabled",
  "auth/user-not-found",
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

test("a native SDK that holds no user becomes SESSION_CHANGED with the Firebase error as its cause", () => {
  const missing = { code: "auth/no-current-user" };

  expect(getIdTokenError(missing)).toMatchObject({
    name: "AnchorError",
    code: "SESSION_CHANGED",
    cause: missing,
  });
});

test("any other failure is kept as React Native Firebase threw it", () => {
  const offline = { code: "auth/network-request-failed" };
  const plain = new Error("boom");

  expect(getIdTokenError(offline)).toBe(offline);
  expect(getIdTokenError(plain)).toBe(plain);
  expect(getIdTokenError(null)).toBe(null);
});
