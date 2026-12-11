import { test } from "node:test";
import assert from "node:assert/strict";
import { clearOrders, saveOrder, findOrder } from "../src/orders.js";

test("finds a saved order", () => {
  clearOrders();
  saveOrder({ id: "o1", customerId: "c1", status: "placed" });
  assert.equal(findOrder("o1")?.status, "placed");
});
