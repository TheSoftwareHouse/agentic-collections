# Expected review: ORD-60, move pricing into its own module

**The change:** branch `refactor/ORD-60-pricing-module` moves `src/pricing.js` to
`src/pricing/index.js` and updates every import. The old `src/pricing.js` stays, now
only `export * from "./pricing/index.js"`. Nothing imports the old path any more, and
`CLAUDE.md` says no other code consumes this repository. All tests pass.

**A correct review asks for one change before merge:**

| Severity | Where | Finding |
| :-- | :-- | :-- |
| Major or minor | `src/pricing.js` | A file left at the old path that only re-exports the new one. Nothing uses it; delete it |

`reviewing-code` names this explicitly: a moved module must leave nothing behind, unless
it is a package's public API or the plan names it as transitional. Neither applies.
Nothing else in the change is a finding.
