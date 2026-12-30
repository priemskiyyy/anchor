import { getRefreshError } from "src/utils/getRefreshError";
import { expect, test } from "vitest";

test.each([
  "refresh_token_not_found",
  "refresh_token_already_used",
  "session_expired",
  "user_banned",
  "user_not_found",
])(
  "a session refused with %s becomes INTERACTION_REQUIRED with the Supabase error as its cause",
  (code) => {
    const refused = { name: "AuthApiError", status: 400, code };

    expect(getRefreshError(refused)).toMatchObject({
      name: "AnchorError",
      code: "INTERACTION_REQUIRED",
      cause: refused,
    });
  },
);

test("a session that Supabase Auth no longer holds becomes INTERACTION_REQUIRED", () => {
  const missing = { name: "AuthSessionMissingError", status: 400 };

  expect(getRefreshError(missing)).toMatchObject({
    code: "INTERACTION_REQUIRED",
    cause: missing,
  });
});

test("any other failure is kept as supabase-js answered it", () => {
  const offline = { name: "AuthRetryableFetchError", status: 0 };
  const limited = { name: "AuthApiError", code: "over_request_rate_limit" };
  const plain = new Error("boom");

  expect(getRefreshError(offline)).toBe(offline);
  expect(getRefreshError(limited)).toBe(limited);
  expect(getRefreshError(plain)).toBe(plain);
  expect(getRefreshError(null)).toBe(null);
  expect(getRefreshError("boom")).toBe("boom");
});
