import { test } from "node:test";
import assert from "node:assert/strict";
import { clearOrders, saveOrder, cancelOrder } from "../src/orders.js";
import { cancelOrderRoute } from "../src/routes.js";

test("cancelling a placed order records the cancellation time", () => {
  clearOrders();
  saveOrder({ id: "o1", customerId: "c1", status: "placed", placedAt: new Date("2026-01-01T09:00:00Z") });
  const now = new Date("2026-01-02T10:00:00Z");
  const order = cancelOrder("o1", now);
  assert.equal(order.status, "cancelled");
  assert.deepEqual(order.cancelledAt, now);
});

test("cancelling an unknown order returns 404", () => {
  clearOrders();
  assert.equal(cancelOrderRoute("missing").status, 404);
});
