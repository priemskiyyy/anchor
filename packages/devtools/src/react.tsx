import {
  AnchorDevtools as Devtools,
  AnchorDevtoolsPanel as DevtoolsPanel,
} from "@priemskiyyy/anchor-devtools";
import { useAnchor } from "@priemskiyyy/anchor-react";
import { createElement, useCallback, useEffect, useState } from "react";

import type { AnchorDevtoolsPanelOptions } from "src/types/AnchorDevtoolsPanelOptions";
import type { AnchorDevtoolsPanelProps } from "src/types/AnchorDevtoolsPanelProps";
import type { AnchorDevtoolsProps } from "src/types/AnchorDevtoolsProps";
import type { AnchorDevtoolsTheme } from "src/types/AnchorDevtoolsTheme";
import { DEFAULT_MAX_EVENTS } from "src/utils/constants/defaults";
import { getPluginPanel } from "src/utils/internal/tanstack/getPluginPanel";

export type { AnchorDevtoolsPanelProps } from "src/types/AnchorDevtoolsPanelProps";
export type { AnchorDevtoolsProps } from "src/types/AnchorDevtoolsProps";

/**
 * Mounts the inspector for the nearest `AnchorProvider` and follows its
 * Anchor. It renders an empty host element on the server and removes the
 * inspector when it unmounts.
 *
 * @example
 * ```tsx
 * <AnchorProvider anchor={anchor}>
 *   <Application />
 *   {import.meta.env.DEV ? <AnchorDevtools /> : null}
 * </AnchorProvider>
 * ```
 */
export const AnchorDevtools = ({
  initialIsOpen = false,
  maxEvents = DEFAULT_MAX_EVENTS,
}: AnchorDevtoolsProps) => {
  const anchor = useAnchor();

  const [devtools] = useState(
    () => new Devtools({ anchor, initialIsOpen, maxEvents }),
  );

  useEffect(() => {
    devtools.setAnchor(anchor);
  }, [devtools, anchor]);

  useEffect(() => {
    devtools.setMaxEvents(maxEvents);
  }, [devtools, maxEvents]);

  // Stable, so a rerender keeps the mounted inspector. React 19 calls the returned cleanup, never this with null.
  const handleHostRef = useCallback(
    (element: HTMLDivElement) => {
      devtools.mount(element);

      return devtools.unmount;
    },
    [devtools],
  );

  return createElement("div", {
    ref: handleHostRef,
    "data-anchor-devtools": "",
  });
};

type PanelHostProps = {
  panel: Pick<DevtoolsPanel, "mount" | "unmount">;
  theme: AnchorDevtoolsTheme | undefined;
};

// Mounting and unmounting are separate effects, so a new theme restyles the mounted panel in place.
const PanelHost = ({ panel, theme }: PanelHostProps) => {
  const [host, setHost] = useState<HTMLDivElement | null>(null);

  useEffect(() => {
    if (host === null) {
      return;
    }

    panel.mount(host, { theme });
  }, [panel, host, theme]);

  useEffect(() => panel.unmount, [panel]);

  return createElement("div", { ref: setHost, style: { height: "100%" } });
};

/**
 * Mounts `AnchorDevtoolsPanel` for the nearest `AnchorProvider` and follows
 * its Anchor: the inspector filling its parent, without a launcher, close
 * button, docking or resizing. It renders an empty element on the server and
 * removes the panel when it unmounts.
 *
 * @example
 * ```tsx
 * <AnchorProvider anchor={anchor}>
 *   <div style={{ height: 400 }}>
 *     <AnchorDevtoolsPanel theme="dark" />
 *   </div>
 * </AnchorProvider>
 * ```
 */
export const AnchorDevtoolsPanel = ({
  maxEvents = DEFAULT_MAX_EVENTS,
  theme,
}: AnchorDevtoolsPanelProps) => {
  const anchor = useAnchor();
  const [panel] = useState(() => new DevtoolsPanel({ anchor, maxEvents }));

  useEffect(() => {
    panel.setAnchor(anchor);
  }, [panel, anchor]);

  useEffect(() => {
    panel.setMaxEvents(maxEvents);
  }, [panel, maxEvents]);

  return createElement(PanelHost, { panel, theme });
};

/**
 * A `@tanstack/react-devtools` plugin that renders `AnchorDevtoolsPanel` in
 * its pane and follows the shell's theme. It takes the Anchor explicitly,
 * because the shell is usually rendered outside the `AnchorProvider`.
 * Closing the pane unmounts the panel, and its recorded events survive until
 * the pane opens again.
 *
 * @example
 * ```tsx
 * <TanStackDevtools plugins={[anchorDevtoolsPlugin({ anchor })]} />
 * ```
 */
export const anchorDevtoolsPlugin = (options: AnchorDevtoolsPanelOptions) => {
  const panel = getPluginPanel(options, DevtoolsPanel);

  return {
    id: "anchor",
    name: "Anchor",
    render: (
      _element: HTMLElement,
      { theme }: { theme: AnchorDevtoolsTheme },
    ) => createElement(PanelHost, { panel, theme }),
    destroy: () => {
      panel.unmount();
    },
  };
};
