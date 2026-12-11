const orders = new Map();

export function saveOrder(order) {
  orders.set(order.id, { ...order });
}

export function findOrder(id) {
  return orders.get(id);
}

export function cancelOrder(id, now = new Date()) {
  const order = orders.get(id);
  if (!order) return undefined;
  const cancelled = { ...order, status: "cancelled", cancelledAt: new Date() };
  orders.set(id, cancelled);
  return cancelled;
}

export function clearOrders() {
  orders.clear();
}
