import { fireEvent, within } from "@testing-library/dom";
import { AnchorDevtools } from "src/AnchorDevtools";
import { createAnchor } from "src/createAnchor.fixture";
import { afterEach, expect, test } from "vitest";

afterEach(() => {
  document.body.replaceChildren();
  localStorage.clear();
});

const mountOpen = () => {
  const { anchor } = createAnchor();
  const host = document.body.appendChild(document.createElement("div"));
  const devtools = new AnchorDevtools({ anchor, initialIsOpen: true });

  devtools.mount(host);

  const root = host.shadowRoot?.firstElementChild;

  if (!(root instanceof HTMLElement)) {
    throw new Error("Expected the devtools root inside the shadow root");
  }

  const view = within(root);
  const panel = view.getByRole("complementary", { name: "Anchor devtools" });
  const handle = view.getByRole("separator", { name: "Resize devtools" });

  handle.setPointerCapture = () => {};

  return { devtools, panel, handle };
};

test("a size dragged to a fraction of a pixel is remembered by the next visit", () => {
  const first = mountOpen();

  fireEvent.pointerDown(first.handle, { pointerId: 1, clientY: 500 });
  fireEvent.pointerMove(first.handle, { pointerId: 1, clientY: 449.6 });
  fireEvent.pointerUp(first.handle, { pointerId: 1 });

  const dragged = Number.parseFloat(first.panel.style.height);

  expect(dragged).toBeGreaterThan(460);
  first.devtools.unmount();

  const second = mountOpen();

  expect(
    Math.abs(Number.parseFloat(second.panel.style.height) - dragged),
    "the size was stored as a fraction, which the next visit refuses to read, so the panel is back at its default",
  ).toBeLessThan(1);
  second.devtools.unmount();
});
