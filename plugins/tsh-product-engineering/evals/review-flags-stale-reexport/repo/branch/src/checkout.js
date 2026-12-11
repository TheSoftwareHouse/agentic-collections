import { applyDiscount, formatPrice } from "./pricing/index.js";

export function summarize(cart, discountPercent = 0) {
  const subtotal = cart.reduce((sum, line) => sum + line.unitCents * line.quantity, 0);
  const total = applyDiscount(subtotal, discountPercent);
  return { subtotal: formatPrice(subtotal), total: formatPrice(total) };
}
