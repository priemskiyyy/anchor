import type { SessionAnswer } from "src/types/SessionAnswer";
import { parsePrincipal } from "src/utils/internal/answers/parsePrincipal";

// An answer that cannot be used can still say whom the provider holds.
export const getNamedPrincipal = <TUser>(answer: SessionAnswer<TUser>) => {
  try {
    return answer.status === "signed-in" || answer.status === "action-required"
      ? parsePrincipal(answer.principal)
      : null;
  } catch {
    return null;
  }
};
