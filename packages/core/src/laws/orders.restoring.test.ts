import { testOrders } from "src/laws/testOrders.fixture";

testOrders("the first read still runs", {
  beginning: [],
  count: 28_168,
});
