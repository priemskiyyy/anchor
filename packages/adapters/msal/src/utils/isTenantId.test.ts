import { isTenantId } from "src/utils/isTenantId";
import { expect, test } from "vitest";

test("a tenant of Microsoft Entra ID is a GUID", () => {
  expect(isTenantId("2d6e8a41-7b3c-4f5e-a1d2-c3b4a5968778")).toBe(true);
  expect(isTenantId("2D6E8A41-7B3C-4F5E-A1D2-C3B4A5968778")).toBe(true);
});

test("the policy that MSAL takes for Azure AD B2C, and no tenant at all, are none", () => {
  expect(isTenantId("B2C_1_signin")).toBe(false);
  expect(isTenantId("")).toBe(false);
});
