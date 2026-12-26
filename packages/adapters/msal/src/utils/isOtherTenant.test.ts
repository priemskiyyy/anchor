import { isOtherTenant } from "src/utils/isOtherTenant";
import { expect, test } from "vitest";

const account = {
  environment: "login.windows.net",
  homeAccountId: "ada.home",
  localAccountId: "ada",
  username: "ada@example.com",
};

test("a token of another tenant is not the session's", () => {
  expect(
    isOtherTenant({ tenantId: "home" }, { ...account, tenantId: "guest" }),
  ).toBe(true);
  expect(
    isOtherTenant({ tenantId: "guest" }, { ...account, tenantId: "guest" }),
  ).toBe(false);
});

test("an answer or an account without a tenant refuses nothing", () => {
  expect(isOtherTenant({}, { ...account, tenantId: "guest" })).toBe(false);
  expect(
    isOtherTenant({ tenantId: "" }, { ...account, tenantId: "guest" }),
  ).toBe(false);
  expect(
    isOtherTenant({ tenantId: "home" }, { ...account, tenantId: "" }),
  ).toBe(false);
});
