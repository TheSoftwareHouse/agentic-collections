export function listOrders(db, { limit = 50, offset = 0 } = {}) {
  return db
    .prepare(
      `SELECT id, customer_id AS customerId, total_cents AS totalCents, placed_at AS placedAt
       FROM orders ORDER BY placed_at DESC LIMIT ? OFFSET ?`,
    )
    .all(limit, offset)
    .map((row) => ({ ...row }));
}
