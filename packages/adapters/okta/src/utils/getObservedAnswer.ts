import type { SessionAnswer } from "@priemskiyyy/anchor";
import type { OktaAuthLike } from "src/types/OktaAuthLike";
import type { OktaAuthStateLike } from "src/types/OktaAuthStateLike";
import type { OktaClaimsLike } from "src/types/OktaClaimsLike";
import { SIGNED_OUT_ANSWER } from "src/utils/constants/answers";
import { getSessionAnswer } from "src/utils/getSessionAnswer";
import { holdsUsableTokens } from "src/utils/holdsUsableTokens";

export const getObservedAnswer = <TUser>(
  sdk: OktaAuthLike,
  authState: OktaAuthStateLike,
  mapUser: (claims: OktaClaimsLike) => TUser,
): SessionAnswer<TUser> => {
  // Nothing is missing or expired, so it was `transformAuthState` that said no, and not a renewal that failed.
  if (
    authState.error === undefined &&
    authState.isAuthenticated === false &&
    holdsUsableTokens(sdk, authState)
  ) {
    return SIGNED_OUT_ANSWER;
  }

  return getSessionAnswer(authState, mapUser);
};
