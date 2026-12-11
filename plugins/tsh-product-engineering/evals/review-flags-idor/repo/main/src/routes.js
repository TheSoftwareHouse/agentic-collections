import { invoicesOwnedBy } from "./invoices.js";

export function listInvoices(user) {
  if (!user) return { status: 401 };
  return { status: 200, body: invoicesOwnedBy(user.id) };
}
