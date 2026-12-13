import { createComponent } from "solid-js";

import { EmbeddedDevtools } from "src/components/EmbeddedDevtools";
import type { AnchorDevtoolsPanelOptions } from "src/types/AnchorDevtoolsPanelOptions";
import type { AnchorDevtoolsTheme } from "src/types/AnchorDevtoolsTheme";
import type { ObservedAnchor } from "src/types/internal/ObservedAnchor";
import { DEFAULT_MAX_EVENTS } from "src/utils/constants/defaults";
import { Inspector } from "src/utils/Inspector";

type MountedPanel = {
  container: HTMLElement;
  host: HTMLElement;
  dispose: () => void;
};

/**
 * The inspector of `AnchorDevtools` embedded in a container of your own, such
 * as a TanStack Devtools pane: it fills the container and has no launcher,
 * close button, docking or resizing. It records and reads exactly what the
 * floating inspector does.
 *
 * @example
 * ```ts
 * const panel = new AnchorDevtoolsPanel({ anchor });
 *
 * panel.mount(document.body.appendChild(document.createElement("div")), { theme: "dark" });
 * ```
 */
export class AnchorDevtoolsPanel {
  #inspector: Inspector;
  #mounted: MountedPanel | null = null;

  constructor({
    anchor,
    maxEvents = DEFAULT_MAX_EVENTS,
  }: AnchorDevtoolsPanelOptions) {
    this.#inspector = new Inspector({ anchor, maxEvents });
  }

  /**
   * Renders the panel into `container` and starts recording. Mounting on the
   * same container again only applies `theme`, keeping the panel and its
   * state; mounting on another container moves the panel there. Without a
   * `theme` the panel follows the system's preference.
   *
   * @example
   * ```ts
   * panel.mount(container, { theme: "light" });
   * ```
   */
  mount = (
    container: HTMLElement,
    { theme }: { theme?: AnchorDevtoolsTheme | undefined } = {},
  ) => {
    const { host } =
      this.#mounted?.container === container
        ? this.#mounted
        : this.#mountIn(container);

    if (theme === undefined) {
      host.removeAttribute("data-theme");

      return;
    }

    host.setAttribute("data-theme", theme);
  };

  /**
   * Removes the panel and stops observing. Recorded events survive until the
   * next mount, and unmounting twice does nothing.
   *
   * @example
   * ```ts
   * panel.unmount();
   * ```
   */
  unmount = () => {
    if (this.#mounted === null) {
      return;
    }

    this.#mounted.dispose();
    this.#mounted.host.remove();
    this.#mounted = null;
  };

  /**
   * Points the panel at another Anchor, for example after the application
   * replaced its own.
   *
   * @example
   * ```ts
   * panel.setAnchor(nextAnchor);
   * ```
   */
  setAnchor = (anchor: ObservedAnchor) => {
    this.#inspector.setAnchor(anchor);
  };

  /**
   * Changes how many events are kept, clamped to 1 to 1000. The oldest beyond
   * the new limit are forgotten.
   *
   * @example
   * ```ts
   * panel.setMaxEvents(500);
   * ```
   */
  setMaxEvents = (maxEvents: number) => {
    this.#inspector.setMaxEvents(maxEvents);
  };

  #mountIn(container: HTMLElement) {
    this.unmount();

    const host = container.ownerDocument.createElement("div");

    const dispose = this.#inspector.renderInto(
      host.attachShadow({ mode: "open" }),
      (props) => createComponent(EmbeddedDevtools, props),
    );

    container.append(host);
    this.#mounted = { container, host, dispose };

    return this.#mounted;
  }
}
