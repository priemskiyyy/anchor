import type { OktaTokensLike } from "src/types/OktaTokensLike";

// okta-auth-js removes the tokens it could not renew, and never renews what is not there, so only the refresh token can bring them back.
export const isStranded = ({
  accessToken,
  idToken,
  refreshToken,
}: OktaTokensLike) =>
  refreshToken !== undefined &&
  (accessToken === undefined || idToken === undefined);
