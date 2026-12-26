import type { SessionObserver } from "@priemskiyyy/anchor";
import {
  REFRESH_FAILED_EVENT,
  SIGNED_OUT_EVENT,
} from "src/utils/constants/amplify";
import { SIGNED_OUT_ANSWER } from "src/utils/constants/answers";
import { isSessionLost } from "src/utils/isSessionLost";

export const handleAuthEvent = <TUser>(
  observer: SessionObserver<TUser>,
  { payload }: { payload: { event: string } },
) => {
  // Amplify dispatches signedOut without awaiting its token store's clearing, which on React Native's AsyncStorage may still run, so a read could find the old tokens.
  if (payload.event === SIGNED_OUT_EVENT) {
    observer.session(SIGNED_OUT_ANSWER);

    return;
  }

  // Amplify keeps the tokens of a refresh that failed for any other reason, so there is nothing new to read. And a read of an expired session refreshes itself, so reading again would never end while Cognito cannot be reached.
  if (payload.event === REFRESH_FAILED_EVENT && !isSessionLost(payload)) {
    return;
  }

  observer.invalidate();
};
