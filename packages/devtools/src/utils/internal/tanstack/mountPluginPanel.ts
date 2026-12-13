import type { AnchorDevtoolsPanel } from "src/AnchorDevtoolsPanel";
import type { AnchorDevtoolsTheme } from "src/types/AnchorDevtoolsTheme";

type PluginPanel = Pick<AnchorDevtoolsPanel, "mount" | "unmount">;

// TanStack Devtools renders a plugin for another Anchor into the same pane
// without destroying the previous plugin.
const mountedPanels = new WeakMap<HTMLElement, PluginPanel>();

export const mountPluginPanel = (
  container: HTMLElement,
  panel: PluginPanel,
  theme: AnchorDevtoolsTheme,
) => {
  const mounted = mountedPanels.get(container);

  if (mounted !== undefined && mounted !== panel) {
    mounted.unmount();
  }

  mountedPanels.set(container, panel);
  panel.mount(container, { theme });
};
