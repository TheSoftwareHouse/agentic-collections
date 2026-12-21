# The UI verification gate

The per-item verify-fix loop that closes every design-backed UI task — Figma or Claude
Design, each item on the source its task names in the plan. It runs in the
main conversation after the implementer's report and before the final verification
phase — code review never starts while a UI item is open.

`<capture-scripts>` and `<verify-scripts>` below are the `capturing-ui-evidence` and
`verifying-ui` script folders, with the full paths `SKILL.md` step 7 gives.

## Scope — what counts as a UI verification item

UI-verification involvement is broad: ANY change to rendered UI on a design-backed
screen — layout, spacing, sizing, width/height caps, flex/grid, alignment,
typography, colors, or component structure — is a UI verification item, even when the
plan carries no explicit verification task for it. Never reclassify a visual or
layout change as a "narrow code fix" to skip the gate. A design-backed UI task without a
Figma reference or a Claude Design board: stop and get it from the user, then record
it in the plan — never skip verification and never guess the design. A task the plan
records as "no design" (the user said none exists) is not a gate item: it went to
`software-engineer`, and a frontend change that does not change rendered UI never
enters the gate.

The gate covers web apps and native iOS apps. A native iOS screen has no dev server
and no DOM, so its capture runs on the iOS Simulator instead of a browser:
`ui-engineer` adds a capture test for the screen to the project's UI test target,
`ui-capture-worker` runs it and exports a screenshot and a view hierarchy per state,
and `ui-reviewer` judges them against Figma — only Figma: a native iOS screen whose
design is only a Claude Design board closes as VERIFICATION NOT RUN, as
[Native iOS items](#native-ios-items) says. The loop, the budget, the escalation
gate and every rule below apply unchanged; where a rule names the browser, the URL or
the web artifacts, the iOS counterpart is the one in
[Native iOS items](#native-ios-items).

**A React Native or Flutter screen is outside this gate** — a screen of an app whose
`package.json` depends on `react-native`, Expo included, or a Flutter app with its
`pubspec.yaml`, even when it also builds for the web or has an `ios/` Xcode project,
which never makes it a native iOS app. It renders on a device, not in the browser the capture worker drives, and a web build of it is not what ships. Delegate
the task to `ui-engineer` as usual — it still reads the design first — then close
the item as **VERIFICATION NOT RUN (React Native screen)**, or `(Flutter screen)`: tell the user which
screens and states need checking on an iOS simulator and an Android emulator, and
continue only once they acknowledge it, as for an escalation. Never run the browser
capture against it.

A Capacitor, Ionic or Cordova app is a web app in an iOS shell: its screens go
through the gate as web UI. A screen drawn by another cross-platform UI framework
inside a Swift host app, such as Compose Multiplatform, closes like a Flutter screen,
as **VERIFICATION NOT RUN (Compose Multiplatform screen)**.

## Inputs pinned before the first iteration

- **Playwright CLI availability**, checked once, before the first UI delegation:
  run `playwright-cli --version`, falling back to `npx --no-install playwright cli
  --version` (never `npx playwright-cli`, a deprecated npm package). When neither
  responds, ask the user (AskUserQuestion) whether to install it now
  (`npm install -g @playwright/cli@latest`) or wait while they install it themselves
  — never start the gate with the CLI missing, and never let this blocker surface
  first inside a subagent, which cannot ask.
- **The exact full dev server URL**, confirmed by the user once and then forwarded
  unchanged through every capture and review delegation. Never inferred from config,
  running processes, or port scans; no delegate may switch it, swap ports, or start
  another server.
- **The design source** for each item, from the plan (or the user when missing): the
  Figma URL or node, or the Claude Design board with the export path and version from
  the plan's Design Reference block, the screen table row (route, width, state,
  steps, sign-in) and the locale the board shows (pinned like the locale below). The
  Claude Design copy is the one planning downloaded: no live version checks. In a
  clone without it, download it as
  [design gaps](../../creating-implementation-plans/references/design-gaps.md#6-reading-the-design)
  says. When the connector reports a version other than the plan's, tell the user
  once, record the new version and copy path in the plan and forward that version:
  `check-evidence --version` and `expected/version.txt` then force fresh renders.
- **The design server, for Claude Design items only.** The orchestrator starts it
  once per task — it serves the downloaded export, not the app, so the rule above
  that no delegate starts a server stays: run
  `node <capture-scripts>/serve-design.mjs <export-dir>` in the background, read the
  URL from its first output line, and forward each board's
  `<url>/project/<board>.dc.html` unchanged.
- **A refresh the user asks for** ("the designs changed"): the same version from the
  connector means nothing changed; keep the copy, never `remove` it. Otherwise stop the
  server, download the new version into a new `<slug>@<new-version>` copy (design gaps
  §6), `design-copy.mjs remove` the old copy, restart the server on the new one, update
  the plan's version and copy path, and forward the new board URLs and version.
- **The locale, language and text direction the design represents**, when the app
  can render the screen in more than one. Ask the user once, pin it, and pass it in
  every capture delegation together with how to select it (URL parameter, app
  language switch, or a storage value the app itself sets). When another locale or
  direction also matters (an RTL variant, for example), capture it as an extra
  labeled sibling of the iteration directories — `ui-verification/<label>/` — never
  inside `iteration-<N>/`, and judge it as its own item.
- **Authentication, prepared before the first capture, not discovered by it.**
  When the pinned page sits behind a login, resolve the auth path now: check
  repo-root `.env` for existing `TSH_UI_LOGIN_*` vars, or ask the user for them in
  the same question round as the URL and locale — never spend a capture round
  discovering the login screen.
- **One question round, not four.** URL, locale, auth, and any design-vs-ticket
  conflict already visible go to the user together (AskUserQuestion takes up to four
  questions): each separate round costs a full user round-trip.
- **Read the design against the ticket before iteration 1.** A conflict visible by
  comparing the design with the ticket text (a fixed-width card vs "full width") is
  a user question NOW — asked mid-loop it can cost a whole FAIL iteration. Scan
  every time for one control styled differently from its siblings (enabled-looking
  among disabled — intentional state or a design artifact?) and any dimension the
  ticket describes in words that the design contradicts in pixels, and put what you
  find in the same upfront question round.
- **The shared verification root**, defined once per item before iteration 1:
  `specifications/<task-id>/ui-verification/`, with the reusable
  `figma-expected.png` inside it (Claude Design: one `<board>/expected/` directory per
  board, holding `expected.png`, `inventory.json`, `a11y-snapshot.yml` and
  `version.txt`, with `<board>/iteration-<N>/` beside it). Every iteration reuses
  that root and reference while the design is unchanged — no per-iteration copies,
  and the root is never redefined mid-loop.
- **Prefetch the Figma reference while implementation is still running.** EXPECTED
  depends on the design, not on the code, so delegate the `figma-expected.png`
  export (a `ui-capture-worker` run with only the Figma URL and the shared root — no
  app URL, no browser) as a background task once the inputs are pinned, in parallel
  with the `ui-engineer` delegations. A Claude Design item prefetches the same way:
  once the design server is up, one run per board (board URL, width, the board's
  `expected/` directory, the version and the session prefix) renders EXPECTED.

## Native iOS items

Pin these instead of the Playwright CLI check, the dev server URL and the locale:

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
- **Per item: the capture test class and the state map** — each state the design
  defines, with the Figma node that draws it (the default state's is the item's
  URL). A state with no node of its own is a user question before the loop: record
  the node named, or drop the state from the map and the test. Every `ui-engineer`
  delegation for the item names the class and states for the test it writes.
- **A Figma design source.** The Claude Design path measures the app's DOM, which a
  native screen does not have. An iOS item whose plan names only a Claude Design
  board → ask the user for the Figma frame; with none, close the item as
  **VERIFICATION NOT RUN (Claude Design board for a native iOS screen)** and tell the
  user its screens need checking by hand against the board.
- **A dark-appearance or text-size variant** the design defines is its own labeled
  item under `ui-verification/<label>/`, like another locale on the web.

Each capture delegation carries those pinned values in place of the URL, and each
reviewer delegation names the project, scheme and device in place of the dev server
URL; both carry the item's state map. The browser-session reuse below does not
apply; resuming the capture worker does. A capture test that fails or misses a state
is a capture blocker, not an iteration: route it to `ui-engineer` with the failing
state and the test's failure output, to fix whatever stops the state being reached —
the test or the screen — never by loosening the test's check that the state was
reached. Two such rounds on one item without a complete capture → ask the user.

## The loop, per item — never batch items

Per-item means per-verdict, not single-file: with several UI items, stages of
different items may overlap — item B's capture can run while item A's review is in
flight — as long as every verdict is issued per item, on that item's own artifacts,
by its own fresh reviewer pass. What stays forbidden is batching two items into one
review or one report.

```text
iteration = 0
while iteration < 5:
    iteration += 1
    fix ALL differences from the latest report (skip on the very first pass)
    run one verification pass exactly as reviewing-ui defines:
        fresh capture via ui-capture-worker  → iteration-<N>/ artifacts
        judgment via ui-reviewer             → verdict + report.md
    if PASS: item closed — exit the loop
    if FAIL: continue — do NOT stop, do NOT accept the current state
    if VERIFICATION NOT RUN: resolve the blocker with the user; this consumes
        NO iteration budget — rerun capture and review, same iteration count
after 5 completed FAIL iterations with remaining mismatches:
    open the structured escalation gate below
```

Each pass follows [`reviewing-ui`](../../reviewing-ui/SKILL.md) exactly: capture
first, hard ordering gate on the ACTUAL artifacts of the item's design source, then
the reviewer — both as subagent delegations, never self-executed in this conversation.

Two reuse rules keep later iterations fast without touching quality:

- **The browser session survives the loop.** The named playwright-cli session (and
  the login it holds) stays open across iterations of the same item and closes when
  the item ends PASS or ESCALATED — pass the capture delegation the session prefix
  `<worktree>-<item>` (the folder name of `git rev-parse --show-toplevel`, only
  `[A-Za-z0-9_-]`), since sessions are machine-wide and parallel worktrees would
  share one browser. A Figma item's session is the prefix itself; a Claude Design
  item's is `<prefix>-<board>`, with EXPECTED rendered in `<prefix>-<board>-exp`.
- **Resume the capture worker; keep the reviewer fresh.** For iteration N+1, prefer
  resuming the previous capture worker (SendMessage) with "same recipe, write to
  iteration-<N+1>/" — it already knows the session, the root proof, and the
  measurement payload. The reviewer is the opposite case: fresh per pass, always,
  so no memory of a previous verdict leaks into the next one.

The gate runs exclusively on the **Playwright CLI** (capture of a web app), the
project's **XCUITest capture test on the iOS Simulator** (capture of a native iOS app)
and the plan's design source — the **Figma MCP**, or the board rendered locally
(EXPECTED) — no delegate substitutes another tool for either side. State in every
`ui-engineer` delegation under this gate that the gate runs after the task, so the
engineer implements and runs its Definition of Done commands but leaves all
rendered-result verification to the gate.

Forward to every reviewer delegation, for Figma and Claude Design items alike, the
decisions recorded for the item (from the plan's Design Reference block and the UI
decision register), quoted with their source, and any explicit user ruling made
mid-loop (a gate question about a design-vs-ticket conflict, intentional data
differences, and similar), verbatim. The reviewer may exclude a difference from its
verdict only by an explicit user ruling forwarded in the delegation, or by a recorded
decision whose source is `user` or `register` that covers behaviour or a state the
design does not draw, cited verbatim. A `recommendation` never excludes a difference,
and a decision never overrides what the design draws. The reviewer never invents
waivers, and neither does this orchestrator.

Hard rules:

- **On a native iOS item, gate on the states.** Every state the design defines has
  an `actual-<state>.png` and a `hierarchy-<state>.txt`, and `device.json` names the
  pinned device; anything less goes back to capture before the reviewer runs.
- **Gate on what capture measured, not only on file existence.** The capture
  summary must name the elements it measured; when `computed-styles.json` does not
  cover the containers and controls under verification, send capture back before
  invoking the reviewer. Read the file before delegating: an entry that is `null` or
  carries an `error`, or a companion measurements file bolted on beside it, means
  the capture is incomplete — re-capture, never review around the gap. On a web
  item run `node <capture-scripts>/check-evidence.mjs <iteration-dir> --source figma|claude-design`
  (Claude Design adds `--expected-dir <board>/expected --version <version>`) instead
  of checking the files by eye: it also catches an empty inventory, a file that is
  not a PNG and a stale `diff.json`. A full-page screenshot is checked by
  `measure-page.mjs` (Claude Design) or the capture's scrollHeight comparison (Figma).
  A native iOS item has no `computed-styles.json` and the script checks web evidence
  only: the states rule above replaces this one there.
- **Save every reviewer report to disk yourself.** The reviewer is read-only, so
  after each verdict write its report verbatim to `iteration-<N>/report.md` before
  acting on it, or it leaves no reviewable trace. You may add your own
  observations as a clearly marked `> **Orchestrator note.**` block above the
  report — never edited into its body.
- **Reject a report that breaks the contract before you act on it.** It must carry
  the literal `## Verification Result: <verdict>` heading plus the `Component`,
  `Artifact Directory`, `Artifact Status`, `Blocker Resolution` and
  `Recommended Fixes` sections. Check it with `node <verify-scripts>/check-report.mjs
  <report.md>` (both sources; it also rejects a FAIL with no recommended fix unless
  `Clarification Needed` holds an item). Missing any of them: rerun the reviewer once
  on the same artifacts with a stricter handoff naming the missing sections, then treat
  a second failure as `VERIFICATION NOT RUN`. Do not paraphrase a non-conforming
  report into shape yourself.
- **A FAIL with nothing to fix is not a FAIL.** A FAIL with no recommended fix is
  valid only when `Clarification Needed` holds an item, which you raise with the
  user; the item stays FAIL until they answer. Otherwise — a FAIL that recommends no
  code change, or blames the evidence rather than the implementation — treat it as
  `VERIFICATION NOT RUN`: no iteration is consumed, and the next step is re-capture,
  not a fix delegation.
- A single FAIL is never terminal and never "good enough" — keep iterating.
- Never report an item complete while its latest result is FAIL.
- Every iteration regenerates fresh ACTUAL artifacts; the shared
  `figma-expected.png` (a board's `expected/`) is refreshed only if the Figma node
  (the board's version) changed. Never reuse pre-fix evidence.
- Type checks, builds, unit/integration tests, and code review are NOT UI
  verification; "it compiles" and "code review passed" never close a UI item.

## Routing fixes

On FAIL, delegate the fix to `ui-engineer` with the **complete** verification report
and the explicit instruction to fix **ALL** listed differences, not just the first.
Then fresh capture, then fresh review — never assume the fix worked.

Apply the report's confidence level:

- **HIGH** — fix exactly as reported.
- **MEDIUM** — fix the obvious issues; ask the user about the unclear ones.
- **LOW** — ask the user before any change; the tool data may be incomplete.

If the reviewer keeps returning LOW confidence or tool errors, ask the user whether
they can verify manually, record it in the plan's Changelog, and continue or escalate.

## Blockers (`VERIFICATION NOT RUN`)

A pre-verification blocker — missing or wrong URL, auth redirect, unreachable page,
wrong page state, incomplete artifacts, Figma MCP unavailable to the reviewer — never
counts as an iteration and never enters the escalation gate. Resolve it with the
user, rerun capture with the same pinned URL, and re-verify:

- **Auth redirect**: relay the capture worker's derived `TSH_UI_LOGIN_*` env var
  names using its exact `.env` message pattern; after the user confirms saving
  `.env`, rerun capture so the worker reloads the file. Never bypass the gate, and
  relay any "gate looks trivially bypassable" warning to the user as a potential
  security vulnerability.
- **Claude Design blocker** — the Claude Design (artifacts) connector is unavailable,
  or a board does not render (empty inventory from the EXPECTED render): ask the user
  for a local folder with the export, import it with `node
  <capture-scripts>/design-copy.mjs import <src-dir> .claude-design/<slug>@<version>`,
  and point the plan's export path at the copy — never at the user's folder; when
  none exists, the item is `VERIFICATION NOT RUN` and the blocker goes to the user —
  never a guessed design.
- **Figma-side blocker**: ask the user to enable the Figma MCP or provide an
  exported reference image only after a delegated `ui-reviewer` pass itself reported
  the Figma side blocked — never from this conversation's own tool access.
- **Reviewer response empty or missing required fields**: rerun once with the same
  pinned URL, same fresh artifacts, and a stricter handoff; still invalid → keep the
  item at `VERIFICATION NOT RUN` and resolve with the user.
- An item may become `ESCALATED` from a blocker only when the user explicitly
  acknowledges it as unresolved.
- **A React Native, Flutter or Compose Multiplatform screen**, and a native iOS
  screen whose design is only a Claude Design board, are the blockers with no rerun:
  they close on the user's acknowledgement, as the opening of this file and
  [Native iOS items](#native-ios-items) say.
- **Every iteration directory ends with a report, or an explanation.** When a
  capture round is superseded before any reviewer saw it, write a one-line
  `iteration-<N>/report.md` saying so and why — otherwise it later looks like a
  skipped review.
- **Directory numbers may outrun the iteration count, and that is fine.** A blocker
  pass still gets its own `iteration-<N>/` for its fresh artifacts, while the
  5-iteration budget counts only passes that actually judged the implementation.
  When they diverge, say so in the next report — "counted as the second real
  iteration; iteration 2 was an artifact blocker".

## The structured escalation gate (after 5 FAIL iterations)

Pause and present a structured summary: component or section name, Figma URL or
Claude Design board, remaining mismatches, what was attempted in each iteration,
suspected root cause. Then ask the user (AskUserQuestion) with exactly these options:

1. **Continue** — with an explicit additional iteration count chosen by the user.
2. **Stop and accept as `ESCALATED`** — the user explicitly acknowledges the
   remaining gaps.
3. **Custom instruction** — the user redirects the approach.

Record the decision and outcome in the plan's Changelog. If the extra budget is
exhausted with gaps remaining, run the same gate again. `ESCALATED` is narrow: a
genuine, user-acknowledged blocker — unresolved auth, ambiguous or intentional design
intent, or a capability limit after exhausted iterations. Missing capture,
fixed-but-not-reverified, and code-only review are incomplete verifications, never
valid escalations.

## Closing the gate

Every item ends **PASSED** or explicitly **ESCALATED** — individually, never
batched. Mark the verification result (PASS, iteration count, or escalation) in the
plan and todo list per item. Before the final verification phase, compile a **UI
Verification Summary**, reported separately from code review:

- components/sections verified, with per-item verdicts
- iterations per component
- design gaps discovered and how they were handled
- deviations from the design, with rationale and user decisions

Only when every item is PASSED or ESCALATED does the flow proceed to the plan's
final verification phase (code review + functional verification).

When the task closes — every item settled, fix rounds included — this conversation,
which started the design server, stops it first, then deletes the copy:
`node <capture-scripts>/design-copy.mjs remove <export-dir>` (it deletes
`.claude-design/` too when no other copy is left). A local folder the user handed over
is never touched. The `expected/` renders stay in `specifications/`. A fix round after
that downloads again, as a clone without the copy does: a different version is told
to the user, recorded in the plan and forwarded before anything is compared.
