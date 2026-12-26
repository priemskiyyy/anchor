import type { EndRequest, EndResult } from "@priemskiyyy/anchor";
import type { OktaAuthLike } from "src/types/OktaAuthLike";
import {
  NOT_APPLICABLE_END_RESULT,
  REPLACED_END_RESULT,
  UNKNOWN_REMOTE_END_RESULT,
} from "src/utils/constants/answers";
import { isSessionUser } from "src/utils/isSessionUser";
import { isStranded } from "src/utils/isStranded";
import { renewAccessToken } from "src/utils/renewAccessToken";

export const signOutSession = async (
  sdk: OktaAuthLike,
  { session }: EndRequest,
): Promise<EndResult> => {
  // Without an ID token nothing says whose the refresh token is, and it would stay valid.
  if (isStranded(sdk.tokenManager.getTokensSync())) {
    await renewAccessToken(sdk);
  }

  const { idToken, accessToken, refreshToken } =
    sdk.tokenManager.getTokensSync();

  if (!isSessionUser(idToken, session)) {
    return NOT_APPLICABLE_END_RESULT;
  }

  if (refreshToken !== undefined) {
    await sdk.revokeRefreshToken(refreshToken);
  }

  if (accessToken !== undefined) {
    await sdk.revokeAccessToken(accessToken);
  }

  const remaining = sdk.tokenManager.getTokensSync();

  if (!isSessionUser(remaining.idToken, session)) {
    return REPLACED_END_RESULT;
  }

  // okta-auth-js revokes after a renewal that already runs, whose tokens are the ones that count now.
  if (
    remaining.refreshToken !== undefined &&
    remaining.refreshToken.refreshToken !== refreshToken?.refreshToken
  ) {
    await sdk.revokeRefreshToken(remaining.refreshToken);
  }

  if (!isSessionUser(sdk.tokenManager.getTokensSync().idToken, session)) {
    return REPLACED_END_RESULT;
  }

  sdk.tokenManager.clear();

  const url =
    typeof sdk.getSignOutRedirectUrl === "function"
      ? sdk.getSignOutRedirectUrl({ idToken })
      : "";

  if (url === "") {
    return UNKNOWN_REMOTE_END_RESULT;
  }

  return { local: "completed", remote: "unknown", navigation: { url } };
};
