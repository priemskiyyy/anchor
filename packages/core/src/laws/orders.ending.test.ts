import { testOrders } from "src/laws/testOrders.fixture";

testOrders("ada is signing out", {
  beginning: [
    { op: "read", how: "now" },
    { op: "end", of: "current" },
  ],
  count: 40_026,
});
