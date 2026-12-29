// @vitest-environment node
import { Anchor } from "@priemskiyyy/anchor";
import { createMockAdapter } from "@priemskiyyy/anchor/mock";
import { online } from "src/online";
import { expect, test } from "vitest";

test("outside a browser, `online()` installs nothing and the Anchor starts", async () => {
  const mock = createMockAdapter<{ name: string }>({
    answer: { status: "signed-out" },
  });

  const anchor = new Anchor({
    adapter: mock.adapter,
    hints: [online()],
  });

  await anchor.start();

  expect(typeof window).toBe("undefined");
  expect(anchor.session.get()).toEqual({ status: "signed-out" });
  anchor.dispose();
});
