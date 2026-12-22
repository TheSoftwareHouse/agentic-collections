---
name: reviewing-ui
description: "Runs one UI verification pass against Figma or a Claude Design board: delegates fresh capture of the running app to ui-capture-worker — in a browser, or on the iOS Simulator for a native iOS app — then the design comparison to two judges in parallel, ui-reviewer on measurements and ui-visual-reviewer on the images (native iOS: ui-reviewer alone), and returns PASS, FAIL, or VERIFICATION NOT RUN with a complete difference table. Read-only — it never fixes code. Use when asked to verify implemented UI against a Figma design or a Claude Design board, or check whether a page matches its design."
when_to_use: "Trigger on: 'verify this UI against Figma', 'verify this UI against the Claude Design board', 'does this page match the design', 'review the UI', re-verifying a component after a fix, or one iteration of a view's check in the final verification phase. Judging code quality is reviewing-code; the full verify-fix loop of a view is the ui-view-checker agent's, run by orchestrating-feature-implementation."
---

# Reviewing UI

One verification pass comparing a view of the running app against its design — Figma
nodes or Claude Design boards — across every comparison pair the design draws. This
pass is **delegate-only and read-only**: capture belongs to `ui-capture-worker`, the
numeric judgment to `ui-reviewer`, the image-only judgment to `ui-visual-reviewer`,
the verdict to `merge-verdicts.mjs`, and no code changes happen here. It is run by the
`ui-view-checker` agent (one per view, final verification phase), by the orchestrator
when nesting is unavailable, and from the main conversation on its own.

**A native iOS app takes another pass:** follow "Inputs pinned" and "One pass" in
[the iOS gate](../orchestrating-feature-implementation/references/ui-verification-gate-ios.md)
instead of everything below — also standalone, with the verification root
`specifications/<screen>/ui-verification/<screen>/`, asking the user for each input it
pins. Report its verdict, differences and report path, and stop.

Inputs, inside a task: the task dir `specifications/<task-id>/`, the view id, its
`ui-views.json`, the pinned inputs (dev server URL, secrets file path or "none", the
`preflight-browser.mjs` result, the task id; a Claude Design view adds the design
server URL, the export path (`.claude-design/<slug>@<version>/`), the export's version
and the Claude Design link), how to select a locale when the view has more than one,
the iteration number, the task scope and the forwarded decisions. **Standalone (no `ui-views.json`):** from `$ARGUMENTS` or the
user — the design (a Figma frame URL, or a Claude Design board name and width), the
exact full dev server URL, the route, theme, locale, state with its steps, and the
sign-in need. Ask for whatever is missing — never infer the dev server URL from config
files, running processes, or port scans. Then write one view with this one ad-hoc pair
to `specifications/<page-slug>/ui-views.json` (`files`, `uiSource`, `sharedUi` empty)
so the same scripts run. **A Figma pair is a full-width frame** drawn at the pair's
viewport, whose scale-1 export `check-pairs.mjs` requires to be the viewport wide. A
component-only node is never a pair: inside a task it is a gap the plan records;
standalone, find the frame that holds it or ask the user for one.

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
   in the background; its first output line is the design server URL, from which
   `pair-dirs.mjs --design-server <url>` builds each board's URL.
4. Run the pass below. Then this conversation, which started the server, stops it,
   and only after that runs
   `node ${CLAUDE_PLUGIN_ROOT}/skills/capturing-ui-evidence/scripts/design-copy.mjs remove <copy-dir>`
   — also on `VERIFICATION NOT RUN`; it deletes `.claude-design/` when no copy is left.

Inside a task the orchestrator does this once per task; never start a second server.

## Applicability and Precedence

Local repository rules outrank this skill. During feature delivery, the view's loop —
iteration budget, fixes, escalation — belongs to `ui-view-checker` and the final UI
check in
[`orchestrating-feature-implementation`](../orchestrating-feature-implementation/references/ui-verification-gate.md);
this skill is the single pass they repeat.

## Non-negotiable Rules

| Severity | Rule |
| --- | --- |
| MUST | Treat the user-confirmed full dev server URL, the secrets file path and the design server URL as pinned inputs: forward them unchanged to every delegation. Never rediscover, normalize, or port-swap a URL. |
| MUST | Delegate capture to `ui-capture-worker`, the numeric judgment to `ui-reviewer` and the image judgment to `ui-visual-reviewer`. Never perform any of them yourself, and never substitute code review, type checks, builds, or ad-hoc browser inspection for the delegated pass. |
| MUST | Enforce the hard ordering gate: no judge starts before this iteration's capture completed and `check-pairs.mjs` and `check-evidence.mjs` printed `OK` for every pair checked. A judge invoked without them returns `VERIFICATION NOT RUN` — a process error, not a verdict. |
| NEVER | Claim capture is unavailable without an actual failed delegation, and never raise a Figma blocker from this conversation's own tool access — the `ui-reviewer` runtime determines whether the Figma MCP is available to it. |
| MUST | Keep the judges independent and fresh: each pass starts new judges, neither sees the other's report, and the visual judge gets only the two images per pair. |
| MUST | Let each judge write and check its own file — `numeric-design-review.md` (`check-report.mjs`) and `visual.json` (`check-visual-report.mjs`) in the iteration directory. Never write or repair a judge's file. A judge whose file `merge-verdicts.mjs` rejects is rerun once with a stricter handoff naming the problems; still rejected → that pair is `VERIFICATION NOT RUN`. |
| MUST | Take every verdict from `merge-verdicts.mjs`: a pair passes only when both judges pass, and the view passes only when every checked pair passes. |
| NEVER | Treat `VERIFICATION NOT RUN` as PASS or FAIL. It is a blocker state: resolve it, rerun capture, then rerun both judges on fresh artifacts. |
| NEVER | Bypass an authentication or access gate, ask the user to paste credentials into chat, or let a delegate do either. Sign-in runs through the secrets file the capture worker opens with `open-session.mjs`; no credential value is ever typed. |

## Commands

Run one command per Bash call, with absolute paths. Never `cd`, never chain commands
with `&&`, `;` or `|`, and never use shell variables, `$(…)`, subshells or loops: the
permission check cannot read them, so the command waits for the user's approval, or
is refused in an unattended run (`-p`, CI). Read files with Read and list them with
Glob, never `cat`, `ls` or `find` — a path such as `app/[locale]/page.tsx` or `(shop)/`
trips the same check in a shell command. Anything that needs several steps is a
script: run the bundled one, or report that one is missing.

## Procedure

`<capture>` is `${CLAUDE_PLUGIN_ROOT}/skills/capturing-ui-evidence/scripts/`, `<verify>`
is `${CLAUDE_PLUGIN_ROOT}/skills/verifying-ui/scripts/`; write both out in full.

1. **Pin the inputs.** Standalone, run `node <capture>/preflight-browser.mjs` once per
   session; any `FAIL` line goes to the user (a version below the minimum:
   `npm install -g @playwright/cli@latest`). `<ui-verification>` is
   `<task dir>/ui-verification/`; each pair's directory comes from
   `node <capture>/pair-dirs.mjs <view-id> --views <ui-views.json> --root <ui-verification> [--design-server <url>]`
   — Claude Design `<ui-verification>/<board>/` (light) or `<board>-dark/` (dark), Figma
   `<ui-verification>/<view>-<pair-id>/` — and `iteration-<N>/` is one above the
   highest existing number across the view's pairs.
2. **Delegate capture.** One `ui-capture-worker` delegation for the whole view: view
   id, `ui-views.json` path, `<ui-verification>`, iteration N, the pinned inputs, the
   locale selection when there is one, and the Figma URL per pair for a Figma view or
   the design server URL and export version for a Claude Design view. It derives its
   session name itself, captures every pair (a re-check: the pairs it names) in one
   session and returns one line per pair from `check-pairs.mjs`, plus blockers.
3. **Gate on artifacts.** Run
   `node <capture>/check-pairs.mjs <view-id> --views <ui-views.json> --root <ui-verification> --iteration <N>`
   (a re-check of some pairs adds `--pairs <id,…>`), then per pair `node <capture>/check-evidence.mjs <iteration-dir> --source figma`
   (Claude Design: `--source claude-design --expected-dir <pair-dir>/expected --version <version>`). Every line must be `OK`. Capture blocked → step 6.
4. **Delegate both judges in one message**, within the caller's concurrency limit (a
   view checker: two agents at once). Per pair, one `ui-reviewer`: the iteration
   directory, the expected image, the source (Figma URL, or board name, `expected/`
   directory, Claude Design link and export version), the pinned URL, the view name, and the `<iteration-dir>/numeric-design-review.md` path
   to write. Per view, one `ui-visual-reviewer`: the view id; per pair the pair id,
   expected and actual image paths, viewport, theme, locale and state, its
   `check-pairs.mjs` line, and the `<iteration-dir>/visual.json` path; the task scope.
   Both: the task's changed files, the design-discrepancy register path (standalone, for
   all three: `none: standalone pass, every difference is in scope`); the recorded
   decisions that bear on the view, quoted with their source
   (`register`, `code: <file>`, `user` or `recommendation — reported`; only `user` and
   `register` can exclude a difference), and any explicit user ruling, verbatim. Ask each for verdict, table and path only.
5. **Merge.** Per pair: `node <verify>/merge-verdicts.mjs <iteration-dir>` writes
   `verdict.json` and prints the verdict with its reason. Then
   `node <verify>/merge-verdicts.mjs --summary <view-id> --views <ui-views.json> --root <ui-verification> [--since <first iteration of the run>]`
   writes `<ui-verification>/<view-id>.summary.md`. Relay the verdict per pair, the open
   differences from the summary and its path to the caller or user. Standalone, finish
   with `node <capture>/cleanup-task.mjs <task dir>`.
6. **On blockers** (`VERIFICATION NOT RUN`): missing or wrong URL, unexpected page
   content, missing Figma reference, a design server or board that does not render, or a
   login the secrets file does not pass (relay the capture worker's derived
   `TSH_UI_LOGIN_*` var names and exact `.env` message; after the user saves `.env`,
   rerun capture). In the main conversation resolve them with the user; a view checker
   returns them to the orchestrator. Blockers consume no iteration budget. Ask the user
   to enable the Figma MCP or supply an exported reference image only after a delegated
   `ui-reviewer` pass itself reports the Figma side blocked.

## Reference Loading

| Reference | Load when | Covers |
| --- | --- | --- |
| [`verifying-ui`](../verifying-ui/SKILL.md) — the standard `ui-reviewer` preloads | Interpreting a verdict, tolerances, or the artifact contract | The judging standard, and how the two judges' verdicts combine |
| [`capturing-ui-evidence`](../capturing-ui-evidence/SKILL.md) | A capture blocker needs diagnosing, or sign-in must be prepared | The capture contract, playwright-cli commands, the secrets-file sign-in |
| [Final UI check](../orchestrating-feature-implementation/references/ui-verification-gate.md) | This pass runs inside feature delivery and returned FAIL | The per-view loop, its budget (5 iterations first, 8 per view in the task), escalation gate, re-check by diff |
