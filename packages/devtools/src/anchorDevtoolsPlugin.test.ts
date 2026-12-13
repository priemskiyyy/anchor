import { TanStackDevtoolsCore } from "@tanstack/devtools";
import type { TanStackDevtoolsPlugin } from "@tanstack/devtools";
import { waitFor } from "@testing-library/dom";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { anchorDevtoolsPlugin } from "src/anchorDevtoolsPlugin";
import { createAnchor, signedIn } from "src/createAnchor.fixture";
import { spyOnAnchor } from "src/spyOnAnchor.fixture";
import {
  SHELL_TIMEOUT,
  chooseShellTheme,
  stubResizeObserver,
  waitForPluginPane,
} from "src/tanstackShell.fixture";

beforeEach(stubResizeObserver);

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.replaceChildren();
  localStorage.clear();
});

test("the plugin renders the panel in a TanStack Devtools pane with the shell's theme, and the shell's unmount releases it through destroy", async () => {
  const { anchor } = createAnchor({ answer: signedIn("ada_lovelace") });
  const spy = spyOnAnchor(anchor);
  const plugin: TanStackDevtoolsPlugin = anchorDevtoolsPlugin({ anchor });

  const shell = new TanStackDevtoolsCore({
    config: { defaultOpen: true, theme: "dark" },
    plugins: [{ ...plugin, defaultOpen: true }],
  });

  expect([plugin.id, plugin.name]).toEqual(["anchor", "Anchor"]);

  shell.mount(document.body.appendChild(document.createElement("div")));

  const { pane, host, root } = await waitForPluginPane("anchor");

  expect(host.parentElement).toBe(pane);
  expect(host.getAttribute("data-theme")).toBe("dark");
  expect(root.getAttribute("aria-label")).toBe("Anchor devtools");
  expect(spy.live).toEqual({ diagnostics: 1, "diagnostics.events": 1 });

  await anchor.start();

  await waitFor(() =>
    expect(
      Array.from(
        root.querySelectorAll(".event-type"),
        (type) => type.textContent,
      ),
    ).toEqual([
      "session accepted",
      "read completed",
      "read started",
      "anchor started",
    ]),
  );

  await chooseShellTheme("light");

  await waitFor(() => expect(host.getAttribute("data-theme")).toBe("light"), {
    timeout: SHELL_TIMEOUT,
  });
  expect(host.isConnected).toBe(true);
  expect(pane.childElementCount).toBe(1);

  shell.unmount();

  expect(host.isConnected).toBe(false);
  expect(pane.contains(host)).toBe(false);
  expect(spy.live).toEqual({ diagnostics: 0, "diagnostics.events": 0 });
}, 30_000);

test("a plugin created again for the same Anchor keeps one inspector in the pane", async () => {
  const { anchor } = createAnchor({ answer: signedIn("ada_lovelace") });
  const spy = spyOnAnchor(anchor);

  const shell = new TanStackDevtoolsCore({
    config: { defaultOpen: true },
    plugins: [{ ...anchorDevtoolsPlugin({ anchor }), defaultOpen: true }],
  });

  shell.mount(document.body.appendChild(document.createElement("div")));

  const { host } = await waitForPluginPane("anchor");
  const next = anchorDevtoolsPlugin({ anchor });
  const render = vi.spyOn(next, "render");

  shell.setConfig({ plugins: [{ ...next, defaultOpen: true }] });

  await waitFor(() => expect(render).toHaveBeenCalled(), {
    timeout: SHELL_TIMEOUT,
  });

  const { pane } = await waitForPluginPane("anchor");

  expect(
    Array.from(pane.querySelectorAll("div")).filter(
      (element) => element.shadowRoot !== null,
    ),
  ).toEqual([host]);
  expect(spy.live).toEqual({ diagnostics: 1, "diagnostics.events": 1 });

  shell.unmount();

  expect(spy.live).toEqual({ diagnostics: 0, "diagnostics.events": 0 });
}, 30_000);

test("a plugin for another Anchor replaces the inspector in the pane", async () => {
  const { anchor } = createAnchor({ answer: signedIn("ada_lovelace") });

  const { anchor: nextAnchor } = createAnchor({
    answer: signedIn("grace_hopper"),
  });

  const spy = spyOnAnchor(anchor);

  const shell = new TanStackDevtoolsCore({
    config: { defaultOpen: true },
    plugins: [{ ...anchorDevtoolsPlugin({ anchor }), defaultOpen: true }],
  });

  shell.mount(document.body.appendChild(document.createElement("div")));

  const { host } = await waitForPluginPane("anchor");
  const next = anchorDevtoolsPlugin({ anchor: nextAnchor });
  const render = vi.spyOn(next, "render");

  shell.setConfig({ plugins: [{ ...next, defaultOpen: true }] });

  await waitFor(() => expect(render).toHaveBeenCalled(), {
    timeout: SHELL_TIMEOUT,
  });

  const { pane } = await waitForPluginPane("anchor");

  const hosts = Array.from(pane.querySelectorAll("div")).filter(
    (element) => element.shadowRoot !== null,
  );

  expect(hosts).toHaveLength(1);
  expect(hosts).not.toContain(host);
  expect(host.isConnected).toBe(false);
  expect(spy.live).toEqual({ diagnostics: 0, "diagnostics.events": 0 });

  shell.unmount();
}, 30_000);
