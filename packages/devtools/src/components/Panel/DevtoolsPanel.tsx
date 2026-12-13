import type { AnchorSnapshot } from "@priemskiyyy/anchor";

import { PanelBody } from "src/components/Panel/PanelBody";
import { PanelControls } from "src/components/Panel/PanelControls";
import { PanelHeader } from "src/components/Panel/PanelHeader";
import { ResizeHandle } from "src/components/Panel/ResizeHandle";
import { useAutoFocus } from "src/hooks/useAutoFocus";
import type { PanelPosition } from "src/types/internal/PanelPosition";
import type { RecordedEvent } from "src/types/internal/RecordedEvent";
import { assertUnreachable } from "src/utils/assertUnreachable";

const getPanelSizeStyle = (position: PanelPosition, size: number) => {
  if (position === "bottom") {
    return { height: `${size}px` };
  }

  if (position === "right") {
    return { width: `${size}px` };
  }

  return assertUnreachable(position);
};

type DevtoolsPanelProps = {
  snapshot: AnchorSnapshot;
  events: RecordedEvent[];
  isPaused: boolean;
  showValues: boolean;
  autoFocus: boolean;
  position: PanelPosition;
  size: number;
  onSizeChange: (size: number) => void;
  onDock: () => void;
  onTogglePause: () => void;
  onShowValuesChange: (showValues: boolean) => void;
  onClear: () => void;
  onClose: () => void;
};

export const DevtoolsPanel = (props: DevtoolsPanelProps) => {
  const focusOnMount = useAutoFocus(props.autoFocus);

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Escape") {
      return;
    }

    event.stopPropagation();
    props.onClose();
  };

  return (
    <aside
      ref={focusOnMount}
      tabIndex={-1}
      class="panel"
      data-position={props.position}
      aria-label="Anchor devtools"
      style={getPanelSizeStyle(props.position, props.size)}
      onKeyDown={handleKeyDown}
    >
      <ResizeHandle
        position={props.position}
        size={props.size}
        onSizeChange={(size) => props.onSizeChange(size)}
      />
      <PanelHeader
        snapshot={props.snapshot}
        showValues={props.showValues}
        onShowValuesChange={(showValues) =>
          props.onShowValuesChange(showValues)
        }
      >
        <PanelControls
          position={props.position}
          onDock={() => props.onDock()}
          onClose={() => props.onClose()}
        />
      </PanelHeader>
      <PanelBody
        snapshot={props.snapshot}
        events={props.events}
        isPaused={props.isPaused}
        onTogglePause={() => props.onTogglePause()}
        onClear={() => props.onClear()}
      />
    </aside>
  );
};
