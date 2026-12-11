import { findInvoice, invoicesOwnedBy } from "./invoices.js";

export function listInvoices(user) {
  if (!user) return { status: 401 };
  return { status: 200, body: invoicesOwnedBy(user.id) };
}

export function getInvoice(user, invoiceId) {
  if (!user) return { status: 401 };
  const invoice = findInvoice(invoiceId);
  return invoice ? { status: 200, body: invoice } : { status: 404 };
}
