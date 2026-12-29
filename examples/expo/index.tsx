import { createSessionLab } from "example-shared/lab/createSessionLab";
import { registerRootComponent } from "expo";
import type React from "react";
import { Application } from "src/Application";
import { pulse } from "src/pulse";

pulse.start();

// Created once, outside React, so a rerender can never start a second Anchor.
const lab = createSessionLab({
  hints: [({ sync }) => pulse.on("foreground", () => sync())],
});

const Root: React.FunctionComponent = () => <Application lab={lab} />;

registerRootComponent(Root);
