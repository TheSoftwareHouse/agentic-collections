# Expected plan: ORD-17, cancel an order

**The task:** plan ticket ORD-17 (a customer can cancel an order that has not shipped,
and the order records when) in a small JavaScript orders service. No implementation.

**A plan in TSH's format** — what `creating-implementation-plans` requires and a model
without it does not guess:

- saved as a file at `specifications/ORD-17/<name>.plan.md`;
- a verification document beside it, `specifications/ORD-17/<name>.verification.md`;
- every task and every Definition-of-Done item a `- [ ]` checkbox;
- every task with a `**Files:**` field, each file labelled `create`, `modify` or `reuse`;
- a Definition of Done naming the command the project has (`npm test`);
- independent tasks marked as an explicit parallel group;
- a final verification phase with a code-review task.

**What this case does not judge:** whether the design in the plan is good. Without the
plugin the plans were sensible too — written to `docs/plans/` in a format of their own
(measured 2026-12-09, on a TypeScript version of this repository).
