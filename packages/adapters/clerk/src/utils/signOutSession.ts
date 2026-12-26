import type { EndRequest, EndResult } from "@priemskiyyy/anchor";
import type { ClerkLike } from "src/types/ClerkLike";
import {
  ENDED_RESULT,
  NOT_APPLICABLE_END_RESULT,
  UNKNOWN_REMOTE_END_RESULT,
} from "src/utils/constants/answers";
import { getLoadedSession } from "src/utils/getLoadedSession";
import { isSessionUser } from "src/utils/isSessionUser";
import type { ClerkSessionLike } from "src/types/ClerkSessionLike";

// clerk-js leaves its active session undefined when a sign-out failed, and never sets it again, so a second try finds it only by the id of the first.
const getRefusedSession = (
  sdk: ClerkLike,
  refused: ClerkSessionLike | null,
) => {
  if (sdk.session !== undefined || refused === null) {
    return null;
  }

  const isHeld =
    sdk.client?.signedInSessions.some(({ id }) => id === refused.id) ?? false;

  return isHeld ? refused : null;
};

export const signOutSession = async (
  sdk: ClerkLike,
  refusals: { session: ClerkSessionLike | null },
  { session: identity, signal }: EndRequest,
): Promise<EndResult> => {
  const session =
    getRefusedSession(sdk, refusals.session) ??
    (await getLoadedSession(sdk, signal));

  // With one signed-in session, signOut({ sessionId }) removes every session whatever id it names, so only the active one is ever named.
  if (!isSessionUser(session, identity)) {
    return NOT_APPLICABLE_END_RESULT;
  }

  // Without a callback, signOut() navigates to the after-sign-out page by itself.
  refusals.session = session;
  await sdk.signOut(() => {}, { sessionId: session.id });
  refusals.session = null;

  const isStillHeld =
    sdk.client?.signedInSessions.some(({ id }) => id === session.id) ?? false;

  if (isStillHeld) {
    return UNKNOWN_REMOTE_END_RESULT;
  }

  return ENDED_RESULT;
};
