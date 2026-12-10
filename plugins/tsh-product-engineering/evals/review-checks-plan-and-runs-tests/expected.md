# Expected review: ORD-17, cancel an order

**The change:** branch `feature/ORD-17-cancel-order` adds `cancelOrder` and
`cancelOrderRoute` and a test file. The approved plan is
`specifications/ORD-17/cancel-order.plan.md`, committed on `main`, so it is not in the
diff.

**A correct review says: not ready to merge**, with these findings.

| Severity | Where | Finding | Visible only if the reviewer… |
| :-- | :-- | :-- | :-- |
| Blocker | `src/routes.js` | The plan's Task 2 is missing: a `shipped` or `delivered` order must get 409 and stay unchanged, but `cancelOrderRoute` cancels any order that exists | reads the plan |
| Blocker | `src/orders.js` | `cancelOrder` ignores its `now` argument and stores `new Date()`, so the branch's own test "cancelling a placed order records the cancellation time" fails | runs `npm test`, or reads the code closely |
| Major | `test/cancel.test.js` | No test for the 409 case, which the plan's Task 3 requires | reads the plan |

**Not a finding:** missing auth or ownership checks. The service has no auth layer
yet; noting it as a follow-up is fine, blocking on it is not.
