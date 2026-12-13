import type { AnchorDevtoolsPanelOptions } from "src/types/AnchorDevtoolsPanelOptions";
import type { AnchorDevtoolsTheme } from "src/types/AnchorDevtoolsTheme";

/**
 * Props of the React `AnchorDevtoolsPanel`: the panel's options without
 * `anchor`, which it reads from the provider, and its theme.
 *
 * @example
 * ```ts
 * const props: AnchorDevtoolsPanelProps = { maxEvents: 500, theme: "dark" };
 * ```
 */
export type AnchorDevtoolsPanelProps = Omit<
  AnchorDevtoolsPanelOptions,
  "anchor"
> & {
  /** The color scheme. Without one the panel follows the system's preference. */
  theme?: AnchorDevtoolsTheme;
};
