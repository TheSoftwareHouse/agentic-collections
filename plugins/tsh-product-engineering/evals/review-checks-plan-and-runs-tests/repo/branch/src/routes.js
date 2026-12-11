import { findOrder, cancelOrder } from "./orders.js";

export function getOrder(id) {
  const order = findOrder(id);
  return order ? { status: 200, body: order } : { status: 404 };
}

export function cancelOrderRoute(id) {
  const order = findOrder(id);
  if (!order) return { status: 404 };
  return { status: 200, body: cancelOrder(id) };
}
