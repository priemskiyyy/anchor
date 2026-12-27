import type { AnswerOutcome } from "src/types/internal/AnswerOutcome";
import type { SessionAnswer } from "src/types/SessionAnswer";
import { getInvalidAnswerError } from "src/utils/internal/answers/getInvalidAnswerError";
import { getNamedPrincipal } from "src/utils/internal/answers/getNamedPrincipal";
import { parseSessionAnswer } from "src/utils/internal/answers/parseSessionAnswer";

export const getAnswerOutcome = <TUser>(
  answer: SessionAnswer<TUser>,
): AnswerOutcome<TUser> => {
  try {
    return { status: "answered", answer: parseSessionAnswer(answer) };
  } catch (error) {
    return {
      status: "failed",
      error: getInvalidAnswerError(error),
      principal: getNamedPrincipal(answer),
    };
  }
};
