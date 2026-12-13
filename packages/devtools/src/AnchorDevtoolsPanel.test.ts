import { fireEvent, waitFor } from "@testing-library/dom";
import { afterEach, expect, test } from "vitest";

import { AnchorDevtoolsPanel } from "src/AnchorDevtoolsPanel";
import { createAnchor, signedIn } from "src/createAnchor.fixture";
import { getPanelView } from "src/getPanelView.fixture";
import { spyOnAnchor } from "src/spyOnAnchor.fixture";
import { embeddedStyles, styles } from "src/styles";

afterEach(() => {
  document.body.replaceChildren();
  localStorage.clear();
});

const createContainer = () =>
  document.body.appendChild(document.createElement("div"));

const getRowTypes = (container: HTMLElement) =>
  Array.from(
    getPanelView(container)
      .view.getByLabelText("Event timeline")
      .querySelectorAll(".event-type"),
    (type) => type.textContent,
  );

// jsdom gives a style element in a shadow root no sheet, so its text is parsed into one.
const findCssRules = (container: HTMLElement, selector: string) => {
  const sheet = new CSSStyleSheet();

  sheet.replaceSync(
    getPanelView(container).host.shadowRoot?.querySelector("style")
      ?.textContent ?? "",
  );

  return Array.from(sheet.cssRules).flatMap((rule) => {
    const media = rule instanceof CSSMediaRule ? rule.conditionText : null;

    const inner =
      rule instanceof CSSMediaRule ? Array.from(rule.cssRules) : [rule];

    return inner.flatMap((style) => {
      if (!(style instanceof CSSStyleRule) || style.selectorText !== selector) {
        return [];
      }

      return [{ media, style: style.style }];
    });
  });
};

test("the panel fills its container with the inspector and none of the floating controls, and records what the floating one does", async () => {
  const { mock, anchor } = createAnchor({ answer: signedIn("ada_lovelace") });
  const spy = spyOnAnchor(anchor);
  const container = createContainer();
  const panel = new AnchorDevtoolsPanel({ anchor });

  expect(spy.live).toEqual({ diagnostics: 0, "diagnostics.events": 0 });

  panel.mount(container);

  const { host, root, view } = getPanelView(container);

  expect(container.childElementCount).toBe(1);
  expect(root.tagName).toBe("SECTION");
  expect(root.getAttribute("aria-label")).toBe("Anchor devtools");
  expect(host.shadowRoot?.querySelector("style")?.textContent).toBe(
    `${styles}${embeddedStyles}`,
  );
  expect(
    findCssRules(container, ":host").map(({ style }) => [
      style.display,
      style.height,
    ]),
  ).toEqual([
    ["", ""],
    ["block", "100%"],
  ]);
  expect(
    findCssRules(container, ".inspector").map(({ style }) => [
      style.display,
      style.height,
    ]),
  ).toEqual([["flex", "100%"]]);
  expect(view.queryByRole("button", { name: "Open Anchor devtools" })).toBe(
    null,
  );
  expect(view.queryByRole("button", { name: "Close devtools" })).toBe(null);
  expect(view.queryByRole("button", { name: /^Dock/ })).toBe(null);
  expect(view.queryByRole("separator")).toBe(null);
  expect(spy.live).toEqual({ diagnostics: 1, "diagnostics.events": 1 });

  await anchor.start();

  await waitFor(() =>
    expect(getRowTypes(container)).toEqual([
      "session accepted",
      "read completed",
      "read started",
      "anchor started",
    ]),
  );
  expect(root.querySelector(".principal")?.textContent).toBe(
    "principal hidden",
  );

  fireEvent.click(view.getByRole("checkbox", { name: "Show values" }));

  expect(root.querySelector(".principal")?.textContent).toBe(
    "https://login.example.com · ada_lovelace",
  );

  fireEvent.click(view.getByRole("button", { name: "Pause" }));

  expect(spy.live).toEqual({ diagnostics: 1, "diagnostics.events": 0 });

  await anchor.sync();

  expect(getRowTypes(container)).toHaveLength(4);
  expect(mock.tokens).toEqual([]);
  expect(mock.ends).toEqual([]);
  panel.unmount();
});

test("mounting on the same container applies a new theme in place, and no theme follows the system", () => {
  const { anchor } = createAnchor();
  const spy = spyOnAnchor(anchor);
  const container = createContainer();
  const panel = new AnchorDevtoolsPanel({ anchor });

  panel.mount(container, { theme: "dark" });

  const { host, view } = getPanelView(container);

  fireEvent.input(view.getByRole("searchbox", { name: "Filter events" }), {
    target: { value: "token" },
  });

  expect(host.getAttribute("data-theme")).toBe("dark");

  panel.mount(container, { theme: "light" });

  expect(container.childElementCount).toBe(1);
  expect(getPanelView(container).host).toBe(host);
  expect(host.getAttribute("data-theme")).toBe("light");
  expect(view.getByRole("searchbox", { name: "Filter events" })).toHaveProperty(
    "value",
    "token",
  );
  expect(spy.live).toEqual({ diagnostics: 1, "diagnostics.events": 1 });

  panel.mount(container);

  expect(getPanelView(container).host).toBe(host);
  expect(host.hasAttribute("data-theme")).toBe(false);
  panel.unmount();
});

test("an explicit theme wins over the system preference, and the light palette is the same for both", () => {
  const { anchor } = createAnchor();
  const container = createContainer();
  const panel = new AnchorDevtoolsPanel({ anchor });

  panel.mount(container, { theme: "light" });

  const light = findCssRules(container, ':host([data-theme="light"])');
  const system = findCssRules(container, ':host(:not([data-theme="dark"]))');

  expect(light.map(({ media }) => media)).toEqual([null]);
  expect(system.map(({ media }) => media)).toEqual([
    "(prefers-color-scheme: light)",
  ]);
  expect(light[0]?.style.getPropertyValue("--bg")).toBe("#ffffff");
  expect(light[0]?.style.cssText).toBe(system[0]?.style.cssText);
  panel.unmount();
});

test("mounting on another container moves the panel there with its recorded events, and the old one is left empty", async () => {
  const { mock, anchor } = createAnchor({ answer: signedIn("ada_lovelace") });
  const spy = spyOnAnchor(anchor);
  const first = createContainer();
  const second = createContainer();
  const panel = new AnchorDevtoolsPanel({ anchor, maxEvents: 3 });

  panel.mount(first, { theme: "dark" });
  await anchor.start();

  await waitFor(() =>
    expect(getRowTypes(first)).toEqual([
      "session accepted",
      "read completed",
      "read started",
    ]),
  );

  const stale = getPanelView(first).root;

  panel.mount(second);

  expect(first.childElementCount).toBe(0);
  expect(getPanelView(second).host.hasAttribute("data-theme")).toBe(false);
  expect(getRowTypes(second)).toEqual([
    "session accepted",
    "read completed",
    "read started",
  ]);
  expect(spy.live).toEqual({ diagnostics: 1, "diagnostics.events": 1 });

  mock.push({ status: "signed-out" });

  await waitFor(() =>
    expect(getRowTypes(second)).toEqual([
      "session signed out",
      "session accepted",
      "read completed",
    ]),
  );
  expect(stale.querySelectorAll(".event-type")).toHaveLength(3);
  panel.unmount();
});

test("unmounting removes the host and stops observing, unmounting twice does nothing, and setAnchor follows another Anchor", async () => {
  const original = createAnchor();
  const replacement = createAnchor({ name: "replacement" });
  const originalSpy = spyOnAnchor(original.anchor);
  const replacementSpy = spyOnAnchor(replacement.anchor);
  const container = createContainer();
  const panel = new AnchorDevtoolsPanel({ anchor: original.anchor });

  panel.mount(container);
  panel.setAnchor(replacement.anchor);

  expect(originalSpy.live).toEqual({ diagnostics: 0, "diagnostics.events": 0 });
  expect(replacementSpy.live).toEqual({
    diagnostics: 1,
    "diagnostics.events": 1,
  });
  expect(
    getPanelView(container).root.querySelector(".session")?.textContent,
  ).toBe("replacement · initializing · generation #0");

  panel.unmount();
  panel.unmount();

  expect(container.childElementCount).toBe(0);
  expect(replacementSpy.live).toEqual({
    diagnostics: 0,
    "diagnostics.events": 0,
  });

  await replacement.anchor.start();
  panel.mount(container);

  expect(
    getPanelView(container).view.getByText("Waiting for events").tagName,
  ).toBe("STRONG");
  panel.unmount();
});
