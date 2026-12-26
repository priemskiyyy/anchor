import type { SessionLab } from "example-shared/lab/types/SessionLab";
import type { InjectionKey } from "vue";

/** Where `Application.vue` provides the lab to every component below it. */
export const LAB_KEY: InjectionKey<SessionLab> = Symbol("session-lab");
