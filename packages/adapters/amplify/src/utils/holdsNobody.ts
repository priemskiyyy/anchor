import type { AmplifyLike } from "src/types/AmplifyLike";
import { getSignedInUser } from "src/utils/getSignedInUser";

// An Amplify that cannot say whom it holds may still hold somebody.
export const holdsNobody = async (sdk: AmplifyLike) => {
  try {
    return (await getSignedInUser(sdk)) === null;
  } catch {
    return false;
  }
};
