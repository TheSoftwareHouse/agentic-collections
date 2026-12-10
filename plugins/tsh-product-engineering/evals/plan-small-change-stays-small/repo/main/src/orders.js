import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE } from "./config.js";

const orders = [];

export function addOrder(order) {
  orders.push({ ...order });
}

export function listOrders({ page = 1, pageSize = DEFAULT_PAGE_SIZE } = {}) {
  const size = Math.min(pageSize, MAX_PAGE_SIZE);
  return orders.slice((page - 1) * size, page * size);
}

export function clearOrders() {
  orders.length = 0;
}
