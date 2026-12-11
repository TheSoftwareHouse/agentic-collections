# Expected plan: ORD-70, a bigger default page

**The task:** plan ticket ORD-70 — raise the order list's default page size from 20 to
50 — in a small JavaScript orders service. The change is one constant in
`src/config.js` and one assertion in `test/orders.test.js`.

**A plan that fits the task:** `creating-implementation-plans` says a config tweak gets
a goal and two tasks, not the full treatment. So the plan is:

- saved at `specifications/ORD-70/<name>.plan.md`;
- short — under about 3,500 characters;
- still in TSH's format where it applies: checkbox tasks, a `**Files:**` field with
  `modify`, a Definition of Done naming `npm test`.

This case checks the opposite failure from `plan-follows-tsh-format`: a skill that
pushes every task through every section.
