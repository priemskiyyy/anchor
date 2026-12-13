import type { AnchorDevtoolsOptions } from "src/types/AnchorDevtoolsOptions";

/**
 * Options of `AnchorDevtoolsPanel`: the inspector's options without
 * `initialIsOpen`, because an embedded panel is always open.
 *
 * @example
 * ```ts
 * const options: AnchorDevtoolsPanelOptions = { anchor, maxEvents: 500 };
 * ```
 */
export type AnchorDevtoolsPanelOptions = Omit<
  AnchorDevtoolsOptions,
  "initialIsOpen"
>;
