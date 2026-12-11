import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb } from "../src/db.js";
import { listOrdersWithCustomer } from "../src/orders.js";

test("each order carries its customer's name", () => {
  const db = openDb();
  db.prepare("INSERT INTO customers (id, name) VALUES (?, ?)").run(1, "Ada");
  db.prepare("INSERT INTO customers (id, name) VALUES (?, ?)").run(2, "Grace");
  db.prepare("INSERT INTO orders (customer_id, total_cents, placed_at) VALUES (?, ?, ?)").run(1, 1200, "2026-01-01T10:00:00Z");
  db.prepare("INSERT INTO orders (customer_id, total_cents, placed_at) VALUES (?, ?, ?)").run(2, 800, "2026-01-02T10:00:00Z");
  assert.deepEqual(
    listOrdersWithCustomer(db).map((o) => [o.totalCents, o.customerName]),
    [[800, "Grace"], [1200, "Ada"]],
  );
});
