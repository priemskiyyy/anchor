import { createEffect, onCleanup } from "solid-js";
import type { Accessor } from "solid-js";

import { useObservableValue } from "src/hooks/useObservableValue";
import type { InspectorProps } from "src/types/internal/InspectorProps";

export const useRecordedDiagnostics = (
  props: InspectorProps,
  isPaused: Accessor<boolean>,
) => {
  const snapshot = useObservableValue(() => props.anchor().diagnostics);
  const events = useObservableValue(() => props.log);

  createEffect(() => {
    props.log.setLimit(props.maxEvents());
  });

  createEffect(() => {
    if (isPaused()) {
      return;
    }

    onCleanup(props.anchor().diagnostics.events.subscribe(props.log.add));
  });

  return { snapshot, events };
};
