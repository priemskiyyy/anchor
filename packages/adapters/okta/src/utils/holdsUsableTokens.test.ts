import { createFakeOktaAuth } from "src/fakeOktaAuth.fixture";
import { holdsUsableTokens } from "src/utils/holdsUsableTokens";
import { expect, test } from "vitest";

const { sdk } = createFakeOktaAuth();

const accessToken = { expiresAt: Number.MAX_SAFE_INTEGER };

const idToken = {
  idToken: "id.ada",
  claims: { sub: "ada" },
  expiresAt: Number.MAX_SAFE_INTEGER,
};

test("a state with two tokens that have not expired lacks nothing", () => {
  const authState = { isAuthenticated: false, accessToken, idToken };

  expect(holdsUsableTokens(sdk, authState)).toBe(true);
});

test("a state that lacks one of them, or holds an expired one, is refused", () => {
  const withoutAccessToken = { isAuthenticated: false, idToken };
  const withoutIdToken = { isAuthenticated: false, accessToken };

  const withExpiredToken = {
    isAuthenticated: false,
    accessToken: { expiresAt: 0 },
    idToken,
  };

  expect(holdsUsableTokens(sdk, withoutAccessToken)).toBe(false);
  expect(holdsUsableTokens(sdk, withoutIdToken)).toBe(false);
  expect(holdsUsableTokens(sdk, withExpiredToken)).toBe(false);
});
