import { findOrder } from "./orders.js";

export function getOrder(id) {
  const order = findOrder(id);
  return order ? { status: 200, body: order } : { status: 404 };
}
