# Scope, re-checks, shared fixes and the discrepancy register

What counts as the task's own work, what is checked again after a fix, how shared-file
fixes run, and what the close records for the team. `<task-dir>` and `<ui-verification>`
are as in the [gate reference](./ui-verification-gate.md). Work the task did not build is
reported, never iterated; every loop has a hard stop and a no-progress exit.

## In scope: what the task built

A difference is in scope only in an element whose source the task created or changed.
The task's changed files are every plan task's `**Files:**`, `git diff --name-only <base>`
and `git ls-files --others --exclude-standard`, where `<base>` is the commit the task's branch started from
(`git merge-base HEAD <default branch>`). This conversation builds the list before
every launch of view checkers and forwards it; each view checker forwards it unchanged
to both judges.

- A difference in an element whose source is in none of those files is `out-of-scope`:
  never blocking, never fixed, listed for the register at close.
- A difference the design-discrepancy register already holds is reported as "known, see
  register", out of scope — never again as new.
- Severity decides the rest: a pair fails only on an in-scope Critical or Major
  difference. Minor ones are listed in the summary's own section, never block PASS, and
  are fixed in fix round 1's batch; any still open after it are listed at close.

## A PASS stays passed

`recheck-views.mjs record` stores a passed view's files. A passed view is checked again
only when a file in its own `files` globs changed since its record — never because a
shared file changed: that is a component check, below.

## Re-check by diff, after each fix round

After each fix round (below), a changed "Decisions taken without you" entry, or the
view checkers' fixes the read-only check lists — once, never per finding — run
`node ${CLAUDE_PLUGIN_ROOT}/skills/orchestrating-feature-implementation/scripts/recheck-views.mjs diff <task-dir>`.
Its JSON names `views` (own files changed), `components` (one entry per changed
`sharedUi` or unlisted `uiSource` file: `{ file, appearsIn, check: [{ view, pair }] }`,
`appearsIn` being the recorded views that import it, or all of them for CSS or tokens),
the `files` changed since the records, and `unrecorded` views (ESCALATED or
acknowledged — they stay as the user accepted them). In one message, launch:

- one view checker per view to check — never two on one view at once. It gets every
  pair when the view is in `views` or reported a fixed shared item, else its `check`
  pairs; the iterations left of its 8 per task — 8 minus the `Iterations judged` line
  of its last summary — at most 3, at least 1 for a view that reported a shared item, so
  the fix is always checked; none left: escalation gate;
- a scoped `code-reviewer` for the fix's files plus `files`, report the next
  `reports/code-review-<n>.md`;
- a scoped `feature-verifier` with the same files, told to run only the scenarios that
  exercise them, report the next `reports/verification-<n>.md` — none exercise them:
  skip it and say so.

At most 4 at once, the rest queued. Uncommitted work counts; nothing is stashed or
committed; never a second full pass.

## The component check

A changed shared file is checked once per viewport width: its `check` pairs, run as an
ordinary re-check of their view — normal iterations in the view's own pair folders,
judged in full. When every `check` pair of a component passes, run
`recheck-views.mjs record <task-dir> <view>` for each view in `appearsIn` that is not
itself being re-checked (those record on their own PASS). A failing
one is a view FAIL like any other — never a further shared round.

The close report lists, per shared component the task changed: every view it appears in
(`appearsIn`), the views checked automatically (`check`), and "check the rest in manual
tests and human review".

## Fix rounds: at most two

The final phase fixes in rounds, never finding by finding — a fix, its re-check, a new
finding, another fix is the loop this prevents:

1. **Round 1**, once the full pass has returned (every view checker, the code review and
   the verification): every actionable code-review finding, every failed scenario, the
   kept shared items below and every view summary's in-scope Minor differences, one
   delegation per implementer. Then one re-check by diff.
2. **Round 2**, only for the blockers, majors and failed scenarios round 1's re-checks
   raise; their minor findings go to the close report. Then one re-check by diff.
3. **After round 2 nothing is fixed.** What its re-checks raise goes to the close
   report; a blocker or failed scenario is raised with the user at close, with evidence.

A finding that returns after its fix is no progress: report it, never fix it again. A
view has 8 iterations in the whole task: 5 for its first check, the rest for re-checks.

## Shared fixes: one batch, in round 1

A view checker edits only its view's `files` — `views.mjs check` guarantees no other
view lists them — never a `sharedUi` file or another file outside them, so two parallel
loops never edit the same file. Every return lists the shared items it kept — file,
differences, pairs — and ends `SHARED FIX NEEDED` once nothing else is left to fix.
Collect them whatever the verdict; in fix round 1, once no view checker runs:

1. **A file the task did not create or change** (not in the changed files) is never
   fixed. It becomes a final-report action: "<component>, not changed in this task,
   differs from the design by …: verify with the team — ticket or design change".
2. **Everything else goes to one `ui-engineer`**, fix-application mode, in one
   delegation: every item, its file, differences and pairs.
3. **Re-check:** each view that reported an item re-checks all its pairs, with its
   iterations left (at least 1); re-check by diff adds the component checks for
   recorded views. Only then does a view open the escalation gate.

At most one shared round per task. Anything still open after it, a new
`SHARED FIX NEEDED` included, goes to the final report. A view left FAIL only by such
items goes to the escalation gate with them named as these actions.

## The design-discrepancy register

At close, show the user together: every summary's out-of-scope findings and the shared
items left unfixed. Ask (AskUserQuestion) which go to the register. Append the accepted
ones from this conversation, never through a subagent, to
`specifications/design-discrepancies.md` at the repository root (missing: create it with
this table's header):

```markdown
| Date | Task | Where (view, pair, element) | Expected vs actual | Status |
| :-- | :-- | :-- | :-- | :-- |
| <YYYY-MM-DD> | <task-id> | <view>, <pair>, <element> | design: <value>; app: <value> | to clarify |
```

Status is `to clarify`, `ticket` or `design change`, as the user says; `to clarify`
when they say nothing. A later task forwards the file's path to every view checker,
which passes it to both judges.
