import { test } from "node:test";
import assert from "node:assert/strict";
import { summarize } from "../src/checkout.js";

test("summarizes a cart with a discount", () => {
  assert.deepEqual(summarize([{ unitCents: 500, quantity: 2 }], 10), { subtotal: "€10.00", total: "€9.00" });
});
