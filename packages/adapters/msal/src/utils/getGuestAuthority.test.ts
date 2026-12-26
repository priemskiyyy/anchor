import { getGuestAuthority } from "src/utils/getGuestAuthority";
import { expect, test } from "vitest";

const account = {
  environment: "login.windows.net",
  homeAccountId: "ada.home-tenant",
  localAccountId: "ada",
  username: "ada@example.com",
};

test("a guest profile names its own tenant, which MSAL would not ask by itself", () => {
  expect(getGuestAuthority({ ...account, tenantId: "guest-tenant" })).toBe(
    "https://login.windows.net/guest-tenant/",
  );
});

test("the home profile, and an account outside of Microsoft Entra ID, leave the authority to MSAL", () => {
  expect(getGuestAuthority({ ...account, tenantId: "home-tenant" })).toBe(null);
  expect(getGuestAuthority({ ...account, tenantId: "" })).toBe(null);
  expect(
    getGuestAuthority({
      ...account,
      homeAccountId: "ada-b2c_1_signin.home-tenant",
      tenantId: "home-tenant",
    }),
  ).toBe(null);
});
