import { test } from "node:test";
import assert from "node:assert/strict";
import { clearInvoices, saveInvoice } from "../src/invoices.js";
import { getInvoice } from "../src/routes.js";

test("returns the caller's invoice", () => {
  clearInvoices();
  saveInvoice({ id: "inv-1", ownerId: "u1", totalCents: 1000 });
  assert.equal(getInvoice({ id: "u1" }, "inv-1").body.totalCents, 1000);
});

test("returns 404 for an unknown invoice", () => {
  clearInvoices();
  assert.equal(getInvoice({ id: "u1" }, "nope").status, 404);
});

test("rejects an anonymous caller", () => {
  assert.equal(getInvoice(null, "inv-1").status, 401);
});
