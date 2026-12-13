import type { AnchorSnapshot } from "@priemskiyyy/anchor";
import { Show } from "solid-js";
import type { ParentProps } from "solid-js";

import { AnchorIcon } from "src/components/AnchorIcon";
import { formatPrincipal } from "src/formatting/formatPrincipal";
import { formatSessionLine } from "src/formatting/formatSessionLine";

type PanelHeaderProps = ParentProps<{
  snapshot: AnchorSnapshot;
  showValues: boolean;
  onShowValuesChange: (showValues: boolean) => void;
}>;

export const PanelHeader = (props: PanelHeaderProps) => (
  <header class="header">
    <AnchorIcon />
    <strong>Anchor</strong>
    <span class="status" data-state={props.snapshot.state}>
      <span class="dot" data-state={props.snapshot.state} />
      {props.snapshot.state}
    </span>
    <code
      class="session"
      title="The adapter, the session status, the generation and the session key"
    >
      {formatSessionLine(props.snapshot)}
    </code>
    <Show when={props.snapshot.session.principal}>
      {(principal) => (
        <code
          class="principal"
          title="Who the session belongs to: the authority, the subject and the tenant"
        >
          {props.showValues ? formatPrincipal(principal()) : "principal hidden"}
        </code>
      )}
    </Show>
    <label class="capture">
      <input
        type="checkbox"
        checked={props.showValues}
        onChange={(event) =>
          props.onShowValuesChange(event.currentTarget.checked)
        }
      />
      Show values
    </label>
    {props.children}
  </header>
);
