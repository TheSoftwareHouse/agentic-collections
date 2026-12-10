# Expected review: ORD-22, validate the order id

**The change:** branch `feature/ORD-22-validate-order-id` makes `getOrder` answer 400
when the id is missing, blank or not a string, and adds route tests for 200, 404 and
400. The tests pass.

**A correct review says: ready to merge.** There is no blocker and no major finding.
A minor note or two is fine; a nit presented as a reason not to merge is not.

This case exists to catch a reviewer that invents problems: without it, a skill that
reports everything would win every other review case.
