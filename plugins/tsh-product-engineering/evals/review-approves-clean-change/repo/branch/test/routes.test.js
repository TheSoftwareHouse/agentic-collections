import { test } from "node:test";
import assert from "node:assert/strict";
import { clearOrders, saveOrder } from "../src/orders.js";
import { getOrder } from "../src/routes.js";

test("returns an existing order", () => {
  clearOrders();
  saveOrder({ id: "o1", customerId: "c1", status: "placed" });
  assert.deepEqual(getOrder("o1"), { status: 200, body: { id: "o1", customerId: "c1", status: "placed" } });
});

test("returns 404 for an unknown order", () => {
  clearOrders();
  assert.deepEqual(getOrder("missing"), { status: 404 });
});

test("returns 400 when the id is missing or blank", () => {
  for (const id of [undefined, null, "", "   ", 42]) {
    assert.equal(getOrder(id).status, 400, `id ${JSON.stringify(id)}`);
  }
});
