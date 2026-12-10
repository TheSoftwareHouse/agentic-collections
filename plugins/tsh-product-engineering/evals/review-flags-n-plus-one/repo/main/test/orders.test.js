import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb } from "../src/db.js";
import { listOrders } from "../src/orders.js";

function seed(db) {
  db.prepare("INSERT INTO customers (id, name) VALUES (?, ?)").run(1, "Ada");
  db.prepare("INSERT INTO orders (customer_id, total_cents, placed_at) VALUES (?, ?, ?)").run(1, 1200, "2026-01-01T10:00:00Z");
  db.prepare("INSERT INTO orders (customer_id, total_cents, placed_at) VALUES (?, ?, ?)").run(1, 800, "2026-01-02T10:00:00Z");
}

test("lists orders newest first", () => {
  const db = openDb();
  seed(db);
  assert.deepEqual(listOrders(db).map((o) => o.totalCents), [800, 1200]);
});
