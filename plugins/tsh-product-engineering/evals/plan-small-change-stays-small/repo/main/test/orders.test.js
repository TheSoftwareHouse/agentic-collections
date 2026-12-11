import { test } from "node:test";
import assert from "node:assert/strict";
import { addOrder, clearOrders, listOrders } from "../src/orders.js";

test("the first page holds the default page size", () => {
  clearOrders();
  for (let i = 0; i < 30; i++) addOrder({ id: `o${i}` });
  assert.equal(listOrders().length, 20);
});

test("a page size above the maximum is capped", () => {
  clearOrders();
  for (let i = 0; i < 150; i++) addOrder({ id: `o${i}` });
  assert.equal(listOrders({ pageSize: 500 }).length, 100);
});
