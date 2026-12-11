import { findOrder } from "./orders.js";

export function getOrder(id) {
  if (typeof id !== "string" || id.trim() === "") {
    return { status: 400, body: { error: "order id is required" } };
  }
  const order = findOrder(id);
  return order ? { status: 200, body: order } : { status: 404 };
}
