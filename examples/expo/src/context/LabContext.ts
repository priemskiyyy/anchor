import type { SessionLab } from "example-shared/lab/types/SessionLab";
import { createContext } from "react";

/** The lab every component reads its stores and controls from. */
export const LabContext = createContext<SessionLab | null>(null);
