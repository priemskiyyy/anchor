import { AnchorDevtoolsPanel } from "src/AnchorDevtoolsPanel";
import type { AnchorDevtoolsPanelOptions } from "src/types/AnchorDevtoolsPanelOptions";
import type { AnchorDevtoolsTheme } from "src/types/AnchorDevtoolsTheme";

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
  const panel = new AnchorDevtoolsPanel(options);

  return {
    id: "anchor",
    name: "Anchor",
    render: (
      element: HTMLElement,
      { theme }: { theme: AnchorDevtoolsTheme },
    ) => {
      panel.mount(element, { theme });
    },
    destroy: () => {
      panel.unmount();
    },
  };
};
