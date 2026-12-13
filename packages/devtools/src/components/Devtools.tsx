import { createEffect, createMemo, createSignal, untrack } from "solid-js";

import { Launcher } from "src/components/Launcher";
import { DevtoolsPanel } from "src/components/Panel/DevtoolsPanel";
import { usePreferences } from "src/hooks/usePreferences";
import { useRecordedDiagnostics } from "src/hooks/useRecordedDiagnostics";
import { styles } from "src/styles";
import type { DevtoolsAction } from "src/types/internal/DevtoolsAction";
import type { InspectorProps } from "src/types/internal/InspectorProps";
import type { PanelPosition } from "src/types/internal/PanelPosition";
import { assertUnreachable } from "src/utils/assertUnreachable";
import { devtoolsReducer } from "src/utils/devtoolsReducer";
import { getInitialDevtoolsState } from "src/utils/getInitialDevtoolsState";

const DEFAULT_SIZE = { bottom: 420, right: 520 } satisfies Record<
  PanelPosition,
  number
>;

type DevtoolsProps = InspectorProps & {
  initialIsOpen: boolean;
};

export const Devtools = (props: DevtoolsProps) => {
  const [preferences, setPreferences] = usePreferences();

  const [state, setState] = createSignal(
    getInitialDevtoolsState(preferences().isOpen ?? props.initialIsOpen),
  );

  const panel = createMemo(() => state().panel);
  const isPaused = createMemo(() => state().isPaused);
  const { snapshot, events } = useRecordedDiagnostics(props, isPaused);
  const position = createMemo(() => preferences().position ?? "bottom");
  const showValues = createMemo(() => preferences().showValues ?? false);

  const size = createMemo(() => {
    const { height, width } = preferences();
    const current = position();

    if (current === "bottom") {
      return height ?? DEFAULT_SIZE.bottom;
    }

    if (current === "right") {
      return width ?? DEFAULT_SIZE.right;
    }

    return assertUnreachable(current);
  });

  const dispatchAction = (action: DevtoolsAction) => {
    setState((current) => devtoolsReducer(current, action));
  };

  const handleSizeChange = (next: number) => {
    const current = position();

    if (current === "bottom") {
      setPreferences({ ...preferences(), height: next });

      return;
    }

    if (current === "right") {
      setPreferences({ ...preferences(), width: next });

      return;
    }

    assertUnreachable(current);
  };

  const handleDock = () => {
    const current = position();

    if (current === "bottom") {
      setPreferences({ ...preferences(), position: "right" });

      return;
    }

    if (current === "right") {
      setPreferences({ ...preferences(), position: "bottom" });

      return;
    }

    assertUnreachable(current);
  };

  const handleShowValuesChange = (next: boolean) => {
    setPreferences({ ...preferences(), showValues: next });
  };

  // Only the panel state is tracked here; reading the preferences would re-run this on its own write.
  createEffect(() => {
    const isOpen = panel().state === "OPEN";

    setPreferences({ ...untrack(preferences), isOpen });
  });

  return (
    <div class="root" data-anchor-devtools="">
      <style>{styles}</style>
      {(() => {
        const current = panel();

        if (current.state === "OPEN") {
          return (
            <DevtoolsPanel
              snapshot={snapshot()}
              events={events()}
              isPaused={isPaused()}
              showValues={showValues()}
              autoFocus={current.autoFocus}
              position={position()}
              size={size()}
              onSizeChange={handleSizeChange}
              onDock={handleDock}
              onTogglePause={() => dispatchAction({ kind: "TOGGLE_PAUSE" })}
              onShowValuesChange={handleShowValuesChange}
              onClear={props.log.clear}
              onClose={() => dispatchAction({ kind: "CLOSE" })}
            />
          );
        }

        if (current.state === "CLOSED") {
          return (
            <Launcher
              status={snapshot().session.status}
              autoFocus={current.autoFocus}
              onOpen={() => dispatchAction({ kind: "OPEN" })}
            />
          );
        }

        return assertUnreachable(current.state);
      })()}
    </div>
  );
};
