import { fireEvent, getByRole, waitFor } from "@testing-library/dom";
import { getPanelView } from "src/getPanelView.fixture";
import { vi } from "vitest";

// The shell loads its interface with a dynamic import, which a busy machine can take seconds to finish.
export const SHELL_TIMEOUT = 10_000;

// Lets the TanStack Devtools shell mount in jsdom, which has no ResizeObserver to lay its panes out with.
export const prepareShell = () => {
  // The shell keeps its styles in the element that a browser finds as `window._goober`. Without it, it adds a `<style>`
  // for each class, which jsdom parses and role queries look through. In a `<template>` they cost nothing.
  vi.stubGlobal("_goober", document.createElement("template"));
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe = () => {};
      unobserve = () => {};
      disconnect = () => {};
    },
  );
};

export const getShellButton = (name: string) =>
  getByRole(document.body, "button", { name });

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
