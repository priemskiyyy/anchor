import type { SessionLab } from "example-shared/lab/types/SessionLab";
import { createContext } from "solid-js";

/** The lab every component reads its stores and controls from. */
export const LabContext = createContext<SessionLab>();
