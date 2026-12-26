import { testOrders } from "src/laws/testOrders.fixture";

testOrders("ada is signed in", {
  beginning: [{ op: "read", how: "now" }],
  count: 16_858,
});
