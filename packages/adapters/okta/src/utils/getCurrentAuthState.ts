import type { OktaAuthLike } from "src/types/OktaAuthLike";
import { isRenewalAllowed } from "src/utils/isRenewalAllowed";
import { isStranded } from "src/utils/isStranded";
import { renewAccessToken } from "src/utils/renewAccessToken";

export const getCurrentAuthState = async (sdk: OktaAuthLike) => {
  const wasStranded = isStranded(sdk.tokenManager.getTokensSync());
  const authState = await sdk.authStateManager.updateAuthState();

  // Tokens that this very update lost were just asked for, so only what was lost before is asked for again.
  if (
    !wasStranded ||
    authState.isAuthenticated === true ||
    !isRenewalAllowed(sdk)
  ) {
    return authState;
  }

  await renewAccessToken(sdk);

  return sdk.authStateManager.updateAuthState();
};
