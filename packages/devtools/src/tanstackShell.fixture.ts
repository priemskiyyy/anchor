import { fireEvent, waitFor } from "@testing-library/dom";
import { vi } from "vitest";

import { getPanelView } from "src/getPanelView.fixture";

// The shell loads its interface with a dynamic import, which a busy machine can take seconds to finish.
export const SHELL_TIMEOUT = 10_000;

// jsdom has no ResizeObserver, which the TanStack Devtools shell lays its panes out with.
export const stubResizeObserver = () => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe = () => {};
      unobserve = () => {};
      disconnect = () => {};
    },
  );
};

// Found by attribute and text, because role queries over the shell's markup take long enough to time out on a busy machine.
export const getShellButton = (name: string) => {
  const button = Array.from(document.querySelectorAll("button")).find(
    (element) =>
      element.getAttribute("aria-label") === name ||
      element.textContent === name,
  );

  if (button === undefined) {
    throw new Error(`Expected the shell's ${name} button`);
  }

  return button;
};

export const waitForPluginPane = (pluginId: string) =>
  waitFor(
    () => {
      const pane = document.querySelector(
        `[data-testid="plugin-pane-${pluginId}"]`,
      );

      if (pane === null) {
        throw new Error(`Expected the ${pluginId} plugin pane`);
      }

      return { pane, ...getPanelView(pane) };
    },
    { timeout: SHELL_TIMEOUT },
  );

export const chooseShellTheme = async (theme: "light" | "dark") => {
  fireEvent.click(getShellButton("Settings"));

  const select = await waitFor(
    () => {
      const found = Array.from(document.querySelectorAll("select")).find(
        (element) => element.querySelector(`option[value="${theme}"]`) !== null,
      );

      if (found === undefined) {
        throw new Error("Expected the shell's theme setting");
      }

      return found;
    },
    { timeout: SHELL_TIMEOUT },
  );

  fireEvent.change(select, { target: { value: theme } });
};
