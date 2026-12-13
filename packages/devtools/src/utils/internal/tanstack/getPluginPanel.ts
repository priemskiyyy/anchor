import type { AnchorDevtoolsPanel } from "src/AnchorDevtoolsPanel";
import type { AnchorDevtoolsPanelOptions } from "src/types/AnchorDevtoolsPanelOptions";
import type { ObservedAnchor } from "src/types/internal/ObservedAnchor";

type PluginPanel = Pick<AnchorDevtoolsPanel, "mount" | "unmount">;

// TanStack Devtools hosts create an inline plugin again on every render or
// configuration change, so each Anchor keeps one panel with its recorded events.
const panels = new WeakMap<ObservedAnchor, PluginPanel>();

export const getPluginPanel = (
  options: AnchorDevtoolsPanelOptions,
  Panel: new (options: AnchorDevtoolsPanelOptions) => PluginPanel,
) => {
  const existing = panels.get(options.anchor);

  if (existing !== undefined) {
    return existing;
  }

  const panel = new Panel(options);

  panels.set(options.anchor, panel);

  return panel;
};
