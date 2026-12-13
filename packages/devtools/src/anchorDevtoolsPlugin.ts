import { AnchorDevtoolsPanel } from "src/AnchorDevtoolsPanel";
import type { AnchorDevtoolsPanelOptions } from "src/types/AnchorDevtoolsPanelOptions";
import type { AnchorDevtoolsTheme } from "src/types/AnchorDevtoolsTheme";
import { getPluginPanel } from "src/utils/internal/tanstack/getPluginPanel";
import { mountPluginPanel } from "src/utils/internal/tanstack/mountPluginPanel";

/**
 * A TanStack Devtools plugin that renders `AnchorDevtoolsPanel` in its pane
 * and follows the shell's theme. Closing the pane unmounts the panel, and its
 * recorded events survive until the pane opens again.
 *
 * @example
 * ```ts
 * new TanStackDevtoolsCore({ plugins: [anchorDevtoolsPlugin({ anchor })] }).mount(document.body);
 * ```
 */
export const anchorDevtoolsPlugin = (options: AnchorDevtoolsPanelOptions) => {
  const panel = getPluginPanel(options, AnchorDevtoolsPanel);

  return {
    id: "anchor",
    name: "Anchor",
    render: (
      element: HTMLElement,
      { theme }: { theme: AnchorDevtoolsTheme },
    ) => {
      mountPluginPanel(element, panel, theme);
    },
    destroy: () => {
      panel.unmount();
    },
  };
};
