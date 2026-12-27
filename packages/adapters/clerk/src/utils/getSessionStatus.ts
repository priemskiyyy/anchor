import type { SessionAction } from "@priemskiyyy/anchor";
import type { ClerkSessionLike } from "src/types/ClerkSessionLike";

export const getSessionStatus = (
  session: ClerkSessionLike,
):
  | { status: "signed-in" }
  | { status: "action-required"; action: SessionAction } =>
  session.status === "pending"
    ? { status: "action-required", action: { kind: session.currentTask.key } }
    : { status: "signed-in" };
