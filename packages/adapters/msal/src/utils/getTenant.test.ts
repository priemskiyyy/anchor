import { getTenant } from "src/utils/getTenant";
import { expect, test } from "vitest";

const account = {
  homeAccountId: "oid-ada.tenant-contoso",
  environment: "login.windows.net",
  localAccountId: "oid-ada",
  username: "ada@contoso.example",
};

test("the policy MSAL takes for the tenant of an Azure AD B2C account is no tenant, however it is written", () => {
  for (const tenantId of [
    "B2C_1_signin",
    "b2c_1_signin",
    "B2C_1A_SIGNUP_SIGNIN",
  ]) {
    expect(getTenant({ ...account, tenantId }), tenantId).toBe(null);
  }
});

test("a tenant of Microsoft Entra ID is answered as MSAL has it", () => {
  for (const tenantId of [
    "72f988bf-86f1-41af-91ab-2d7cd011db47",
    "9188040D-6C67-4C5B-B112-36A304B66DAD",
    "b2c1f00d-86f1-41af-91ab-2d7cd011db47",
  ]) {
    expect(getTenant({ ...account, tenantId })).toBe(tenantId);
  }
});
