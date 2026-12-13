import type { Accessor } from "solid-js";

import type { ObservedAnchor } from "src/types/internal/ObservedAnchor";
import type { EventLog } from "src/utils/EventLog";

export type InspectorProps = {
  anchor: Accessor<ObservedAnchor>;
  maxEvents: Accessor<number>;
  log: EventLog;
};
