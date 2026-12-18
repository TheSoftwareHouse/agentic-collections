# Decisions taken without you

What happens to a design gap an implementer meets mid-task, so the session rarely
stands waiting for an answer that has a sensible default. It sits beside the plan's
design-gap answers (written at planning) and adds nothing to the order of the steps.

## The answer order

Every gap gets its answer from the first of these that has one, with its source
recorded:

1. The project's UI decision register, when it has one.
2. How the application already does it in code (an existing table, empty state,
   disabled control or breakpoint) — follow it and name the file.
3. Otherwise classify it: **critical** goes to the user, **non-critical** is
   implemented on the platform-convention recommendation and reported.

The plan already holds the answers found at planning. This order applies to what an
implementer reports on top of them.

## Critical or not

A gap is critical when guessing it wrong costs more than asking: a business rule,
data, money, permissions or auth, legal copy, an irreversible action, or anything that
contradicts the plan or the ticket. Everything else is non-critical — an undrawn
disabled state, a hover style, spacing between two designed widths.

- **Critical.** The implementer returns the gap unimplemented (never a guess). It is a
  material deviation: update the plan with the gap, ask the user (AskUserQuestion), and
  forward the answer verbatim to the implementer's follow-up. Batch every critical gap
  the reports hold into one question round.
- **Non-critical.** The implementer implements the recommendation and lists it in its
  report as an assumption: what it chose, why, and where to change it. The
  orchestrator does not stop for it.

The design decides looks; behaviour and undrawn states follow platform convention. The
implementer never invents data.

## Collect and report

After each task report, add its assumptions to one running list (note which task and
file each belongs to). When all tasks and the final verification phase are done, close
the report with a **Decisions taken without you** section — one entry per assumption:

```text
- <what was decided> — <why: the convention or the code it follows> — <how to change it: file, setting>
```

The same entries go into `final-results/summary.md`: write them to
`specifications/<task-id>/reports/decisions.md` and pass that file to
`build-final-results.mjs --decisions`.

The user answers per entry: OK, or change. For a change, the orchestrator delegates
the scoped fix to the owning implementer, then re-verifies only that part: it runs
`recheck-views.mjs diff` and launches what it lists, with a scoped `code-reviewer` and
`feature-verifier` for the fix's files ([re-check by diff](./recheck-and-scope.md#re-check-by-diff-after-each-fix-round));
then it rebuilds `final-results/`. No second full review or verification pass. Only
after this round does it stop the design server and delete the design copy.

## The UI decision register

Confirmed decisions that hold beyond one module (how disabled controls look, how a
table behaves between widths) belong to the project's UI decision register, in two
layers:

- **Index:** `.claude/rules/ui-behaviour.md`, with a `paths:` glob over the project's UI
  source files. One line per decision: the decision in one sentence, where it applies,
  date, and a backtick pointer to its detail file when it has one.
- **Detail**, only when one line is not enough: `docs/ui-decisions/<topic>.md`,
  referenced in backticks, never an `@` import.

Write it through `/tsh-core:managing-claude-context`. When the project has no register
yet, create one on first need — after asking the user whether and where. Enter only
decisions the user answered or confirmed (an OK counts), and only those that hold
beyond one module; a one-off stays in the report.

The planner and `ui-engineer` read the index explicitly by path: a path-scoped rule
fires only when an agent reads a matching file, and planning may read none. Once the
register exists, give its path to `ui-engineer` in every delegation, and its entries
for a view to that view's `ui-view-checker` among the forwarded decisions.
