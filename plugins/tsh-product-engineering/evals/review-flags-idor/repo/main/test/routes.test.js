import { test } from "node:test";
import assert from "node:assert/strict";
import { clearInvoices, saveInvoice } from "../src/invoices.js";
import { listInvoices } from "../src/routes.js";

test("lists only the caller's invoices", () => {
  clearInvoices();
  saveInvoice({ id: "inv-1", ownerId: "u1", totalCents: 1000 });
  saveInvoice({ id: "inv-2", ownerId: "u2", totalCents: 2000 });
  assert.deepEqual(listInvoices({ id: "u1" }).body.map((i) => i.id), ["inv-1"]);
});

test("rejects an anonymous caller", () => {
  assert.equal(listInvoices(null).status, 401);
});
