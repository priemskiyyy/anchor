import { getGuestAuthority } from "src/utils/getGuestAuthority";
import { expect, test } from "vitest";

const account = {
  environment: "login.windows.net",
  homeAccountId: "ada.8f0b5f2e-6c7d-4d0f-9e33-5b6a2f6c1a11",
  localAccountId: "ada",
  username: "ada@example.com",
};

test("a guest profile names its own tenant, which MSAL would not ask by itself", () => {
  expect(
    getGuestAuthority({
      ...account,
      tenantId: "2d6e8a41-7b3c-4f5e-a1d2-c3b4a5968778",
    }),
  ).toBe("https://login.windows.net/2d6e8a41-7b3c-4f5e-a1d2-c3b4a5968778/");
});

test("the home profile, and an account outside of Microsoft Entra ID, leave the authority to MSAL", () => {
  expect(
    getGuestAuthority({
      ...account,
      tenantId: "8f0b5f2e-6c7d-4d0f-9e33-5b6a2f6c1a11",
    }),
  ).toBe(null);
  expect(getGuestAuthority({ ...account, tenantId: "" })).toBe(null);
  expect(
    getGuestAuthority({
      ...account,
      homeAccountId: "ada-b2c_1_signin.8f0b5f2e-6c7d-4d0f-9e33-5b6a2f6c1a11",
      tenantId: "B2C_1_signin",
    }),
  ).toBe(null);
});
