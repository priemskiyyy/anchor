import { isOtherTenant } from "src/utils/isOtherTenant";
import { expect, test } from "vitest";

const HOME = "8f0b5f2e-6c7d-4d0f-9e33-5b6a2f6c1a11";

const GUEST = "2d6e8a41-7b3c-4f5e-a1d2-c3b4a5968778";

const account = {
  environment: "login.windows.net",
  homeAccountId: `ada.${HOME}`,
  localAccountId: "ada",
  username: "ada@example.com",
};

test("a token of another tenant is not the session's", () => {
  expect(
    isOtherTenant({ tenantId: HOME }, { ...account, tenantId: GUEST }),
  ).toBe(true);
  expect(
    isOtherTenant({ tenantId: GUEST }, { ...account, tenantId: GUEST }),
  ).toBe(false);
});

test("an answer or an account without a tenant refuses nothing", () => {
  expect(isOtherTenant({}, { ...account, tenantId: GUEST })).toBe(false);
  expect(isOtherTenant({ tenantId: "" }, { ...account, tenantId: GUEST })).toBe(
    false,
  );
  expect(isOtherTenant({ tenantId: HOME }, { ...account, tenantId: "" })).toBe(
    false,
  );
});

test("the policy of an Azure AD B2C account is no tenant to compare", () => {
  expect(
    isOtherTenant({ tenantId: HOME }, { ...account, tenantId: "B2C_1_signin" }),
  ).toBe(false);
});
