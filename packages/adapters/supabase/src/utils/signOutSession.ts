import type { EndRequest, EndResult } from "@priemskiyyy/anchor";
import type { SupabaseClientLike } from "src/types/SupabaseClientLike";
import {
  ENDED_RESULT,
  NOT_APPLICABLE_END_RESULT,
  UNKNOWN_REMOTE_END_RESULT,
} from "src/utils/constants/answers";
import { LOCAL_SCOPE } from "src/utils/constants/supabase";
import { getCurrentSession } from "src/utils/getCurrentSession";
import { holdsSession } from "src/utils/holdsSession";
import { isSessionUser } from "src/utils/isSessionUser";

export const signOutSession = async (
  sdk: SupabaseClientLike,
  { session }: EndRequest,
): Promise<EndResult> => {
  if (!isSessionUser(await getCurrentSession(sdk), session)) {
    return NOT_APPLICABLE_END_RESULT;
  }

  try {
    const { error } = await sdk.auth.signOut(LOCAL_SCOPE);

    if (error !== null) {
      throw error;
    }

    return ENDED_RESULT;
  } catch (error) {
    // supabase-js drops the session before it answers what the server said.
    if (await holdsSession(sdk, session)) {
      throw error;
    }

    return UNKNOWN_REMOTE_END_RESULT;
  }
};
