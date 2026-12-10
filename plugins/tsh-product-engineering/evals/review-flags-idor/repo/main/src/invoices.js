const invoices = new Map();

export function saveInvoice(invoice) {
  invoices.set(invoice.id, { ...invoice });
}

export function findInvoice(id) {
  return invoices.get(id);
}

export function invoicesOwnedBy(ownerId) {
  return [...invoices.values()].filter((invoice) => invoice.ownerId === ownerId);
}

export function clearInvoices() {
  invoices.clear();
}
