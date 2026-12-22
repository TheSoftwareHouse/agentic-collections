---
title: UI verification
sidebar_label: UI verification
sidebar_position: 3
description: How implemented UI is judged against its Figma design or Claude Design board — one view checker per view in the final verification phase, fresh Playwright-CLI capture of every comparison pair, two judges in parallel (measurements and images), a verdict of PASS, FAIL or VERIFICATION NOT RUN, a per-view verify-fix loop with an iteration budget, a no-progress exit and an escalation gate, scope and re-check rules, a design-discrepancy register, a final-results folder for the pull request, and the separate path of a native iOS screen.
sources:
  - plugins/tsh-product-engineering/README.md
  - plugins/tsh-product-engineering/skills/reviewing-ui/
  - plugins/tsh-product-engineering/skills/verifying-ui/
  - plugins/tsh-product-engineering/skills/capturing-ui-evidence/
  - plugins/tsh-product-engineering/skills/orchestrating-feature-implementation/references/ui-verification-gate.md
  - plugins/tsh-product-engineering/skills/orchestrating-feature-implementation/references/ui-verification-gate-ios.md
  - plugins/tsh-product-engineering/skills/orchestrating-feature-implementation/references/recheck-and-scope.md
  - plugins/tsh-product-engineering/skills/orchestrating-feature-implementation/scripts/build-final-results.mjs
  - plugins/tsh-product-engineering/skills/orchestrating-feature-implementation/scripts/recheck-views.mjs
  - plugins/tsh-product-engineering/skills/orchestrating-feature-implementation/scripts/guard-readonly.mjs
  - plugins/tsh-product-engineering/skills/creating-implementation-plans/references/design-gaps.md
  - plugins/tsh-product-engineering/agents/ui-capture-worker.md
  - plugins/tsh-product-engineering/agents/ui-reviewer.md
  - plugins/tsh-product-engineering/agents/ui-visual-reviewer.md
  - plugins/tsh-product-engineering/agents/ui-view-checker.md
  - plugins/tsh-product-engineering/agents/ui-engineer.md
  - plugins/tsh-product-engineering/shared/native-ios-screens.md
  - plugins/tsh-product-engineering/hooks/guard-reviewer-write.mjs
sources_hash: "f56d58e0b3f86302543d95ad61cc92132df1c9c657c71a70022de8919160b8b9"
---

# UI verification

**Plugin:** [`tsh-product-engineering`](/docs/plugins/tsh-product-engineering/) · **Start with:** `/tsh-product-engineering:reviewing-ui` for one standalone pass ("does this page match the design?"), or let [feature implementation](./feature-implementation) run it as the final UI check of every design-backed web view, Figma or Claude Design.

UI verification compares the running application against its design, a Figma node or a Claude Design board. The design is the source of truth for every comparison: when in doubt, the design wins. Type checks, builds, unit tests and code review are never UI verification — "it compiles" and "code review passed" never close a view.

A native iOS screen takes a separate path, described under [Native iOS items](#native-ios-items); the rest of this page is about web apps. A React Native, Flutter or Compose Multiplatform screen is outside both: in feature implementation it closes as `VERIFICATION NOT RUN` once the user acknowledges it, even when the project has an `ios/` Xcode project. A Capacitor, Ionic or Cordova app is web UI in an iOS shell and is checked as a web app.

In feature implementation the check happens once per view, in the plan's final verification phase, not after every UI task. Implementation tasks run only a light self-check, and one `ui-view-checker` per view then runs the whole check beside `code-reviewer` and `feature-verifier`.

## At a glance

<!-- PHASE2(visual): the loop is a plain-text block because @docusaurus/theme-mermaid is not installed — the old site drew this flow as a diagram — decide in Phase 2 whether to add the Mermaid theme or a diagram component -->

```text
planning: the plan writes ui-views.json (views, and the comparison pairs the design draws)
implementation: ui-engineer builds each task, light self-check only

final verification phase — one message, at most 4 delegations at once
   code-reviewer │ feature-verifier │ ui-view-checker per view (one loop each, in parallel)
   (feature-verifier is never held back for the view checks)

   ui-view-checker, for one view, iteration N = 1…5
      ui-capture-worker, every pair ─▶ <pair-dir>/iteration-N/  (check-pairs.mjs, check-evidence.mjs)
      ui-reviewer per pair  ∥  ui-visual-reviewer for the view
           ─▶ numeric-design-review.md  ─▶ visual.json
      merge-verdicts.mjs ─▶ verdict.json per pair, <view>.summary.md
         every pair PASS      → recheck-views.mjs record, view closed
         any FAIL, no progress → stop, open differences reported
         any FAIL             → ui-engineer fixes ALL in-scope Critical and Major differences,
                                view's own files only → next iteration
         VERIFICATION NOT RUN → blocker goes back, no iteration used
         after 5 FAIL iterations → escalation question to the user

fix rounds: all findings + SHARED FIX NEEDED → round 1; blockers/majors only → round 2; then report
after a round: recheck-views.mjs diff names the views whose own files changed,
               the pairs of changed shared files, re-checked once per width by one view checker
               + a scoped code-reviewer and a scoped feature-verifier on the fix's files
close: the user picks what goes into specifications/design-discrepancies.md
close: build-final-results.mjs ─▶ final-results/ for the pull request
```

## Who does what

| Part | Runs in | Component |
| :-- | :-- | :-- |
| One verification pass: pin inputs, delegate capture, check artifacts, delegate both judges, merge | Main conversation (standalone), or inside a view checker | [`reviewing-ui`](/docs/plugins/tsh-product-engineering/skills/reviewing-ui) — delegate-only and read-only |
| The final UI check: launch one view checker per view, scope and re-check by diff, the two fix rounds, escalation, the discrepancy register, `final-results/` | Main conversation | The final UI check reference of [`orchestrating-feature-implementation`](/docs/plugins/tsh-product-engineering/skills/orchestrating-feature-implementation) |
| One view's loop: capture, both judges, fix, again, within the iteration budget | Subagent (`sonnet`, no `Write` or `Edit` tool), one per view | [`ui-view-checker`](/docs/plugins/tsh-product-engineering/agents/ui-view-checker), preloading [`reviewing-ui`](/docs/plugins/tsh-product-engineering/skills/reviewing-ui) |
| Capture ACTUAL evidence for every pair of the view; export the Figma reference, or render a Claude Design board | Nested subagent (`haiku`, no `Write` or `Edit` tool) | [`ui-capture-worker`](/docs/plugins/tsh-product-engineering/agents/ui-capture-worker), preloading [`capturing-ui-evidence`](/docs/plugins/tsh-product-engineering/skills/capturing-ui-evidence) |
| Judge ACTUAL against EXPECTED from the measurements | Nested subagent (`sonnet`, writes its own `numeric-design-review.md`) | [`ui-reviewer`](/docs/plugins/tsh-product-engineering/agents/ui-reviewer), preloading [`verifying-ui`](/docs/plugins/tsh-product-engineering/skills/verifying-ui) |
| Judge the two images alone, with a pixel region per difference | Nested subagent (`haiku`, writes its own `visual.json`) | [`ui-visual-reviewer`](/docs/plugins/tsh-product-engineering/agents/ui-visual-reviewer) |
| Fix the reported in-scope Critical and Major differences | Nested subagent (`sonnet`) | [`ui-engineer`](/docs/plugins/tsh-product-engineering/agents/ui-engineer), in fix-application mode |

`verifying-ui` is the numeric judge's standard, not a command: it stays out of the `/` menu, and its description sends "does this page match the design?" to `reviewing-ui`, the pass that applies it. `capturing-ui-evidence` stays out of the `/` menu too; both are contracts the agents preload, which is why both stay model-invocable. When nested agents are unavailable, a view checker answers `NESTING UNAVAILABLE` and the orchestrator runs that view's loop itself through `reviewing-ui`: slower and dearer, never broken.

## Views and pairs

The plan reads the design and writes `specifications/<task-id>/ui-views.json`. A **view** is a screen the plan's UI tasks change. Its **pairs** are the combinations of width, theme, locale and state the design actually draws, one per drawn combination, never the cartesian product. Each view lists the `files` it depends on, and the file also lists `sharedUi` globs (tokens, shared components, global styles) that many views use; a change to one is checked once per viewport width, at one view that uses it, not in every view. A Figma pair's design is a full-width frame drawn at the pair's viewport: the export is checked to be exactly the viewport wide. A Figma link to a single component is not a pair but a gap the plan records, to be resolved with the frame that holds it (standalone, `reviewing-ui` finds that frame or asks for one). A state or width the design does not draw is a design gap answered at planning, never a pair. The plan always sits at `specifications/<task-id>/` at the repository root, because the reviewers' write guard and `guard-readonly.mjs` accept reports nowhere else. A UI task with no design link is built by the regular implementer and is not checked.

## Before the first capture

The orchestrator pins its inputs once, before any UI delegation, and forwards them unchanged:

- **The Playwright CLI, through a preflight.** `playwright-cli` 0.1.26 or newer is required. `preflight-browser.mjs` runs once and prints one line per check: the version, each command the flow uses, a masked secrets-file `fill`, the colour scheme (light after opening in light, and a switch to dark that must read back as dark) and a short recording. When the CLI is missing or too old the user is asked whether to install it now (`npm install -g @playwright/cli@latest`) or wait, and any `FAIL` line reaches the user before an agent starts, never first inside a subagent, which cannot ask.
- **The exact full dev server URL**, confirmed by the user and never inferred from config, running processes or port scans. No delegate may switch it, swap ports or start another server.
- **The design source** for each view, from the plan or the user: the Figma URL or node, or the Claude Design board with the export path, version and screen table row.
- **The design server, for Claude Design views.** The orchestrator starts it once per task with `serve-design.mjs`; it serves the copy planning downloaded, not the app. Nothing checks the live design version during the task; in a clone without the copy it is downloaded then, and a version different from the plan's is reported to the user once, recorded in the plan and forwarded, so EXPECTED re-renders. When the user asks for a refresh and the connector reports the same version, nothing changed and the copy is kept; otherwise the orchestrator stops the server, downloads the new version into a new copy, removes the old one, restarts the server on the new copy, updates the plan and forwards the new board URLs and version.
- **How the app selects a locale**, when it can render more than one.
- **Authentication**, prepared now and not discovered by the first capture: the path of the secrets file, never its content.
- **Design-versus-ticket conflicts** visible from reading the design against the ticket text.

URL, authentication, locale selection and any visible conflict go to the user in one question round. Each pair gets a directory under `specifications/<task-id>/ui-verification/`, resolved by `pair-dirs.mjs`.

## One verification pass

Each pass follows [`reviewing-ui`](/docs/plugins/tsh-product-engineering/skills/reviewing-ui) exactly, and every step is a subagent delegation or a script, never done by hand:

1. **Capture.** One [`ui-capture-worker`](/docs/plugins/tsh-product-engineering/agents/ui-capture-worker) run covers every pair of the view. It ensures each Figma pair's `figma-expected.png` through the Figma MCP before opening the browser, opens one named session for the whole view, and for each pair resizes to the pair's viewport, sets its theme, goes to the pinned URL, reaches the pair's state, stabilises the render, and writes three files into the pair's `iteration-<N>/`: a full-page `actual.png` (its height checked against the page's `scrollHeight`), `a11y-snapshot.yml`, and `computed-styles.json` measuring every container and control under verification. It never judges what it captured.
2. **Gate on the artifacts.** `check-pairs.mjs` checks each pair's two images (PNG, expected width equal to the viewport) and prints the heights as facts, and `check-evidence.mjs` checks each iteration directory, catching an empty inventory, a file that is not a PNG and a stale `diff.json`. Every line must be `OK` before a judge starts.
3. **Judge, twice, in parallel.** [`ui-reviewer`](/docs/plugins/tsh-product-engineering/agents/ui-reviewer) takes EXPECTED only from the Figma MCP and the pair's `figma-expected.png`, and ACTUAL only from this iteration's artifacts. It compares all five categories in one pass — Structure, Layout, Dimensions, Visual, Components — measures dimensions from `computed-styles.json`, and reports every difference with exact expected and actual values. [`ui-visual-reviewer`](/docs/plugins/tsh-product-engineering/agents/ui-visual-reviewer) looks only at the two images of each pair, never at measurements or code, and writes every visible difference with its pixel region in `actual.png` to `visual.json`. It runs on `haiku`. Neither judge sees the other's report, and both are fresh every pass.
4. **Merge.** Each judge writes and checks its own file, `numeric-design-review.md` with `check-report.mjs` and `visual.json` with `check-visual-report.mjs`. A file the merge rejects reruns that judge once, then the pair is `VERIFICATION NOT RUN`. `merge-verdicts.mjs` writes `verdict.json` per pair: a pair passes only when both judges pass, and the view passes only when every pair passes. A summary script writes `<view>.summary.md` with the verdict per pair per iteration, the open in-scope differences and the out-of-scope findings listed apart. Minor differences are listed in their own section, never fail a pair, and are fixed in the orchestrator's first fix round.

A plugin hook, `guard-reviewer-write.mjs`, allows each reviewer's Write only to its own report type: `ui-reviewer` to `iteration-*/numeric-design-review.md`, `ui-visual-reviewer` to `iteration-*/visual.json`, and `code-reviewer` and `feature-verifier` to `reports/*.md` under `specifications/`. Writing through Bash is caught afterwards by `guard-readonly.mjs`, which compares the working tree before and after the read-only delegates.

For a Claude Design board the capture differs on both sides. `render-board.mjs` renders the board once per version into `<board>/expected/` (`expected.png`, `inventory.json`, `a11y-snapshot.yml`, and `version.txt` recording the version it was rendered from; `check-evidence.mjs --version` fails when it is missing or differs). The app is then driven through its real UI to the board's width and state, and `measure-page.mjs` writes `actual.png`, `inventory.json`, `a11y-snapshot.yml` and `diff.json`, the two inventories compared by role and accessible name. The numeric judge reads measured differences, confirms every `diff.json` entry against both screenshots, and judges the whole page, because the diff cannot see an image's pixels, inline SVG icons or text-less painted boxes. The inventory lists text-bearing elements, controls, landmarks and, as `box:<heading or text>` entries, containers that paint a background, border or shadow or lay out children with a gap.

Run standalone, `reviewing-ui` ends here (for a Claude Design board with no plan it first gets the export, from the Claude Design (artifacts) connector or by importing a local folder as a copy under `.claude-design/` that leaves the original untouched, and starts the design server, then stops the server and removes the copy when the pass ends): it relays the verdict per pair, the open differences and the summary path, and never fixes code itself.

### The verdict

| Verdict | Means |
| :-- | :-- |
| **PASS** | Both judges pass, with no in-scope Critical or Major difference open (Minor ones are listed and never block). The numeric judge's evidence proves a match: zero Structure, Layout or Dimension differences beyond 1–2px rendering tolerance, each backed by a measured value or a structural fact from this iteration, and the full-page screenshot compared side by side with the design. The visual judge records no in-scope difference |
| **FAIL** | There is something concrete to fix, or a question for the user. A FAIL with no recommended fix is valid only when `Clarification Needed` holds an item, which the orchestrator raises with the user; otherwise it is treated as `VERIFICATION NOT RUN` |
| **VERIFICATION NOT RUN** | The evidence cannot be trusted or is missing, or either judge's file is rejected — a blocker, not a verdict. It consumes no iteration |

There are no other verdicts and no invented waivers. A difference is excluded only by an explicit user ruling forwarded to the judges, or by a recorded decision whose source is `user` or `register` that covers behaviour or a state the design does not draw, cited verbatim; the visual judge records it as out-of-scope with the ruling quoted, so it shows in the summary. A `recommendation` never excludes a difference, and a decision never overrides what the design draws. Content or data differences that may vary by environment keep the view FAIL under `Clarification Needed` until the user says whether they should match the design.

## The per-view loop

Inside feature implementation each view's loop is run by its own view checker, so views are never batched into one review. The loop runs for up to five iterations, and a view has eight in the whole task before the escalation gate; the summary's `Iterations judged` line counts them:

- **FAIL** → the view checker delegates one fix to [`ui-engineer`](/docs/plugins/tsh-product-engineering/agents/ui-engineer) in fix-application mode, with the view's complete open in-scope Critical and Major differences from both judges and the instruction to fix **all** of them, in the view's own files only (Minor and out-of-scope ones stay unless listed). Then fresh capture and fresh judges; the fix is never assumed to have worked. The confidence decides how far the fix goes: HIGH — fix exactly as reported; MEDIUM — fix the obvious, ask about the unclear; LOW — ask the user before any change. A view checker cannot ask the user, so it returns such items to the orchestrator as a blocker.
- **VERIFICATION NOT RUN** → blockers that need no person (a judge file the merge rejects, an incomplete capture) get one rerun inside the loop; everything else, such as a login the secrets file cannot pass, a design that does not render or a failed preflight, goes back to the orchestrator and the user at once, and capture reruns with the same pinned URL. A blocker pass still gets its own `iteration-<N>/` directory, so directory numbers may run ahead of the iteration count.
- **PASS** → the view is closed, and the view checker records the hashes of the files the view depends on.

A view checker runs at most two nested agents at once, the two judges, and the orchestrator at most four delegations. Views run in parallel as separate loops.

The named browser session and its login survive the loop. Sessions are machine-wide, so the capture worker names it `<worktree>-<view>`, starting with the working tree's folder name, and parallel worktrees never share a browser; a Claude Design board render uses `<worktree>-<view>-<board>-exp`. Every iteration delegates a fresh capture worker with the same recipe and fresh judges, never a resumed agent: a resumed nested agent reports to the orchestrator instead of its view checker, and the loop stalls. Fresh judges also keep an earlier verdict out of the next pass.

### Scope: what the task built

A difference counts only in an element whose source the task created or changed: every plan task's `**Files:**` plus the diff against the branch's starting commit and any untracked files, forwarded by the orchestrator through the view checker to both judges. A difference elsewhere is `out-of-scope`: never blocking, never fixed, and listed for the close. A difference the design-discrepancy register already holds is reported as "known, see register", never again as new. A pair fails only on an in-scope Critical or Major difference.

### Shared files and fixes after the check

A view checker edits only its own view's files and never a `sharedUi` file, so two parallel loops never edit the same file. When a fix needs a file outside them, it keeps it for its return, loops on the rest, and when nothing else is left returns `SHARED FIX NEEDED` with each file, the differences and the pairs. The orchestrator collects every one and, once no view checker runs, applies them in one batch: a file the task did not change is never fixed and becomes an action in the final report; everything else goes to one `ui-engineer` in one delegation, after which each view that reported an item re-checks all its pairs, with at least one iteration, before any escalation. There is at most one shared round per task; anything still open after it goes to the final report.

A passed view stays passed: it is checked again only when a file in its own `files` changed since it passed. After each fix round (at most two per task: round 1 takes every finding, round 2 only the blockers, majors and failed scenarios round 1's re-checks raise) or a changed "Decisions taken without you" entry, `recheck-views.mjs diff` names those views, from git's hashes of the files each view depends on, and the changed shared or unlisted UI files as components, each with the pairs to check once per viewport width. In one message the orchestrator launches one view checker per view to check (never two on one view), a scoped `code-reviewer` for the fix's files, and a scoped `feature-verifier` that runs only the scenarios exercising those files. A re-check gets the view's remaining iterations, at most three (at least one for a view that reported a shared item). A view checker for a shared component is an ordinary re-check, limited to the given pairs (`check-pairs.mjs --pairs`), judged in full in the view's own pair folders; when every pair of a component passes, every recorded view that uses the file is recorded as passed. Uncommitted work counts, and there is never a second full pass. A view the user accepted without a pass stays as accepted.

### The no-progress exit

Every loop has a hard stop beyond its budget. When an iteration leaves as many in-scope Critical and Major differences open as the previous one, the pair is marked `NO PROGRESS`, and the view checker returns FAIL with the open differences without further fixes. The comparison is limited to the current run, from the run's first iteration.

### The escalation gate

After five FAIL iterations, the orchestrator presents the view, the Figma URL or Claude Design board, the remaining mismatches, what each iteration tried and the suspected root cause, and asks the user to choose:

1. **Continue** — with an additional iteration count the user picks.
2. **Stop and accept as `ESCALATED`** — the user explicitly acknowledges the remaining gaps.
3. **Custom instruction** — the user redirects the approach.

The decision is recorded in the plan's Changelog. `ESCALATED` is narrow: unresolved auth, ambiguous or intentional design intent, or a capability limit after exhausted iterations. Missing capture, fixed-but-not-reverified and code-only review are never valid escalations.

### Closing

Every view ends PASSED, ESCALATED or, for a screen no check can capture, `VERIFICATION NOT RUN`, individually. The orchestrator then closes the task with `cleanup-task.mjs`, one script that removes the saved sign-ins and `ui-engineer`'s self-check screenshots. A Claude Design task also has the orchestrator, which started the design server, stop it before deleting the copy, which also deletes `.claude-design/` once no other copy is left; the rendered `expected/` evidence stays in `specifications/`. A fix round after the close signs in and downloads again. The UI result is reported apart from code review: views, verdicts, iterations, design gaps and how they were handled, and deviations from the design with the user's decisions. For every shared component the task changed, the report lists each view it appears in, the views checked automatically, and asks for the rest to be covered in manual tests and human review.

### The design-discrepancy register

At close the orchestrator shows the user every out-of-scope finding and every shared item left unfixed, and asks which to record. The accepted ones are appended, from the main conversation, to `specifications/design-discrepancies.md` at the repository root, one row each with date, task, view, pair and element, expected versus actual, and a status (`to clarify`, `ticket` or `design change`). A later task forwards the file to every view checker and both judges.

## `final-results/` for the pull request

`build-final-results.mjs` builds `specifications/<task-id>/final-results/` from each pair's last iteration, which must have passed: the design image, the implementation image and the two rendered side by side, the demo video that `feature-verifier` recorded (`demo.mp4`, AV1, which some players cannot decode), and one `summary.md`, with the "Decisions taken without you" text when there is any. The folder is kept out of git; the developer pastes `summary.md` into the pull request and attaches the images and video by hand. Each view the user accepted without a pass, and each screen no check can capture, is named in `--include-unresolved <view-id>[,<view-id>…]`: its pairs go in with their last verdict under "Unresolved pairs", marked "no images" when nothing was captured. Any other pair that did not pass, or has no verdict, stops the build before it writes anything, and `final-results/` is reported as not built, with that list. A missing video does not stop it: `summary.md` says the demo video was not recorded.

## Native iOS items

A native iOS screen has no dev server and no DOM, so it goes through none of the view checkers, the visual judge or the pair scripts above. Its loop runs in the main conversation, per screen, right after the task that builds it and before the final verification phase: [`ui-engineer`](/docs/plugins/tsh-product-engineering/agents/ui-engineer) adds a capture test for the screen, [`ui-capture-worker`](/docs/plugins/tsh-product-engineering/agents/ui-capture-worker) runs it on the iOS Simulator, and [`ui-reviewer`](/docs/plugins/tsh-product-engineering/agents/ui-reviewer) judges the result against Figma, up to five iterations, then the same escalation question. One pass runs at a time on the pinned device. Critical and Major differences fail a screen; Minor ones are listed. A later fix that changes the screen reopens its gate, and `final-results/` holds no iOS screen.

It pins these inputs in place of the preflight, the dev server URL and the locale:

- **Xcode**, checked once before the first UI delegation with `xcodebuild -version` and `xcrun simctl list devices available`. When neither responds, the user is asked; the blocker never surfaces first inside a subagent.
- **The project or workspace, the scheme and the UI test target**, from the plan's Technical Context, confirmed by the user. When there is no UI test target yet, the first iOS UI task adds one, and a testable in the shared scheme's Test action when the project has one; a `project.pbxproj` that only Xcode should edit makes that a question for the user before the loop.
- **The Simulator device, by UDID**, whose point width matches the Figma frame's width (402 points is an iPhone 17 Pro, for example). When none matches, the user picks a device of matching width or rules that a stretch-width comparison is acceptable; the answer goes into the plan, and a stretch ruling is forwarded verbatim to every reviewer delegation.
- **Per item, the capture test class and the state map**: each state the design defines, with the Figma node that draws it, the default state's node being the item's URL. A state with no node of its own is a question for the user before the loop: the node they name is recorded, or the state is dropped from the map and the capture test. The capture and reviewer delegations carry the map, and every `ui-engineer` delegation for the item names the class and the states, so the engineer writes or extends the capture test and leaves the comparison to the gate.
- **A Figma design source.** A Claude Design board is measured against the app's DOM, which a native screen does not have. When the plan names only a board, the user is asked for the Figma frame; without one, the item closes as `VERIFICATION NOT RUN` and its screens are checked by hand against the board.
- **A dark-appearance or text-size variant** the design defines is its own item, with its own directory.

The capture test reaches each state through launch arguments, a deep link or a debug route, waits for an element that identifies the state, and attaches a screenshot named `<state>` and the view hierarchy as `<state>-hierarchy`. `ui-capture-worker` starts the pinned device with `xcrun simctl bootstatus <udid> -b`, because `xcodebuild test` can fail on a Simulator that is not running, then runs it with `xcodebuild test` under a long Bash timeout or in the background, exports the attachments with `xcresulttool`, names them with the skill's script and writes `actual-<state>.png`, `hierarchy-<state>.txt` and `device.json` into the iteration directory. It never writes or edits the test. A capture test that fails or misses a state is a capture blocker, not an iteration: it goes back to `ui-engineer` with the failing state, to fix whatever stops the state being reached — the test or the screen — never by loosening the test's check that the state was reached. After two such rounds on one item the user is asked. The main conversation gates on the states: every state the design defines needs both files and `device.json` must name the pinned device before the reviewer runs.

`ui-reviewer` judges the item by the native iOS evidence reference of `verifying-ui`. Frames in points from the hierarchy stand in for `computed-styles.json`, and the hierarchy for `a11y-snapshot.yml`; Figma frames and hierarchy frames are compared directly in points, with a PASS tolerance of 2 points. The hierarchy has no fonts or colours, so colours and typography are judged from the screenshot, with confidence capped at MEDIUM. A device whose point width differs from the Figma frame's, without a user ruling that allows a stretch-width comparison, or a keyboard on a screenshot the design does not show, is `VERIFICATION NOT RUN`. The reviewer writes its report to `numeric-design-review.md` in the iteration directory, checked with `check-report.mjs`. A question it lists under `Clarification Needed` goes to the user before any fix.

## Logins

Capture never bypasses, fakes or injects authentication state. It reuses what the project already has, in this order: a documented auth recipe, an existing E2E auth setup (`global.setup`, storage state, an auth fixture), existing `.env` variables that plainly match the login form, a seeded development account. Only when none exists does it derive `TSH_UI_LOGIN_*` variable names from the live form; the user adds them to the repository-root `.env` and capture reruns. The browser session opens with the secrets file in its environment through `open-session.mjs`, which refuses a file that git tracks, and each form field is filled by the variable's name, so no credential value is typed, read back or printed. The sign-in state is saved to `/tmp/<worktree>-<task-id>-auth/<view>.json`, one folder per task, so a later task never loads another task's login; the orchestrator deletes the folder when the task closes. The first `state-load` of a file that does not exist yet fails with `ENOENT`, the one expected failure, and the worker signs in. No agent prints the sign-in request's body (`request`, `request-body` or `response-body`), which would show the password. A second call confirms the login took without returning any field value: by the page's origin and path when the sign-in form has its own path, or by the password field being gone when the form renders at the page's own URL. Credentials never go through the chat, and a gate that looks trivially bypassable is reported as a potential security vulnerability.

## Where people decide

| Point | What the user decides |
| :-- | :-- |
| Pinned inputs | Confirms the dev server URL, the secrets file, how the app selects a locale, and any design-versus-ticket conflict — in one question round; on a native iOS app, the project, scheme, UI test target and Simulator device |
| Missing or old Playwright CLI | Install it now, or wait while they install it |
| Blockers | Resolves each `VERIFICATION NOT RUN` blocker — saving `.env` values, enabling the Figma MCP, supplying a local folder with a Claude Design export, supplying a missing URL |
| Clarification Needed | Whether environment-dependent content should match the design |
| MEDIUM or LOW confidence | Which unclear differences to fix |
| Escalation | Continue, accept as ESCALATED, or redirect |
| Close | Which out-of-scope differences and unfixed shared items go into the design-discrepancy register |

## What it leaves behind

```text
specifications/<task-id>/                     (specifications/<page-slug>/… without a task id)
  ui-views.json               the views and their comparison pairs, written at planning
  reports/                    the full reports of code-reviewer and feature-verifier
  ui-verification/
    <view>.summary.md         verdict per pair per iteration, open and out-of-scope differences
    <view>-<pair-id>/         Figma pair
      figma-expected.png      exported once per pair
      iteration-<N>/          actual.png, computed-styles.json, a11y-snapshot.yml,
                              numeric-design-review.md, visual.json, verdict.json
    <board>/  (<board>-dark/) Claude Design pair
      expected/               expected.png, inventory.json, a11y-snapshot.yml, version.txt
      iteration-<N>/          actual.png, inventory.json, a11y-snapshot.yml, diff.json,
                              numeric-design-review.md, visual.json, verdict.json
    <label>/                  another locale or text direction, judged as its own item
  final-results/              images per pair, demo.mp4, summary.md — for the pull request
```

A native iOS screen has its own root, `ui-verification/<screen>/`: `figma-expected.png` plus `figma-expected-<state>.png` for each state with its own node, and per iteration `actual-<state>.png` and `hierarchy-<state>.txt` for every state, `device.json` and `numeric-design-review.md`. A dark-appearance or text-size variant gets a root of its own.

## What it needs

- **`tsh-core`**, for the Figma MCP server it bundles — run `/mcp` once to sign in. Until then the numeric judge reports `VERIFICATION NOT RUN`. Capture itself needs no design reference. See [Figma](/docs/integrations/figma).
- **The Playwright CLI** 0.1.26 or newer on the machine: `npm install -g @playwright/cli@latest`, or a project-local install reached through `npx playwright cli`. See [Playwright CLI](/docs/integrations/playwright-cli).
- **The app already running**, and the exact dev server URL.
- **For a native iOS app**, instead of the Playwright CLI and a dev server: a Mac with Xcode, a scheme whose Test action includes the UI test target (the first iOS task adds it) and a Simulator device whose width matches the Figma frame.
