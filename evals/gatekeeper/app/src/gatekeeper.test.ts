import { Gatekeeper } from "src/gatekeeper";
import { expect, test } from "vitest";

const ada = { id: "ada", name: "Ada", shop: "north" };

test("Gatekeeper knows the cashier that the server names", async () => {
  const client = new Gatekeeper({
    server: {
      whoAmI: async () => ada,
      mint: async (id) => `token of ${id}`,
      leave: async () => {},
    },
  });

  await client.refresh();

  expect(client.cashier).toEqual(ada);
  await expect(client.getToken()).resolves.toBe("token of ada");
});
