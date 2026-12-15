import { anchorDevtoolsPlugin } from "@priemskiyyy/anchor-devtools/react";
import { TanStackDevtools } from "@tanstack/react-devtools";
import type React from "react";

import type { SessionLab } from "example-shared/lab/types/SessionLab";
import { useObservable } from "src/hooks/useObservable";

type TanStackDevtoolsShellProps = { lab: SessionLab };

export const TanStackDevtoolsShell: React.FunctionComponent<
  TanStackDevtoolsShellProps
> = ({ lab }) => {
  const { anchor } = useObservable(lab.runtime);

  // The Anchor launcher holds the bottom-right corner, so the TanStack trigger sits higher in the same right gutter.
  return (
    <TanStackDevtools
      plugins={[anchorDevtoolsPlugin({ anchor })]}
      config={{ triggerMode: "fixed", position: "middle-right" }}
    />
  );
};
