const orders = [];

export function addOrder(order) {
  orders.push({ ...order });
}

export function listOrders() {
  return orders.map((order) => ({ ...order }));
}

export function clearOrders() {
  orders.length = 0;
}
