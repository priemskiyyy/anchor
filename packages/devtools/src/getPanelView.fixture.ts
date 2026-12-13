import { within } from "@testing-library/dom";

export const getPanelView = (container: ParentNode) => {
  const host = Array.from(container.querySelectorAll("div")).find(
    (element) => element.shadowRoot !== null,
  );

  const root = host?.shadowRoot?.firstElementChild;

  if (host === undefined || !(root instanceof HTMLElement)) {
    throw new Error("Expected the panel host and the inspector inside it");
  }

  return { host, root, view: within(root) };
};
