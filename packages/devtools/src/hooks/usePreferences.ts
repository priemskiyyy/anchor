import { useStoredValue } from "src/hooks/useStoredValue";
import { parsePreferences } from "src/utils/parsePreferences";

const PREFERENCES_KEY = "@priemskiyyy/anchor-devtools";

export const usePreferences = () =>
  useStoredValue(PREFERENCES_KEY, parsePreferences, {});
