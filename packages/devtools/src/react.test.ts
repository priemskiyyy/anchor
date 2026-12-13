import { AnchorProvider } from "@priemskiyyy/anchor-react";
import type { RegisteredAnchor } from "@priemskiyyy/anchor-react";
import { TanStackDevtools } from "@tanstack/react-devtools";
import type { TanStackDevtoolsReactPlugin } from "@tanstack/react-devtools";
import { fireEvent, waitFor, within } from "@testing-library/dom";
import { act, cleanup, render } from "@testing-library/react";
import { Fragment, StrictMode, createElement } from "react";
import { afterEach, expect, test, vi } from "vitest";

import { createAnchor, signedIn } from "src/createAnchor.fixture";
import { getPanelView } from "src/getPanelView.fixture";
import {
  AnchorDevtools,
  AnchorDevtoolsPanel,
  anchorDevtoolsPlugin,
} from "src/react";
import { spyOnAnchor } from "src/spyOnAnchor.fixture";
import {
  SHELL_TIMEOUT,
  chooseShellTheme,
  getShellButton,
  stubResizeObserver,
  waitForPluginPane,
} from "src/tanstackShell.fixture";
import type { AnchorDevtoolsPanelProps } from "src/types/AnchorDevtoolsPanelProps";
import type { AnchorDevtoolsProps } from "src/types/AnchorDevtoolsProps";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

const createTree = (
  anchor: RegisteredAnchor,
  props: AnchorDevtoolsProps = { initialIsOpen: true },
) =>
  createElement(
    StrictMode,
    null,
    createElement(
      AnchorProvider,
      { anchor },
      createElement(AnchorDevtools, props),
    ),
  );

const getInspector = (container: HTMLElement) => {
  const root = container.querySelector("[data-anchor-devtools]")?.shadowRoot
    ?.firstElementChild;

  if (!(root instanceof HTMLElement)) {
    throw new Error("Expected the devtools root inside the shadow root");
  }

  return within(root);
};

const getRowTypes = (container: HTMLElement) =>
  Array.from(
    getInspector(container)
      .queryByLabelText("Event timeline")
      ?.querySelectorAll(".event-type") ?? [],
    (type) => type.textContent,
  );

test("Strict Mode mounts one inspector, and unmounting leaves no listener behind", () => {
  const { mock, anchor } = createAnchor();
  const spy = spyOnAnchor(anchor);
  const view = render(createTree(anchor));

  expect(
    view.container.querySelectorAll("[data-anchor-devtools]"),
  ).toHaveLength(1);
  expect(
    getInspector(view.container).getByRole("complementary", {
      name: "Anchor devtools",
    }).tagName,
  ).toBe("ASIDE");
  expect(spy.live).toEqual({ diagnostics: 1, "diagnostics.events": 1 });

  view.unmount();

  expect(spy.live).toEqual({ diagnostics: 0, "diagnostics.events": 0 });
  expect(mock.sessions).toEqual([]);
  expect(mock.reads).toEqual([]);
  expect(mock.tokens).toEqual([]);
  expect(mock.ends).toEqual([]);
});

test("a rerender keeps the mounted inspector, follows a replaced Anchor and a new event limit", async () => {
  const first = createAnchor({ answer: signedIn("ada_lovelace") });
  const second = createAnchor();
  const firstSpy = spyOnAnchor(first.anchor);
  const secondSpy = spyOnAnchor(second.anchor);
  const view = render(createTree(first.anchor));

  const getSearchBox = () =>
    getInspector(view.container).getByRole("searchbox", {
      name: "Filter events",
    });

  fireEvent.input(getSearchBox(), { target: { value: "started" } });
  await first.anchor.start();

  await waitFor(() =>
    expect(getRowTypes(view.container)).toEqual([
      "read started",
      "anchor started",
    ]),
  );

  view.rerender(
    createTree(second.anchor, { initialIsOpen: true, maxEvents: 1 }),
  );
  await second.anchor.start();

  expect(getSearchBox()).toHaveProperty("value", "started");
  expect(firstSpy.live).toEqual({ diagnostics: 0, "diagnostics.events": 0 });
  expect(secondSpy.live).toEqual({ diagnostics: 1, "diagnostics.events": 1 });

  fireEvent.input(getSearchBox(), { target: { value: "" } });

  await waitFor(() =>
    expect(getRowTypes(view.container)).toEqual(["session signed out"]),
  );
  view.unmount();
});

test("without props the inspector starts closed and keeps more than one event", async () => {
  const { anchor } = createAnchor();
  const view = render(createTree(anchor, {}));

  fireEvent.click(
    getInspector(view.container).getByRole("button", {
      name: "Open Anchor devtools",
    }),
  );
  await anchor.start();

  await waitFor(() =>
    expect(getRowTypes(view.container)).toEqual([
      "session signed out",
      "read completed",
      "read started",
      "anchor started",
    ]),
  );
  view.unmount();
});

const createPanelTree = (
  anchor: RegisteredAnchor,
  props: AnchorDevtoolsPanelProps,
) =>
  createElement(
    StrictMode,
    null,
    createElement(
      AnchorProvider,
      { anchor },
      createElement(AnchorDevtoolsPanel, props),
    ),
  );

const getPanelRowTypes = (container: ParentNode) =>
  Array.from(
    getPanelView(container).root.querySelectorAll(".event-type"),
    (type) => type.textContent,
  );

const RECORDED = [
  "session accepted",
  "read completed",
  "read started",
  "anchor started",
];

test("the panel mounts one host under Strict Mode, restyles it in place on a new theme, follows a replaced Anchor and a new event limit, and unmounting removes it", async () => {
  const first = createAnchor();
  const second = createAnchor({ name: "replacement" });
  const firstSpy = spyOnAnchor(first.anchor);
  const secondSpy = spyOnAnchor(second.anchor);
  const view = render(createPanelTree(first.anchor, { theme: "dark" }));
  const { host, root } = getPanelView(view.container);

  expect(
    Array.from(view.container.querySelectorAll("div")).filter(
      (element) => element.shadowRoot !== null,
    ),
  ).toHaveLength(1);
  expect(host.getAttribute("data-theme")).toBe("dark");
  expect(firstSpy.live).toEqual({ diagnostics: 1, "diagnostics.events": 1 });

  view.rerender(
    createPanelTree(second.anchor, { theme: "light", maxEvents: 1 }),
  );

  expect(getPanelView(view.container).host).toBe(host);
  expect(host.getAttribute("data-theme")).toBe("light");
  expect(root.querySelector(".session")?.textContent).toBe(
    "replacement · initializing · generation #0",
  );
  expect(firstSpy.live).toEqual({ diagnostics: 0, "diagnostics.events": 0 });
  expect(secondSpy.live).toEqual({ diagnostics: 1, "diagnostics.events": 1 });

  await second.anchor.start();

  await waitFor(() =>
    expect(getPanelRowTypes(view.container)).toEqual(["session signed out"]),
  );

  view.rerender(createPanelTree(second.anchor, { maxEvents: 1 }));

  expect(host.hasAttribute("data-theme")).toBe(false);

  view.unmount();

  expect(host.isConnected).toBe(false);
  expect(secondSpy.live).toEqual({ diagnostics: 0, "diagnostics.events": 0 });
});

test("the plugin renders the panel in a TanStack Devtools pane outside any provider, with the shell's theme, and unmounting the shell releases it", async () => {
  stubResizeObserver();

  const { anchor } = createAnchor({ answer: signedIn("ada_lovelace") });
  const spy = spyOnAnchor(anchor);
  const plugin: TanStackDevtoolsReactPlugin = anchorDevtoolsPlugin({ anchor });

  const view = render(
    createElement(TanStackDevtools, {
      config: { defaultOpen: true, theme: "dark" },
      plugins: [{ ...plugin, defaultOpen: true }],
    }),
  );

  const { pane, host } = await waitForPluginPane("anchor");

  expect([plugin.id, plugin.name]).toEqual(["anchor", "Anchor"]);
  expect(host.getAttribute("data-theme")).toBe("dark");

  await anchor.start();

  await waitFor(() => expect(getPanelRowTypes(pane)).toEqual(RECORDED));

  await chooseShellTheme("light");

  await waitFor(() => expect(host.getAttribute("data-theme")).toBe("light"), {
    timeout: SHELL_TIMEOUT,
  });
  expect(host.isConnected).toBe(true);

  view.unmount();

  expect(host.isConnected).toBe(false);
  expect(spy.live).toEqual({ diagnostics: 0, "diagnostics.events": 0 });
}, 30_000);

test("closing the plugin's tab unmounts the panel, and reopening it mounts the panel again with the events it recorded", async () => {
  stubResizeObserver();

  const { anchor } = createAnchor({ answer: signedIn("ada_lovelace") });
  const spy = spyOnAnchor(anchor);

  render(
    createElement(TanStackDevtools, {
      config: { defaultOpen: true },
      plugins: [{ ...anchorDevtoolsPlugin({ anchor }), defaultOpen: true }],
    }),
  );

  const { pane, host } = await waitForPluginPane("anchor");

  await anchor.start();

  await waitFor(() => expect(getPanelRowTypes(pane)).toEqual(RECORDED));

  fireEvent.click(getShellButton("Close Anchor"));

  await waitFor(() => expect(host.isConnected).toBe(false), {
    timeout: SHELL_TIMEOUT,
  });
  expect(spy.live).toEqual({ diagnostics: 0, "diagnostics.events": 0 });

  fireEvent.click(getShellButton("Anchor"));

  const reopened = await waitForPluginPane("anchor");

  expect(reopened.host).not.toBe(host);
  expect(getPanelRowTypes(reopened.pane)).toEqual(RECORDED);
  expect(spy.live).toEqual({ diagnostics: 1, "diagnostics.events": 1 });
}, 30_000);

test("a plugin created again on every render keeps its panel and the events it recorded", async () => {
  stubResizeObserver();

  const { anchor } = createAnchor({ answer: signedIn("ada_lovelace") });
  const spy = spyOnAnchor(anchor);

  const renderPlugin = vi.fn();

  const Shell = ({ title }: { title: string }) => {
    const plugin = anchorDevtoolsPlugin({ anchor });

    renderPlugin.mockImplementation(plugin.render);

    return createElement(
      Fragment,
      null,
      createElement("h1", null, title),
      createElement(TanStackDevtools, {
        config: { defaultOpen: true },
        plugins: [{ ...plugin, defaultOpen: true, render: renderPlugin }],
      }),
    );
  };

  const view = render(createElement(Shell, { title: "Inbox" }));
  const { pane, host } = await waitForPluginPane("anchor");

  await anchor.start();

  await waitFor(() => expect(getPanelRowTypes(pane)).toEqual(RECORDED));

  renderPlugin.mockClear();
  view.rerender(createElement(Shell, { title: "Settings" }));

  await waitFor(() => expect(renderPlugin).toHaveBeenCalled(), {
    timeout: SHELL_TIMEOUT,
  });
  await act(async () => {});

  expect(host.isConnected).toBe(true);
  expect((await waitForPluginPane("anchor")).host).toBe(host);
  expect(getPanelRowTypes(pane)).toEqual(RECORDED);
  expect(spy.live).toEqual({ diagnostics: 1, "diagnostics.events": 1 });

  view.unmount();

  expect(spy.live).toEqual({ diagnostics: 0, "diagnostics.events": 0 });
}, 30_000);

test("a plugin for another Anchor replaces the panel", async () => {
  stubResizeObserver();

  const { anchor } = createAnchor({ answer: signedIn("ada_lovelace") });

  const { anchor: nextAnchor } = createAnchor({
    answer: signedIn("grace_hopper"),
  });

  const spy = spyOnAnchor(anchor);

  const Shell = ({ observed }: { observed: RegisteredAnchor }) =>
    createElement(TanStackDevtools, {
      config: { defaultOpen: true },
      plugins: [
        { ...anchorDevtoolsPlugin({ anchor: observed }), defaultOpen: true },
      ],
    });

  const view = render(createElement(Shell, { observed: anchor }));
  const { host } = await waitForPluginPane("anchor");

  view.rerender(createElement(Shell, { observed: nextAnchor }));

  await waitFor(
    async () => {
      const { pane } = await waitForPluginPane("anchor");

      expect(host.isConnected).toBe(false);
      expect(
        Array.from(pane.querySelectorAll("div")).filter(
          (element) => element.shadowRoot !== null,
        ),
      ).toHaveLength(1);
    },
    { timeout: SHELL_TIMEOUT },
  );
  expect(spy.live).toEqual({ diagnostics: 0, "diagnostics.events": 0 });

  view.unmount();
}, 30_000);
