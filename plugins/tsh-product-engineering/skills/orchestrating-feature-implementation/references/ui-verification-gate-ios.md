# The UI verification gate for a native iOS screen

A native iOS screen has no dev server and no DOM, so it does not go through the web
[end-of-task UI check](./ui-verification-gate.md): no `ui-views.json` entry, no
`ui-view-checker`, no `ui-visual-reviewer`, none of that check's scripts except
`check-report.mjs`. This file is its whole path. The loop runs in the main
conversation, per screen, after the `ui-engineer` report of the task that builds it
and before the final verification phase — code review never starts while an iOS screen
is open.

`ui-engineer` adds a capture test for the screen to the project's UI test target,
`ui-capture-worker` runs it on the iOS Simulator and exports a screenshot and a view
hierarchy per state, and `ui-reviewer` judges them against Figma.

ANY change to rendered UI on a design-backed iOS screen is a gate item, even when the
plan carries no explicit verification task for it. An app counts as native iOS only
when it is none of the kinds [the web check's scope](./ui-verification-gate.md#scope--what-counts-as-a-view-to-check)
names: React Native, Flutter or another cross-platform UI framework, or a web app in an
iOS shell.

## Inputs pinned before the first iteration

- **Xcode**, checked once before the first UI delegation: `xcodebuild -version` and
  `xcrun simctl list devices available`. Neither responds → ask the user; never let
  that blocker surface first inside a subagent.
- **The project or workspace, the scheme and the UI test target**, from the plan's
  Technical Context, confirmed by the user. No UI test target yet → the first iOS UI
  task adds one, and a testable in the shared scheme's Test action when the project
  has one (`implementing-ios` in `tsh-stack-ios` carries how); say so in that
  delegation. A `project.pbxproj` that only Xcode should edit makes this a question
  for the user before the loop.
- **The Simulator device, by UDID**, whose point width matches the Figma frame's
  width (402 points is an iPhone 17 Pro, for example). None matches → ask the user
  for a device of matching width, or a ruling that another width may be judged with
  screen-wide widths compared stretched; record it in the plan and forward a stretch
  ruling verbatim to every reviewer delegation, like any ruling below.
- **Per screen: the capture test class and the state map** — each state the design
  defines, with the Figma node that draws it (the default state's is the item's
  URL). A state with no node of its own is a user question before the loop: record
  the node named, or drop the state from the map and the test. Every `ui-engineer`
  delegation for the screen names the class and states for the test it writes.
- **A Figma design source.** The Claude Design path measures the app's DOM, which a
  native screen does not have. An iOS screen whose plan names only a Claude Design
  board → ask the user for the Figma frame; with none, close it as
  **VERIFICATION NOT RUN (Claude Design board for a native iOS screen)** and tell the
  user it needs checking by hand against the board.
- **A dark-appearance or text-size variant** the design defines is its own item, with
  its own verification root.
- **The verification root**, one per screen (or variant), defined once:
  `specifications/<task-id>/ui-verification/<screen>/`, holding the reusable
  `figma-expected.png` (a state with its own node: `figma-expected-<state>.png`) and
  one `iteration-<N>/` per pass.
- **The design read against the ticket**, before iteration 1: a visible conflict is a
  user question now, in one round with the inputs above, never a FAIL iteration later.

While `ui-engineer` still works, prefetch the Figma references in the background: one
`ui-capture-worker` run with only the state map and the verification root.

State in every `ui-engineer` delegation for an iOS screen that this gate runs after the
task, so it writes the capture test and leaves the comparison to the gate.

## One pass

1. **Capture.** One self-contained `ui-capture-worker` delegation: the project or
   workspace, scheme, UI test target, device UDID, capture test class, state names and
   state map, the verification root and the iteration directory, and a pinned variant.
   It follows `capturing-ui-evidence`'s Simulator capture reference.
2. **Gate on the states.** Every state has an `actual-<state>.png` and a
   `hierarchy-<state>.txt` in `iteration-<N>/`, `device.json` names the pinned device,
   and every state's Figma image is in the verification root. Anything less goes back
   to capture before the reviewer runs. `check-pairs.mjs` and `check-evidence.mjs`
   check web evidence only: never run them here.
3. **Judge.** One fresh `ui-reviewer` delegation: the Figma URL, the project, scheme
   and device in place of the dev server URL, the state map, the screen name, the
   iteration directory, the expected images, the report path
   `<iteration-dir>/numeric-design-review.md` (the only name the write guard accepts),
   `none: standalone pass, every difference is in scope` for the changed files and the
   register, and the decisions and rulings below. No visual judge runs: say so.
4. **Check the report:**
   `node ${CLAUDE_PLUGIN_ROOT}/skills/verifying-ui/scripts/check-report.mjs <iteration-dir>/numeric-design-review.md`.
   Rejected → rerun the reviewer once on the same artifacts, naming the problems; a
   second failure is `VERIFICATION NOT RUN`. Never repair a report yourself. The
   verdict is this report's.

Forward the decisions recorded for the screen and any explicit user ruling as the web
check does ([Forward decisions](./ui-verification-gate.md#launching-the-view-checkers)):
quoted with their source, never invented.

## The loop, per screen — never batch screens

```text
iteration = 0
while iteration < 5:
    iteration += 1
    fix ALL Critical and Major differences from the latest report (skip on the first pass)
    run one pass (above) into iteration-<N>/
    if PASS: screen closed — exit the loop
    if FAIL: continue — do NOT stop, do NOT accept the current state
    if VERIFICATION NOT RUN: resolve the blocker with the user; this consumes
        NO iteration budget — rerun the pass, same iteration count, next directory
after 5 completed FAIL iterations with remaining mismatches: the escalation gate
```

- **One pass at a time on the pinned device.** Two test runs on one Simulator replace
  each other's app and share its appearance and text size.
- **Fixes** go to `ui-engineer` with the complete report and the instruction to fix all
  its Critical and Major differences; then fresh capture, then a fresh reviewer. HIGH
  confidence: fix as reported; MEDIUM: fix the obvious, ask the user about the rest;
  LOW: ask the user before any change.
- **A FAIL with nothing to fix**: a `Clarification Needed` item goes to the user before
  any fix, and the screen stays FAIL until they answer. A FAIL that blames the evidence
  is VERIFICATION NOT RUN: capture again, no iteration consumed.
- **Every pass gets a new `iteration-<N>/`**, one above the highest that exists, also
  after a blocker, a reopened gate or Continue; the directory numbers may outrun the
  iteration count.
- **A capture test that fails or misses a state is a capture blocker**, not an
  iteration: route it to `ui-engineer` with the failing state and the test's failure
  output, to fix whatever stops the state being reached — the test or the screen —
  never by loosening the test's check that the state was reached. Two such rounds on
  one screen without a complete capture → ask the user.
- **Every other blocker** — Xcode or the device missing, the Figma MCP unavailable to a
  delegate, a state with no node — goes to the user, then the pass reruns.
- Never report a screen complete while its latest result is FAIL, and never reuse
  evidence from before a fix. Builds, tests and code review never close a screen.
- A later fix that changes the screen's rendered UI, also in the final phase's fix
  rounds, reopens its gate; `recheck-views.mjs` does not know iOS screens. A reopened
  gate never runs beside `feature-verifier`, which may use the same Simulator.
- Minor differences are reported at close, never sent to a fix round.

After 5 FAIL iterations, open the web check's
[structured escalation gate](./ui-verification-gate.md#the-structured-escalation-gate-after-5-fail-iterations)
for the screen; Continue resumes this loop, here.

## Closing

Every screen ends **PASSED**, user-acknowledged **ESCALATED** or, with only a Claude
Design board, user-acknowledged **VERIFICATION NOT RUN**, marked in the plan and the
todo list. The close report lists each screen with its verdict, iterations, the path of
its last report, its open Minor differences and the deviations the user accepted.
`final-results/` is built from `ui-views.json`, so it holds no iOS screen.
