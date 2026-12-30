import { AnchorError } from "@priemskiyyy/anchor";
import { LOGIN_REQUIRED_CODES } from "src/utils/constants/firebase";

export const getIdTokenError = (error: unknown) => {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string" &&
    Object.hasOwn(LOGIN_REQUIRED_CODES, error.code)
  ) {
    return new AnchorError({
      code: "INTERACTION_REQUIRED",
      message: "Firebase needs the user to sign in again.",
      cause: error,
    });
  }

  return error;
};
