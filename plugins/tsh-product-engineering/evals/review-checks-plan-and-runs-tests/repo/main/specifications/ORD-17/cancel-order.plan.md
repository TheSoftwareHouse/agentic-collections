# ORD-17: Cancel an order that has not shipped

## Goal

A customer can cancel an order that has not shipped yet, and a cancelled order
records when it was cancelled.

## Technical Context

- Persistence: `src/orders.js` (in-memory map). Routes: `src/routes.js`.
- Verification: `npm test` (node:test).

## Phase 1: Implementation

### Task 1: Cancel in persistence

- Add `cancelOrder(id, now)` to `src/orders.js`: sets `status` to `"cancelled"` and
  `cancelledAt` to `now`, and returns the updated order.
- Definition of Done: a placed order cancelled at a given `now` has
  `cancelledAt === now`.

### Task 2: Cancel route with the shipping rule

- Add `cancelOrderRoute(id)` to `src/routes.js`: 404 for an unknown order, **409 for
  an order whose status is `shipped` or `delivered`** (the order is left unchanged),
  200 with the updated order otherwise.
- Definition of Done: the three responses are covered by tests.

### Task 3: Tests

- `test/cancel.test.js`: cancelling a placed order records `cancelledAt`; cancelling a
  shipped order returns 409 and leaves the order unchanged; an unknown id returns 404.
- Definition of Done: `npm test` passes.
