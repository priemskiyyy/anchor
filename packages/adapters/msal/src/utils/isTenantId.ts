// MSAL takes the policy as the tenant of an Azure AD B2C account, whose ID token names none. A tenant of Microsoft Entra ID is a GUID.
const TENANT_ID = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;

export const isTenantId = (tenantId: string) => TENANT_ID.test(tenantId);
