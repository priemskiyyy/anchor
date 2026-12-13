import { createMemo, createSignal } from "solid-js";

import { PanelBody } from "src/components/Panel/PanelBody";
import { PanelHeader } from "src/components/Panel/PanelHeader";
import { usePreferences } from "src/hooks/usePreferences";
import { useRecordedDiagnostics } from "src/hooks/useRecordedDiagnostics";
import { embeddedStyles, styles } from "src/styles";
import type { InspectorProps } from "src/types/internal/InspectorProps";

export const EmbeddedDevtools = (props: InspectorProps) => {
  const [preferences, setPreferences] = usePreferences();
  const [isPaused, setIsPaused] = createSignal(false);
  const { snapshot, events } = useRecordedDiagnostics(props, isPaused);
  const showValues = createMemo(() => preferences().showValues ?? false);

  const handleShowValuesChange = (next: boolean) => {
    setPreferences({ ...preferences(), showValues: next });
  };

  const handleTogglePause = () => {
    setIsPaused((current) => !current);
  };

  return (
    <section
      class="inspector"
      data-anchor-devtools=""
      aria-label="Anchor devtools"
    >
      <style>{`${styles}${embeddedStyles}`}</style>
      <PanelHeader
        snapshot={snapshot()}
        showValues={showValues()}
        onShowValuesChange={handleShowValuesChange}
      />
      <PanelBody
        snapshot={snapshot()}
        events={events()}
        isPaused={isPaused()}
        onTogglePause={handleTogglePause}
        onClear={props.log.clear}
      />
    </section>
  );
};
