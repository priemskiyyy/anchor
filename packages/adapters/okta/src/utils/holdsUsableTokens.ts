import type { OktaAuthLike } from "src/types/OktaAuthLike";
import type { OktaAuthStateLike } from "src/types/OktaAuthStateLike";
import { isUsableToken } from "src/utils/isUsableToken";

// Read from the state itself, because the token manager may hold a newer login by now.
export const holdsUsableTokens = (
  sdk: OktaAuthLike,
  authState: OktaAuthStateLike,
) =>
  "accessToken" in authState &&
  isUsableToken(sdk, authState.accessToken) &&
  isUsableToken(sdk, authState.idToken);
