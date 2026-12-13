import { createSignal } from "solid-js";
import type { Accessor, JSX, Setter } from "solid-js";
import { render } from "solid-js/web";

import type { InspectorProps } from "src/types/internal/InspectorProps";
import type { ObservedAnchor } from "src/types/internal/ObservedAnchor";
import { EventLog } from "src/utils/EventLog";

export class Inspector {
  #anchor: Accessor<ObservedAnchor>;
  #setAnchor: Setter<ObservedAnchor>;
  #maxEvents: Accessor<number>;
  #setMaxEvents: Setter<number>;
  #log = new EventLog();

  constructor({
    anchor,
    maxEvents,
  }: {
    anchor: ObservedAnchor;
    maxEvents: number;
  }) {
    const [currentAnchor, setAnchor] = createSignal(anchor);
    const [currentMaxEvents, setMaxEvents] = createSignal(maxEvents);

    this.#anchor = currentAnchor;
    this.#setAnchor = setAnchor;
    this.#maxEvents = currentMaxEvents;
    this.#setMaxEvents = setMaxEvents;
  }

  renderInto = (
    root: ShadowRoot,
    presentation: (props: InspectorProps) => JSX.Element,
  ) =>
    render(
      () =>
        presentation({
          anchor: this.#anchor,
          maxEvents: this.#maxEvents,
          log: this.#log,
        }),
      root,
    );

  setAnchor = (anchor: ObservedAnchor) => {
    this.#setAnchor(() => anchor);
  };

  setMaxEvents = (maxEvents: number) => {
    this.#setMaxEvents(maxEvents);
  };
}
