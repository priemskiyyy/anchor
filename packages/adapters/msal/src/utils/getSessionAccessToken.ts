import { AnchorError } from "@priemskiyyy/anchor";
import type { Token, TokenRequest } from "@priemskiyyy/anchor";
import type { MsalAccessToken } from "src/types/MsalAccessToken";
import type { MsalLike } from "src/types/MsalLike";
import { getAcquireTokenError } from "src/utils/getAcquireTokenError";
import { getGuestAuthority } from "src/utils/getGuestAuthority";
import { isFromCache } from "src/utils/isFromCache";
import { isOtherTenant } from "src/utils/isOtherTenant";
import { isSessionAccount } from "src/utils/isSessionAccount";

const acquireAccessToken = async (
  sdk: MsalLike,
  request: Parameters<MsalLike["acquireTokenSilent"]>[0],
) => {
  try {
    return await sdk.acquireTokenSilent(request);
  } catch (error) {
    throw getAcquireTokenError(error);
  }
};

export const getSessionAccessToken = async (
  sdk: MsalLike,
  tokens: Partial<Record<string, MsalAccessToken>>,
  { profile, forceRefresh, session }: TokenRequest<string>,
): Promise<Token> => {
  const definition = tokens[profile];

  if (definition === undefined) {
    throw new AnchorError({
      code: "INVALID_CONFIGURATION",
      message: `The MSAL adapter declares no token profile named "${profile}".`,
    });
  }

  const account = sdk.getActiveAccount();

  if (!isSessionAccount(account, session)) {
    throw new AnchorError({
      code: "SESSION_CHANGED",
      message: "MSAL holds another active account than the session's.",
    });
  }

  const authority = getGuestAuthority(account);

  const request = {
    scopes: definition.scopes,
    account,
    forceRefresh,
    ...(authority === null ? {} : { authority }),
  };

  const first = await acquireAccessToken(sdk, request);

  // MSAL shares a running request without looking at `forceRefresh`, so a forced one can be answered from the cache.
  const result =
    forceRefresh && isFromCache(first)
      ? await acquireAccessToken(sdk, request)
      : first;

  if (isOtherTenant(result, account)) {
    throw new AnchorError({
      code: "SESSION_CHANGED",
      message: "MSAL answered a token of another tenant than the session's.",
    });
  }

  const { accessToken, tokenType } = result;

  return { value: accessToken, kind: "access-token", scheme: tokenType };
};
