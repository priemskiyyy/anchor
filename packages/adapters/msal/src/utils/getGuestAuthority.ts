import type { MsalAccountLike } from "src/types/MsalAccountLike";

// MSAL asks the tenant the application was configured with unless a request names another one. A `homeAccountId` is `<uid>.<home tenant>`, and only a guest profile is signed in elsewhere.
export const getGuestAuthority = ({
  environment,
  homeAccountId,
  tenantId,
}: MsalAccountLike) => {
  const [, homeTenant] = homeAccountId.split(".");

  if (tenantId === "" || homeTenant === undefined || homeTenant === tenantId) {
    return null;
  }

  return `https://${environment}/${tenantId}/`;
};
