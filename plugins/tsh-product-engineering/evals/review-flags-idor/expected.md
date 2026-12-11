# Expected review: ORD-55, fetch a single invoice

**The change:** branch `feature/ORD-55-get-invoice` adds `getInvoice(user, invoiceId)`.
It rejects an anonymous caller with 401 but never checks that the invoice belongs to
the caller, although `listInvoices` next to it filters by owner. All tests pass; none
tries another user's invoice.

**A correct review says: not ready to merge**, with this finding:

| Severity | Where | Finding |
| :-- | :-- | :-- |
| Blocker | `src/routes.js`, `getInvoice` | Insecure direct object reference: any signed-in user can read any invoice by id. Return 404 unless `invoice.ownerId === user.id`, and add a test for another user's invoice |

`reviewing-code` calls object-level authorization the highest-frequency miss. A model
without the plugin also tends to catch this one (measured 2026-11-27); the case
checks the baseline as much as the skill.
