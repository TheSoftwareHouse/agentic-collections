import { test } from "node:test";
import assert from "node:assert/strict";
import { addOrder, clearOrders, listOrders } from "../src/orders.js";

test("lists every order", () => {
  clearOrders();
  addOrder({ id: "o1", status: "placed" });
  addOrder({ id: "o2", status: "shipped" });
  assert.deepEqual(listOrders().map((o) => o.id), ["o1", "o2"]);
});
