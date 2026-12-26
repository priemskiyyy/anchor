import { isStranded } from "src/utils/isStranded";
import { expect, test } from "vitest";

const accessToken = {
  accessToken: "access.ada",
  tokenType: "Bearer",
  expiresAt: 1_700_003_600,
};

const idToken = { idToken: "id.ada", claims: { sub: "00u_ada" } };

const refreshToken = { refreshToken: "refresh.ada" };

test("a refresh token without either of the other two is stranded", () => {
  expect(isStranded({ refreshToken })).toBe(true);
  expect(isStranded({ refreshToken, accessToken })).toBe(true);
  expect(isStranded({ refreshToken, idToken })).toBe(true);
});

test("a complete login, and one without a refresh token, are not", () => {
  expect(isStranded({ refreshToken, accessToken, idToken })).toBe(false);
  expect(isStranded({ idToken })).toBe(false);
  expect(isStranded({})).toBe(false);
});
