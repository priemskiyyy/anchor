import type { AnchorSnapshot } from "@priemskiyyy/anchor";

import { OperationList } from "src/components/Operations/OperationList";
import { Timeline } from "src/components/Timeline/Timeline";
import { useEventFilters } from "src/hooks/useEventFilters";
import type { RecordedEvent } from "src/types/internal/RecordedEvent";

type PanelBodyProps = {
  snapshot: AnchorSnapshot;
  events: RecordedEvent[];
  isPaused: boolean;
  onTogglePause: () => void;
  onClear: () => void;
};

export const PanelBody = (props: PanelBodyProps) => {
  const filters = useEventFilters(() => props.events);

  return (
    <div class="body">
      <OperationList operations={props.snapshot.operations} />
      <div class="main">
        <Timeline
          events={props.events}
          isPaused={props.isPaused}
          filters={filters}
          onTogglePause={() => props.onTogglePause()}
          onClear={() => props.onClear()}
        >
          <Timeline.Toolbar />
          <Timeline.Groups />
          <Timeline.Rows emptyState={<Timeline.Empty />} />
        </Timeline>
      </div>
    </div>
  );
};
