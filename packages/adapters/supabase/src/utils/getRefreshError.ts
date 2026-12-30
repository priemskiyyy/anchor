import { AnchorError } from "@priemskiyyy/anchor";
import {
  LOGIN_REQUIRED_CODES,
  SESSION_MISSING_ERROR_NAME,
} from "src/utils/constants/supabase";

const isLoginRequired = (error: object) => {
  if ("name" in error && error.name === SESSION_MISSING_ERROR_NAME) {
    return true;
  }

  return (
    "code" in error &&
    typeof error.code === "string" &&
    Object.hasOwn(LOGIN_REQUIRED_CODES, error.code)
  );
};

export const getRefreshError = (error: unknown) => {
  if (typeof error !== "object" || error === null || !isLoginRequired(error)) {
    return error;
  }

  return new AnchorError({
    code: "INTERACTION_REQUIRED",
    message:
      "Supabase Auth refused to refresh the session, so the user must sign in again.",
    cause: error,
  });
};
