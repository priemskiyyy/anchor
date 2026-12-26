import { testOrders } from "src/laws/testOrders.fixture";

testOrders("nobody could be reached", {
  beginning: [{ op: "read", how: "fails" }],
  count: 11_906,
});
