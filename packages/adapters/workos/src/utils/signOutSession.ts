import type {
  EndRequest,
  EndResult,
  SessionObserver,
} from "@priemskiyyy/anchor";
import type { WorkosClientLike } from "src/types/WorkosClientLike";
import type { WorkosRefreshes } from "src/types/WorkosRefreshes";
import {
  NOT_APPLICABLE_END_RESULT,
  SIGNED_OUT_ANSWER,
  SIGNED_OUT_HERE_RESULT,
} from "src/utils/constants/answers";
import { isSessionUser } from "src/utils/isSessionUser";
import type { TokenRequests } from "src/utils/TokenRequests";

export const signOutSession = async (
  sdk: WorkosClientLike,
  {
    refreshes,
    requests,
    observer,
  }: {
    refreshes: WorkosRefreshes;
    requests: TokenRequests;
    observer: Pick<SessionObserver<never>, "session">;
  },
  { session }: EndRequest,
): Promise<EndResult> => {
  if (!isSessionUser(sdk.getUser(), refreshes.getLatestRefresh(), session)) {
    return NOT_APPLICABLE_END_RESULT;
  }

  // With navigate: false AuthKit fetches its logout page in no-cors mode instead of opening it, and cannot read the answer.
  requests.noteEnded(session);

  const signedOut = sdk.signOut({ navigate: false });

  // AuthKit clears its session first, and its request to WorkOS can take for ever.
  if (sdk.getUser() === null) {
    observer.session(SIGNED_OUT_ANSWER);
  }

  await signedOut;

  return SIGNED_OUT_HERE_RESULT;
};
