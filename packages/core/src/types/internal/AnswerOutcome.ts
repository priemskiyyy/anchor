import type { Principal } from "src/types/Principal";
import type { SessionAnswer } from "src/types/SessionAnswer";
import type { AnchorError } from "src/utils/AnchorError";

export type AnswerOutcome<TUser> =
  | { status: "answered"; answer: SessionAnswer<TUser> }
  /** `principal` is whom the answer names all the same, or `null` when nobody can know. */
  | { status: "failed"; error: AnchorError; principal: Principal | null };
