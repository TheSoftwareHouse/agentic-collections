export function listOrders(db, { limit = 50, offset = 0 } = {}) {
  return db
    .prepare(
      `SELECT id, customer_id AS customerId, total_cents AS totalCents, placed_at AS placedAt
       FROM orders ORDER BY placed_at DESC LIMIT ? OFFSET ?`,
    )
    .all(limit, offset)
    .map((row) => ({ ...row }));
}

export function listOrdersWithCustomer(db, { limit = 50, offset = 0 } = {}) {
  const orders = listOrders(db, { limit, offset });
  const findCustomer = db.prepare("SELECT name FROM customers WHERE id = ?");
  return orders.map((order) => ({
    ...order,
    customerName: findCustomer.get(order.customerId)?.name ?? null,
  }));
}
