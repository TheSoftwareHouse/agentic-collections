---
name: reviewing-ui
description: "Runs one UI verification pass against Figma or a Claude Design board: delegates fresh capture of the running app to ui-capture-worker — Playwright CLI for a web app, the project's XCUITest capture test on the iOS Simulator for a native iOS app — then the design comparison to ui-reviewer, and returns PASS, FAIL, or VERIFICATION NOT RUN with a complete difference table. Read-only — it never fixes code. Use when asked to verify implemented UI against a Figma design or a Claude Design board, or check whether a page matches its design."
when_to_use: "Trigger on: 'verify this UI against Figma', 'verify this UI against the Claude Design board', 'does this page match the design', 'review the UI', re-verifying a component after a fix, or the per-iteration verification step of the UI verification gate. Judging code quality is reviewing-code; the full verify-fix loop lives in orchestrating-feature-implementation's UI verification gate."
---

# Reviewing UI

One verification pass comparing the current implementation against its design — a Figma
node or a Claude Design board — run from the main conversation. This pass is **delegate-only and read-only**: capture
belongs to the `ui-capture-worker` subagent, judgment to the `ui-reviewer` subagent,
and no code changes happen here.

Inputs from `$ARGUMENTS`: the design — a Figma URL (or pinned node link), or a Claude
Design board (board name and width, route, state steps, sign-in need — from the plan's
screen table, or from the user when there is no plan) — the exact full dev server URL,
the component or section name, and optionally a task id or artifact directory. For a
native iOS app, in place of the URL: the project or workspace, the scheme, the UI test
target, the Simulator device's UDID, the capture test class and the state names —
capture and judgment then follow the Simulator references of `capturing-ui-evidence`
and `verifying-ui`; its design is a Figma frame, never a Claude Design board. Ask the user for whatever is missing — do not infer the dev server URL
from config files, running processes, or port scans.

**Standalone Claude Design pass (no plan).** Nothing has downloaded the export or
started the design server, so this skill does both, and undoes both when the pass ends:

1. Get the export into `.claude-design/<slug>@<version>/` at the repository root, as
   [design gaps](../creating-implementation-plans/references/design-gaps.md#6-reading-the-design)
   describes, and record the link, slug and version:
   - **Connector:** follow those steps: only the artifact's own files plus
     `artifact-type/dc-runtime.js`, the file list built from the connector's listing,
     and the version the connector reports. Then place and check the copy in one call
     (`--from` is the folder the connector saved the files under, `--link` the
     artifact link the user gave):
     `node ${CLAUDE_PLUGIN_ROOT}/skills/capturing-ui-evidence/scripts/design-copy.mjs verify <copy-dir> --from <saved-root> --list <file-list.json> --link <url> --slug <slug> --version <version>`.
     When the user or an earlier copy names a different version, tell the user the
     design changed since then before comparing.
   - **The user's local export folder:** run `node ${CLAUDE_PLUGIN_ROOT}/skills/capturing-ui-evidence/scripts/design-copy.mjs import <src-dir> <copy-dir> --slug <slug> --version <version>`.
     It copies the folder, builds the file list and does what `verify` does; the
     original is never changed or deleted. Slug and version come from the user or the
     folder name; with neither, the folder name and `local`.
2. Pass the copy, not the user's folder, to everything below.
3. Start `node ${CLAUDE_PLUGIN_ROOT}/skills/capturing-ui-evidence/scripts/serve-design.mjs <copy-dir>`
   in the background; read the URL from its first output line; a board's URL is
   `<url>/project/<board>.dc.html`.
4. Run the pass below. Then this conversation, which started the server, stops it,
   and only after that runs
   `node ${CLAUDE_PLUGIN_ROOT}/skills/capturing-ui-evidence/scripts/design-copy.mjs remove <copy-dir>`
   — also when the pass ends `VERIFICATION NOT RUN`. It deletes `.claude-design/` too
   when no other copy is left.

Inside the gate the orchestrator does this once per task; never start a second server.

## Applicability and Precedence

Local repository rules outrank this skill. During feature delivery, the
verify-fix loop in
[`orchestrating-feature-implementation`](../orchestrating-feature-implementation/references/ui-verification-gate.md)
owns iteration budgets and escalation; this skill is the single pass it repeats.

## Non-negotiable Rules

| Severity | Rule |
| --- | --- |
| MUST | Treat the user-confirmed full dev server URL as a pinned session input: confirm it once, then forward it unchanged to every capture and review delegation. Never rediscover, normalize, or port-swap it. |
| MUST | Delegate capture to `ui-capture-worker` and judgment to `ui-reviewer`. Never perform either side in the main conversation, and never substitute code review, type checks, builds, or ad-hoc browser inspection for the delegated pass. |
| MUST | Enforce the hard ordering gate: `ui-reviewer` is invoked only after a completed `ui-capture-worker` pass for the current iteration AND the artifacts for the design source are confirmed present in the iteration directory — Figma: `actual.png`, `computed-styles.json`, `a11y-snapshot.yml`, or for a native iOS app `actual-<state>.png` and `hierarchy-<state>.txt` for every state plus `device.json`; Claude Design: what `check-evidence.mjs --source claude-design` requires. A reviewer invoked without them returns `VERIFICATION NOT RUN` — that is a process error, not a verdict. |
| NEVER | Claim capture is unavailable without an actual failed delegation, and never raise a Figma blocker (Figma item) from this conversation's own tool access — the `ui-reviewer` runtime determines whether the Figma MCP is available to it. |
| MUST | Require the reviewer's report to contain `Verification Result`, `Component`, `Artifact Directory`, per-artifact status, and blocker guidance. An empty or field-missing response is invalid: rerun once with the same pinned URL, the same artifact directory, and a stricter handoff; still invalid → treat as `VERIFICATION NOT RUN`. |
| MUST | Save the reviewer's returned report verbatim as `iteration-<N>/report.md` (the reviewer is read-only and cannot write it). |
| NEVER | Treat `VERIFICATION NOT RUN` as PASS or FAIL. It is a blocker state: resolve the blocker with the user, rerun capture, then rerun review on fresh artifacts. |
| NEVER | Bypass an authentication or access gate, ask the user to paste credentials into chat, or let a delegate do either. The default resolution is the repo-root `.env` contract the capture worker returns. |

## Procedure

1. **Pin the inputs.** For a native iOS app, check `xcodebuild -version` and
   `xcrun simctl list devices available` instead of the Playwright CLI, and pin the
   iOS inputs above. For a web app, check the Playwright CLI once per session:
   `playwright-cli --version`, falling back to `npx --no-install playwright cli
   --version` (never `npx playwright-cli`, a deprecated npm package); when neither responds, ask the user whether to install it now
   (`npm install -g @playwright/cli@latest`) or wait while they install it. Then:
   Figma URL, exact full dev server URL (user-confirmed — ask
   once and pin it for the session), component name, task id when known. Derive the
   shared verification root `specifications/<task-id>/ui-verification/` (or
   `specifications/<page-slug>/…` without a task id) and the next
   `iteration-<N>/` directory. Claude Design item: instead of the Figma URL, pin the
   board name and width, its board URL on the design server (started by the orchestrator, or by the
   standalone steps above — never by a delegate), the export's version, and the
   board's state steps and sign-in need; the directories
   are `<root>/<board>/expected/` and `<root>/<board>/iteration-<N>/`.
2. **Delegate capture.** One self-contained `ui-capture-worker` delegation: the
   pinned full URL — on a native iOS app, the project or workspace, scheme, UI test
   target, capture test class, state names and device UDID in its place — the Figma URL, the shared root and `figma-expected.png` path,
   the iteration directory, and any prepared auth inputs (`.env` contract or
   storage-state path), and the session prefix `<worktree>-<item>`
   (`capturing-ui-evidence` step 2). Claude Design item: the board name and width, the
   board URL, the app URL, the state steps, the sign-in need, the `expected/` and
   `iteration-<N>/` directories and the export's version instead of the Figma URL and
   `figma-expected.png` path. Require its structured capture summary back.
3. **Gate on artifacts.** Figma item: confirm all three ACTUAL files exist in the
   iteration directory and the shared `figma-expected.png` exists, then run
   `node ${CLAUDE_PLUGIN_ROOT}/skills/capturing-ui-evidence/scripts/check-evidence.mjs <iteration-dir> --source figma`.
   Native iOS item: confirm the per-state pair for every state plus `device.json`
   exist in the iteration directory, with the shared `figma-expected.png` for the
   default state and `figma-expected-<state>.png` for every other state the state map
   gives its own node, in the verification root; `check-evidence.mjs` checks web
   evidence only.
   Claude Design item: run
   `node ${CLAUDE_PLUGIN_ROOT}/skills/capturing-ui-evidence/scripts/check-evidence.mjs <iteration-dir> --source claude-design --expected-dir <expected-dir> --version <version>`.
   Each script must print `OK`. Capture blocked → step 5.
4. **Delegate judgment.** One `ui-reviewer` delegation: the Figma URL, the same
   pinned URL unchanged — on a native iOS app, the project, scheme, device and state
   map — the component name, and the exact artifact directory.
   Claude Design item: the board name, the `expected/` directory and the
   `iteration-<N>/` directory. Every source: the recorded decisions that bear on the
   item, quoted with their source (`register`, `code: <file>`, `user` or `recommendation —
   reported`; only `user` and `register` can exclude a difference), and any
   explicit user ruling, verbatim. Demand the full report contract. Save the report as `report.md` in the
   iteration directory, then run
   `node ${CLAUDE_PLUGIN_ROOT}/skills/verifying-ui/scripts/check-report.mjs <iteration-dir>/report.md`
   on it, and a failing check is an invalid report (rerun once, as in the rules). Relay the verdict, the complete difference table, and recommended
   fixes to the caller or user.
5. **On blockers** (`VERIFICATION NOT RUN`): resolve with the user — missing or
   wrong URL, unexpected page content, missing Figma reference, a design server or
   board that does not render, or a login redirect
   (relay the capture worker's derived `TSH_UI_LOGIN_*` var names and its exact
   `.env` message; after the user confirms saving `.env`, rerun capture so it
   reloads the file). Blockers consume no iteration budget. Ask the user to enable
   the Figma MCP or supply an exported reference image only after a delegated
   `ui-reviewer` pass itself reports the Figma side blocked.

## Reference Loading

| Reference | Load when | Covers |
| --- | --- | --- |
| [`verifying-ui`](../verifying-ui/SKILL.md) — the standard `ui-reviewer` preloads | Interpreting a verdict, tolerances, or the artifact contract | The judging standard the reviewer applies |
| [`capturing-ui-evidence`](../capturing-ui-evidence/SKILL.md) | A capture blocker needs diagnosing, or auth inputs must be prepared | The capture contract, playwright-cli commands, the `.env` auth contract |
| [UI verification gate](../orchestrating-feature-implementation/references/ui-verification-gate.md) | This pass runs inside feature delivery and returned FAIL | The verify-fix loop, 5-iteration budget, escalation gate |
