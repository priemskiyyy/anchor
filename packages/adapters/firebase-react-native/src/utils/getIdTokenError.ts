import { AnchorError } from "@priemskiyyy/anchor";
import {
  LOGIN_REQUIRED_CODES,
  NO_CURRENT_USER,
} from "src/utils/constants/firebase";
import { getFirebaseErrorCode } from "src/utils/getFirebaseErrorCode";

export const getIdTokenError = (error: unknown) => {
  const code = getFirebaseErrorCode(error);

  if (code !== null && Object.hasOwn(LOGIN_REQUIRED_CODES, code)) {
    return new AnchorError({
      code: "INTERACTION_REQUIRED",
      message: "Firebase needs the user to sign in again.",
      cause: error,
    });
  }

  if (code === NO_CURRENT_USER) {
    return new AnchorError({
      code: "SESSION_CHANGED",
      message: "The native Firebase SDK holds no user any more.",
      cause: error,
    });
  }

  return error;
};
