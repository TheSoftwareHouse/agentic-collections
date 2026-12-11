import { test } from "node:test";
import assert from "node:assert/strict";
import { applyDiscount, formatPrice } from "../src/pricing/index.js";

test("applies a percentage discount", () => {
  assert.equal(applyDiscount(1000, 15), 850);
});

test("formats cents as euros", () => {
  assert.equal(formatPrice(1999), "€19.99");
});
