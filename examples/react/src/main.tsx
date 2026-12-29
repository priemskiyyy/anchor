import { crossTab, online } from "@priemskiyyy/anchor-browser";
import { Pulse } from "@priemskiyyy/pulse";
import { browser } from "@priemskiyyy/pulse/browser";
import { createSessionLab } from "example-shared/lab/createSessionLab";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Application } from "src/Application";
import { TanStackDevtoolsShell } from "src/components/Common/TanStackDevtoolsShell";
import "src/styles.css";
import { createDevtoolsControls } from "src/utils/createDevtoolsControls";

const root = document.getElementById("root");

if (root === null) {
  throw new Error("The page has no #root element.");
}

const pulse = new Pulse({ adapter: browser() });

pulse.start();

// Created once, outside React, so Strict Mode cannot start a second Anchor.
const lab = createSessionLab({
  hints: [
    ({ sync }) => pulse.on("foreground", () => sync()),
    online(),
    crossTab({ name: "session-lab" }),
  ],
  devtools: createDevtoolsControls(document),
});

createRoot(root).render(
  <StrictMode>
    <Application lab={lab} />
    {/* Beside Application rather than in it, because Application's tests run in jsdom, where the TanStack shell loads Solid's server build. */}
    <TanStackDevtoolsShell lab={lab} />
  </StrictMode>,
);
