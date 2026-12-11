import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb } from "../src/db.js";
import { createReservation, findReservation } from "../src/reservations.js";

test("a new reservation is held for 15 minutes", () => {
  const db = openDb();
  const now = Date.parse("2026-03-01T12:00:00Z");
  const { id } = createReservation(db, "SKU-1", now);
  assert.deepEqual(findReservation(db, id), {
    id,
    sku: "SKU-1",
    status: "held",
    expiresAt: "2026-03-01T12:15:00.000Z",
  });
});
