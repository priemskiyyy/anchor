import { createFakeOktaAuth } from "src/fakeOktaAuth.fixture";
import { isUsableToken } from "src/utils/isUsableToken";
import { expect, test } from "vitest";

const { sdk } = createFakeOktaAuth();

test("a token that has not expired is usable", () => {
  expect(isUsableToken(sdk, { expiresAt: Number.MAX_SAFE_INTEGER })).toBe(true);
});

test("a token that is missing, has expired or does not say when is not usable", () => {
  expect(isUsableToken(sdk, undefined)).toBe(false);
  expect(isUsableToken(sdk, null)).toBe(false);
  expect(isUsableToken(sdk, "token.ada")).toBe(false);
  expect(isUsableToken(sdk, {})).toBe(false);
  expect(isUsableToken(sdk, { expiresAt: "tomorrow" })).toBe(false);
  expect(isUsableToken(sdk, { expiresAt: 0 })).toBe(false);
});
