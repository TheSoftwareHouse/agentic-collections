# The end-of-task UI check

Every view of a design-backed UI task — Figma or Claude Design, each on the source its
task names in the plan — is checked once, in the plan's final verification phase, by
its own `ui-view-checker`, in parallel with `code-reviewer` and `feature-verifier`.
Tasks run no capture-and-review loop: `ui-engineer` runs only its light self-check.
`<task-dir>` is always `specifications/<task-id>/` at the repository root, holding the
plan's `ui-views.json`; `<ui-verification>` is `<task-dir>/ui-verification/`.

## Scope — what counts as a view to check

ANY change to rendered UI on a design-backed screen — layout, spacing, sizing,
width/height caps, flex/grid, alignment, typography, colors, or component structure —
is checked, even when the plan carries no explicit verification task for it. Never
reclassify a visual or layout change as a "narrow code fix" to skip the check. A
design-backed UI task without a Figma reference or a Claude Design board: stop and get
it from the user, then record it in the plan — never skip verification and never guess
the design. A task the plan records as "no design" went to `software-engineer` and is
not checked; neither is a frontend change that does not change rendered UI.

The views and their comparison pairs (viewport × theme × locale × state, only what the
design draws) come from `<task-dir>/ui-views.json`, written and validated at planning.
A view missing from it is a plan gap: stop and update the plan.

**A React Native screen is outside this check** — a screen of an app whose
`package.json` depends on `react-native`, Expo included, even when it also builds for
the web: it renders on a device, and a web build of it is not what ships. Delegate the
task to `ui-engineer` as usual — it still reads the design first — then close the view
as **VERIFICATION NOT RUN (React Native screen)**: tell the user which screens and
states need checking on an iOS simulator and an Android emulator, and continue only
once they acknowledge it. Never run the browser capture against it.

## Inputs pinned before the first UI delegation

`SKILL.md` step 4 pins them; every view checker gets them unchanged and forwards them
to its capture worker and judges: the dev server URL, the secrets file path (or
"none"), the `preflight-browser.mjs` result, the task id.

- **The preflight, once:**
  `node ${CLAUDE_PLUGIN_ROOT}/skills/capturing-ui-evidence/scripts/preflight-browser.mjs`
  prints one line per check (CLI version, each command the flow uses, a masked
  secrets-file `fill`, colour scheme, a short recording). CLI missing or too old: ask
  the user (AskUserQuestion) whether to install it now (`npm install -g
  @playwright/cli@latest`) or wait while they do. Any `FAIL` line reaches the user
  before the first delegation — never first inside a subagent, which cannot ask.
- **The exact full dev server URL**, confirmed by the user once. Never inferred from
  config, running processes, or port scans; no delegate may switch it, swap ports, or
  start another server.
- **Authentication, prepared before the first capture, not discovered by it.** When a
  pair has `signIn`, check repo-root `.env` for `TSH_UI_LOGIN_*` variables, or ask the
  user for them in the same question round as the URL. Forward the file's path, never
  its content: sessions open through `open-session.mjs`, which refuses a file git
  tracks, and an agent fills a variable's name, never its value.
- **The design source** for each view, from the plan (or the user when missing): the
  Figma URL per pair, or the Claude Design board with the export path and version from
  the plan's Design Reference block — the copy planning downloaded, no live version
  checks. In a clone without it, download it as
  [design gaps](../../creating-implementation-plans/references/design-gaps.md#6-reading-the-design)
  says. A connector version other than the plan's: tell the user once, record the new
  version and copy path in the plan, forward that version — `check-evidence --version`
  and `expected/version.txt` then force fresh renders.
- **The design server, for Claude Design views only.** This conversation starts it
  once per task, before the final phase — it serves the export, not the app, so no
  delegate starts a server: run in the background
  `node ${CLAUDE_PLUGIN_ROOT}/skills/capturing-ui-evidence/scripts/serve-design.mjs <export-dir>`
  and forward the URL its first output line prints, with the export version.
- **A refresh the user asks for**: the same connector version means nothing changed —
  keep the copy. Otherwise stop the server, download the new version into a new
  `<slug>@<new-version>` copy (design gaps §6), `design-copy.mjs remove` the old one,
  restart the server, update the plan, forward the new URL and version.
- **How to select a locale**, when the app renders a view in more than one: each pair
  names its locale; ask once how the app selects it (URL parameter, language switch, or
  a storage value the app itself sets) and forward that.
- **One question round, not four.** URL, auth, locale selection and any visible
  design-vs-ticket conflict go to the user together (AskUserQuestion takes four).
- **Read the design against the ticket before the final phase.** A visible conflict (a
  fixed-width card vs "full width") is a user question NOW, not a FAIL iteration later:
  one control styled unlike its siblings, a dimension the ticket's words contradict.

## Launching the view checkers

`SKILL.md` step 7 launches them with `code-reviewer` and `feature-verifier`, after
`guard-readonly.mjs snapshot`. Each `ui-view-checker` gets: the task dir, its view id,
its full report's path (`<ui-verification>/<view>.summary.md`, which its scripts write),
the `ui-views.json` path, the pinned inputs — a Claude Design view also the design
server URL, the export path (`.claude-design/<slug>@<version>/`), its version and the
Claude Design link — the locale selection, the iterations left (5 at first, 8 per view in the task), the run's
first iteration number (one above the highest `iteration-<N>/` in the view's pair
directories, or 1), the pairs to check on a re-check, the task scope (plan path, the view's task IDs and what each changes), the task's changed files
and the `specifications/design-discrepancies.md` path when it exists — both for the
judges' [in-scope call](./recheck-and-scope.md) — and the forwarded decisions. It writes nothing itself:
its capture worker, judges and scripts write the files. It returns at most ~20 lines.

- **Concurrency.** At most 4 delegations from this conversation at once — code
  reviewer, verifier and two view checkers; further views start as slots free. A view
  checker runs at most 2 nested agents at once (the two judges).
- **Data isolation.** The view checkers and `feature-verifier` share the app's data.
  The verification document tags `[MUTATES: <view-id>, …]` on scenarios that change
  data those views show; its Environment section records the planner's answer. No
  `[MUTATES]` tag, or a second test account: all three parts start in one message; with
  that account, the verifier signs in with its variables for the `[MUTATES]` scenarios,
  and the UI check keeps the default account.
  Tags and no second account (also when nothing is recorded): `feature-verifier` starts
  once the view checkers of every view a `[MUTATES]` scenario names have returned; tell
  the user this is a longer wait than a second account. Nothing else delays the
  verifier — never "until the code settles". A later re-check of such a view sees the
  verifier's data: a pair whose state no longer matches is a blocker, never a FAIL.
- **Forward decisions to every view checker**, for its judges and fixes: the decisions
  recorded for the view (the plan's Design Reference block, the UI decision register),
  quoted with their source, and any explicit user ruling made earlier (a
  design-vs-ticket conflict, intentional data differences), verbatim. A judge may
  exclude a difference only by an explicit user ruling forwarded in the delegation, or
  by a recorded decision whose source is `user` or `register` that covers behaviour or
  a state the design does not draw, cited verbatim; the visual judge records it as
  out-of-scope with the ruling quoted, so it shows in `summary.md`. A `recommendation`
  never excludes a difference, and a decision never overrides what the design draws.
  No judge invents waivers, and neither does this orchestrator.
- **The read-only check.** When every delegate has returned, run
  `node ${CLAUDE_PLUGIN_ROOT}/skills/orchestrating-feature-implementation/scripts/guard-readonly.mjs check <task-dir>`.
  A listed file matching a view's `files` is a view checker's fix: it goes to the
  scoped review (re-check by diff). Any other listed file was changed by a delegate
  that must only read: name it to the user and ask — never revert it yourself.

## What a view checker returns

| Verdict | What this conversation does |
| :-- | :-- |
| PASS | Mark the view PASSED, with its iterations, in the plan and todo; the checker has run `recheck-views.mjs record`. |
| FAIL, budget spent or no progress | The escalation gate for that view. A `Clarification Needed` item goes to the user first. |
| VERIFICATION NOT RUN | Resolve the blocker with the user (Blockers), then relaunch with the iterations left (budget minus `used`). |
| SHARED FIX NEEDED | Its kept items need files outside the view's own: the [one shared round](./recheck-and-scope.md#shared-fixes-one-batch-in-round-1). Every return's kept shared items are collected for it, whatever the verdict. |
| NESTING UNAVAILABLE | Run this view's loop here (the fallback). Every view checker would answer the same: run the remaining views' loops here too. |

A relaunched view checker continues the view's iteration numbering. Its iterations are
as [re-check by diff](./recheck-and-scope.md#re-check-by-diff-after-each-fix-round) sets
them; Continue at the escalation gate, from the user's count.

## The loop, per view — never batch views

The view checker runs this loop through nested subagents; on the fallback path this
conversation runs it with the same delegations. Stages of different views may overlap,
but every verdict is issued per view, on its own artifacts, by fresh judges — never two
views in one judgment or one report.

```text
iteration = 0
while iteration < 5:                      # or the iterations left it was given
    iteration += 1
    fix ALL in-scope Critical and Major differences of the last iteration (skip on the first pass)
    one pass exactly as reviewing-ui defines:
        ui-capture-worker, pairs to check → <pair-dir>/iteration-<N>/
        check-pairs.mjs on the view
        ui-reviewer per pair ∥ ui-visual-reviewer for the view → numeric-design-review.md, visual.json
        merge-verdicts.mjs per pair       → verdict.json; --summary --since <run's first N>
    every checked pair PASS: recheck-views.mjs record — view closed
    any FAIL and a pair marked NO PROGRESS in --summary's progress section (open
        in-scope Critical+Major count not lower than before): stop — FAIL, no further fix
    any other FAIL: continue — do NOT stop, do NOT accept the current state
    any VERIFICATION NOT RUN: resolve the blocker with the user; NO iteration
        consumed — rerun the pass, same iteration count
after 5 completed FAIL iterations, or no progress: the structured escalation gate below
```

`<pair-dir>` follows `capturing-ui-evidence/scripts/pair-dirs.mjs`: Claude Design
`<ui-verification>/<board>/` (dark: `<board>-dark/`), Figma
`<ui-verification>/<view>-<pair-id>/`. Each pass follows
[`reviewing-ui`](../../reviewing-ui/SKILL.md) exactly, through subagents only.

**The fallback path (`NESTING UNAVAILABLE`)** is slower and dearer, never broken: this
conversation runs the loop through `reviewing-ui`, delegates fixes to `ui-engineer`
(fix-application mode, the view's own files only), and when every pair's last
iteration passes runs
`node ${CLAUDE_PLUGIN_ROOT}/skills/orchestrating-feature-implementation/scripts/recheck-views.mjs record <task-dir> <view>`
itself. Its delegations count toward the limit of 4.

Two rules for later iterations:

- **The sign-in survives the loop.** The capture worker closes its session
  `<worktree>-<view>` at the end of every run, after `state-save` to
  `/tmp/<worktree>-<task-id>-auth/<view>.json`; the next run loads that state.
- **Fresh agents, never resumed.** Every capture, judge and fix is a new delegation: a
  resumed agent runs in the background and, nested, never reports back to its checker.
  Fresh judges also keep an earlier verdict out of the next pass.

Hard rules:

- **The judges write their own reports** — `numeric-design-review.md` checked by `check-report.mjs`,
  `visual.json` by `check-visual-report.mjs`; nobody copies a returned report into a
  file. You may add a clearly marked `> **Orchestrator note.**` block above a
  `numeric-design-review.md` — never edited into its body.
- **Reject a report that breaks the contract.** `merge-verdicts.mjs` counts a missing
  or invalid report as VERIFICATION NOT RUN for that judge and records why. Rerun that
  judge once on the same artifacts with a stricter handoff naming the problems; a
  second failure stays VERIFICATION NOT RUN. Never paraphrase a report into shape.
- **A FAIL with nothing to fix is not a FAIL.** A numeric FAIL with no recommended fix
  is valid only when `Clarification Needed` holds an item, raised with the user; the
  view stays FAIL until they answer. A FAIL that recommends no code change, or blames
  the evidence, is VERIFICATION NOT RUN: no iteration consumed, re-capture next.
- A single FAIL is never terminal and never "good enough"; only the budget and the
  summary's `NO PROGRESS` mark end a loop. Never report a view complete while its latest
  result is FAIL. Minor differences never make a FAIL.
- Every iteration regenerates fresh ACTUAL artifacts; the expected image is refreshed
  only if the Figma node (the board's version) changed. Never reuse pre-fix evidence.
- Type checks, builds, tests, and code review are NOT UI verification; "it compiles"
  and "code review passed" never close a view.

## Routing fixes

On FAIL, the fix goes to `ui-engineer` in fix-application mode with the view's
**complete** open in-scope Critical and Major differences from both judges and the
instruction to fix **ALL** of them, in the view's own files only; then fresh capture,
fresh judges. Minor ones go to fix round 1. Confidence:
**HIGH** — fix as reported; **MEDIUM** — fix the obvious, ask the user about the rest;
**LOW** — ask the user before any change; a view checker returns such flagged items to
you as a blocker for the user. Judges that keep returning LOW confidence or tool
errors: ask the user whether they can verify manually, record it in the plan's
Changelog, and continue or escalate.

## Shared files and re-checks

A view checker never edits a file outside its view's `files` (tokens, shared
components, global styles): it keeps those items and returns them. Shared items run in one
batch in fix round 1, at most two fix rounds per task; after each round, `recheck-views.mjs diff` decides
what runs again — a passed view only when its own files changed, a shared file once per
width as a component check. Read [`recheck-and-scope.md`](./recheck-and-scope.md).

## Blockers (`VERIFICATION NOT RUN`)

A pre-verification blocker — missing or wrong URL, auth redirect, unreachable page,
wrong page state, incomplete artifacts, a pair failing `check-pairs.mjs`, Figma MCP
unavailable to a delegate — never counts as an iteration and never enters the
escalation gate. Resolve it with the user, rerun with the same pinned URL, re-verify:

- **Auth redirect**: relay the capture worker's derived `TSH_UI_LOGIN_*` variable
  names using its exact `.env` message pattern; after the user confirms saving `.env`,
  rerun capture so the session opens with the file again. Never bypass the check;
  relay any "gate looks trivially bypassable" warning as a potential vulnerability.
- **Claude Design blocker** — the connector is unavailable, or a board does not render
  (empty inventory from the EXPECTED render): ask the user for a local export folder,
  import it with
  `node ${CLAUDE_PLUGIN_ROOT}/skills/capturing-ui-evidence/scripts/design-copy.mjs import <src-dir> .claude-design/<slug>@<version> --slug <slug> --version <version>`
  and point the plan's export path at the copy, never at the user's folder. None
  exists: VERIFICATION NOT RUN, the blocker goes to the user — never a guessed design.
- **Figma-side blocker**: ask the user to enable the Figma MCP or provide an exported
  reference image only after a delegate itself reported the Figma side blocked —
  never from this conversation's own tool access.
- A view becomes ESCALATED from a blocker only when the user explicitly acknowledges
  it as unresolved. **A React Native screen** is the one blocker with no rerun.
- **Every iteration directory ends with a verdict.** A capture round superseded before
  any judge saw it gets its `verdict.json` from `merge-verdicts.mjs <iteration-dir>`
  (missing reports → VERIFICATION NOT RUN) — never a hand-written `numeric-design-review.md`.
- **Directory numbers may outrun the iteration count.** A blocker pass gets its own
  `iteration-<N>/`; the budget counts only judged passes. Say so when they diverge.

## The structured escalation gate (after 5 FAIL iterations)

Pause and present a structured summary per view: view id, Figma URLs or Claude Design
boards, remaining differences, what each iteration attempted (`<view>.summary.md`),
suspected root cause. Then ask the user (AskUserQuestion) with exactly these options:

1. **Continue** — with an explicit additional iteration count chosen by the user.
2. **Stop and accept as `ESCALATED`** — the user explicitly acknowledges the gaps.
3. **Custom instruction** — the user redirects the approach.

Record the decision and outcome in the plan's Changelog; Continue relaunches the view
checker with the user's count as its iterations left, and an exhausted extra budget runs
the same gate again. `ESCALATED` is narrow: a genuine, user-acknowledged blocker —
unresolved auth, ambiguous or intentional design intent, or a capability limit after
exhausted iterations. Missing capture, fixed-but-not-reverified, and code-only review
are incomplete verifications, never valid escalations.

## `final-results/` and closing

Every view ends **PASSED**, explicitly **ESCALATED**, or **VERIFICATION NOT RUN (React
Native screen)**, individually, marked in the plan and todo. The UI result is reported apart from code review: views, verdicts,
iterations, design gaps and how they were handled, deviations with the user's decisions,
the in-scope Minor differences still open after fix round 1, each changed shared
component's places and the actions for unfixed shared items. Then the user picks what
goes to the [design-discrepancy register](./recheck-and-scope.md#the-design-discrepancy-register).

At close, write any "Decisions taken without you" entries to
`<task-dir>/reports/decisions.md` and, when the plan has `ui-views.json`, run
`node ${CLAUDE_PLUGIN_ROOT}/skills/orchestrating-feature-implementation/scripts/build-final-results.mjs <task-dir> --decisions <task-dir>/reports/decisions.md`
(no `--decisions` without entries). From each pair's last iteration, which must be
PASS, it copies both images and renders them side by side, takes the verifier's
`final-results/demo.mp4` (AV1; none: `summary.md` says "Demo video: not recorded"), writes
`final-results/summary.md` and excludes the folder from git; the developer pastes
`summary.md` into the pull request and attaches images and video by hand. Name each ESCALATED or
React Native view in `--include-unresolved <view-id>[,<view-id>…]`: its pairs go in with their last
verdict under "Unresolved pairs" ("no images" when nothing was captured). Any other unpassed pair
stops the build before it writes anything: report `final-results/` as not built, with its list.

When the task closes — every view settled, fix rounds and the user's answers to
"Decisions taken without you" included — this conversation runs `node ${CLAUDE_PLUGIN_ROOT}/skills/capturing-ui-evidence/scripts/cleanup-task.mjs <task-dir>`
(the saved sign-ins and any self-check screenshots), stops the design server it started and
deletes the copy: `node ${CLAUDE_PLUGIN_ROOT}/skills/capturing-ui-evidence/scripts/design-copy.mjs remove <export-dir>`
(also `.claude-design/` when no other copy is left). A user's local folder is never
touched; the `expected/` renders stay in `specifications/`. A fix round after that
signs in and downloads again, as a clone without the copy does.
