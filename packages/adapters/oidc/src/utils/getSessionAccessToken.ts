import { AnchorError } from "@priemskiyyy/anchor";
import type { Token, TokenRequest } from "@priemskiyyy/anchor";
import type { OidcUserLike } from "src/types/OidcUserLike";
import type { OidcUserManagerLike } from "src/types/OidcUserManagerLike";
import { getSigninSilentError } from "src/utils/getSigninSilentError";
import { isSessionUser } from "src/utils/isSessionUser";
import type { UserRenewals } from "src/utils/UserRenewals";

const createSessionChangedError = () =>
  new AnchorError({
    code: "SESSION_CHANGED",
    message: "The UserManager holds another user than the session asked for.",
  });

const getUserAccessToken = ({
  access_token,
  token_type,
}: OidcUserLike): Token => ({
  value: access_token,
  kind: "access-token",
  scheme: token_type,
});

const renewUser = async (renewals: UserRenewals) => {
  try {
    return await renewals.renew();
  } catch (error) {
    throw getSigninSilentError(error);
  }
};

export const getSessionAccessToken = async (
  sdk: OidcUserManagerLike,
  renewals: UserRenewals,
  { forceRefresh, session }: TokenRequest<string>,
): Promise<Token> => {
  const user = await sdk.getUser();

  if (!isSessionUser(user, session)) {
    throw createSessionChangedError();
  }

  if (!forceRefresh && user.expired !== true) {
    return getUserAccessToken(user);
  }

  const renewed = await renewUser(renewals);

  if (!isSessionUser(renewed, session)) {
    throw createSessionChangedError();
  }

  return getUserAccessToken(renewed);
};
