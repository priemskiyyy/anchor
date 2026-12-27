import type { MsalAccountLike } from "src/types/MsalAccountLike";

// MSAL takes the policy as the tenant of an Azure AD B2C account, whose ID token names none. Azure begins the name of every policy like this.
const POLICY = /^b2c_1/i;

export const getTenant = ({ tenantId }: MsalAccountLike) =>
  tenantId === "" || POLICY.test(tenantId) ? null : tenantId;
