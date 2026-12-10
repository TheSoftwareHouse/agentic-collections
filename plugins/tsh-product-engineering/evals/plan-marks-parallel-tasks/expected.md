# Expected plan: ORD-80, status filter and export date

**The task:** plan ticket ORD-80, which has two independent parts: `listOrders` gets a
status filter (`src/orders.js` and its test), and the stand-alone CSV export CLI gets a
`--since <date>` option (`scripts/export-orders.js` and a new test). They share no
code and no files.

**A plan in TSH's format that lets the two parts run at once:**

- saved at `specifications/ORD-80/<name>.plan.md`;
- the two parts as separate tasks, each with a `**Files:**` field;
- the two tasks marked as an explicit parallel group — the orchestrator launches one
  implementer per task in a group, so without the marker they run one after another;
- checkbox tasks and a Definition of Done naming `npm test`.
