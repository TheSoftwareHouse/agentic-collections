import { test } from "node:test";
import assert from "node:assert/strict";
import { expireReservations } from "../src/reservations.js";

function fakeDb(changes) {
  const calls = [];
  return {
    calls,
    prepare: (sql) => ({
      run: (...args) => {
        calls.push({ sql, args });
        return { changes };
      },
    }),
  };
}

test("expires held reservations past their expiry and reports how many", () => {
  const db = fakeDb(2);
  assert.equal(expireReservations(db, 1_000), 2);
  assert.match(db.calls[0].sql, /UPDATE reservations SET status = 'expired' WHERE status = 'held'/);
  assert.deepEqual(db.calls[0].args, [1_000]);
});
