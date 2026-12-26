import { INTERACTION_ERRORS } from "src/utils/constants/amplify";

export const isSessionLost = (payload: { event: string }) => {
  // `AmplifyLike` promises only the name of an event, and Amplify hands over the error beside it.
  if (!("data" in payload)) {
    return false;
  }

  const { data } = payload;

  if (typeof data !== "object" || data === null || !("error" in data)) {
    return false;
  }

  const { error } = data;

  return (
    error instanceof Error && Object.hasOwn(INTERACTION_ERRORS, error.name)
  );
};
