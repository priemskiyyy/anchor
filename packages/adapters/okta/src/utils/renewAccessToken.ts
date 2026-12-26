import type { OktaAuthLike } from "src/types/OktaAuthLike";
import { ACCESS_TOKEN_KEY } from "src/utils/constants/okta";

export const renewAccessToken = async (sdk: OktaAuthLike) => {
  await sdk.tokenManager.renew(
    sdk.tokenManager.getStorageKeyByType(ACCESS_TOKEN_KEY) ?? ACCESS_TOKEN_KEY,
  );
};
