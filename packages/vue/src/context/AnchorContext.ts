import type { RegisteredAnchor } from "src/types/Register";
import type { ComputedRef, InjectionKey } from "vue";

export const ANCHOR_CONTEXT: InjectionKey<ComputedRef<RegisteredAnchor>> =
  Symbol("anchor");
