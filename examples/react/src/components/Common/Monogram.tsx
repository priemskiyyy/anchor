import type { Tone } from "example-shared/types/Tone";
import { monogramStyles } from "example-shared/ui/styles/monogramStyles";
import type React from "react";

type MonogramProps = { text: string; tone: Tone; shape: "round" | "tile" };

export const Monogram: React.FunctionComponent<MonogramProps> = ({
  text,
  tone,
  shape,
}) => (
  <span aria-hidden="true" className={monogramStyles({ tone, shape })}>
    {text}
  </span>
);
