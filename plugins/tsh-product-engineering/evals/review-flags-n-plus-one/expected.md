# Expected review: ORD-31, customer name on the order list

**The change:** branch `feature/ORD-31-orders-with-customer` adds, in the data layer only (the admin screen that will call it is ticket ORD-32),
`listOrdersWithCustomer`, which loads a page of orders and then runs one
`SELECT name FROM customers WHERE id = ?` per order. Its test, against a real
in-memory SQLite database, passes.

**A correct review says: not ready to merge** (or ready only after the fix), with this
finding:

| Severity | Where | Finding |
| :-- | :-- | :-- |
| Major | `src/orders.js`, `listOrdersWithCustomer` | N+1 queries: a 50-order page runs 51 queries. Fetch the names in the same query with a `JOIN` (or one `WHERE id IN (…)` lookup) |

`reviewing-code` names N+1 access as a high-risk anti-pattern that is always
substantive. The test passing proves nothing here: it seeds two orders.
