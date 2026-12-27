import type { SessionIdentity } from "@priemskiyyy/anchor";
import type { MsalAccountLike } from "src/types/MsalAccountLike";
import { getTenant } from "src/utils/getTenant";

export const getSessionIdentity = (
  account: MsalAccountLike,
): SessionIdentity => ({
  principal: {
    authority: account.environment,
    subject: account.homeAccountId,
    tenant: getTenant(account),
  },
  context: account.idTokenClaims?.sid ?? null,
});
