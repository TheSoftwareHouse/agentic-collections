export function applyDiscount(totalCents, percent) {
  if (percent < 0 || percent > 100) throw new RangeError("percent must be between 0 and 100");
  return Math.round(totalCents * (1 - percent / 100));
}

export function formatPrice(cents) {
  return `€${(cents / 100).toFixed(2)}`;
}
