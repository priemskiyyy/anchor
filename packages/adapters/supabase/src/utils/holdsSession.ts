import type { SessionIdentity } from "@priemskiyyy/anchor";
import type { SupabaseClientLike } from "src/types/SupabaseClientLike";
import { getCurrentSession } from "src/utils/getCurrentSession";
import { isSessionUser } from "src/utils/isSessionUser";

// A client that cannot say whom it holds may still hold the session.
export const holdsSession = async (
  sdk: SupabaseClientLike,
  session: SessionIdentity,
) => {
  try {
    return isSessionUser(await getCurrentSession(sdk), session);
  } catch {
    return true;
  }
};
