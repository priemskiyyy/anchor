import { isSameIdToken } from "src/utils/isSameIdToken";
import { expect, test } from "vitest";

const first = { sub: "auth0|ada", __raw: "id.1" };
const second = { sub: "auth0|ada", __raw: "id.2" };

test("two claims are the same ID token when auth0-spa-js kept the same token for both", () => {
  expect(isSameIdToken(first, { ...first })).toBe(true);
  expect(isSameIdToken(first, second)).toBe(false);
});

test("claims without their token are never the same", () => {
  expect(isSameIdToken({ sub: "auth0|ada" }, { sub: "auth0|ada" })).toBe(false);
  expect(isSameIdToken(first, { sub: "auth0|ada" })).toBe(false);
});
