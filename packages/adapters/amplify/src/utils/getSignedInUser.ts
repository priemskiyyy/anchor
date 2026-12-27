import type { AmplifyLike } from "src/types/AmplifyLike";
import { USER_UNAUTHENTICATED_EXCEPTION } from "src/utils/constants/amplify";

export const getSignedInUser = async (sdk: AmplifyLike) => {
  try {
    return await sdk.auth.getCurrentUser();
  } catch (error) {
    if (
      error instanceof Error &&
      error.name === USER_UNAUTHENTICATED_EXCEPTION
    ) {
      return null;
    }

    throw error;
  }
};
