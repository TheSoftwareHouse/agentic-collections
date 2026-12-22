---
title: Capturing UI Evidence
sidebar_label: capturing-ui-evidence
sidebar_position: 1
description: The mechanical capture contract for UI verification, driving Playwright CLI against the pinned dev server URL, every pair of a view in one session, to collect a full-page screenshot, computed styles and an accessibility snapshot, or, for a Claude Design board, the rendered board and the app measured by the same script; for a native iOS app it runs the project's XCUITest capture test on the iOS Simulator and exports its screenshots and view hierarchies.
sources:
  - plugins/tsh-product-engineering/skills/capturing-ui-evidence/
sources_hash: "b658fc2d352c7389c92d97d5afcfe2c451e75b133a6b5936bf910e6cb8fea802"
---

# Capturing UI Evidence

**Plugin:** [`tsh-product-engineering`](/docs/plugins/tsh-product-engineering/)  
**Invoke:** no command (`user-invocable: false`). Claude or an agent loads it when the work matches its description: the [`ui-capture-worker`](/docs/plugins/tsh-product-engineering/agents/ui-capture-worker) agent preloads it, and `disable-model-invocation` is not set.  
**Used by:** the [`ui-capture-worker`](/docs/plugins/tsh-product-engineering/agents/ui-capture-worker) agent. [`reviewing-ui`](/docs/plugins/tsh-product-engineering/skills/reviewing-ui) loads it to diagnose capture blockers and prepare sign-in, [`verifying-ui`](/docs/plugins/tsh-product-engineering/skills/verifying-ui) points to it for how ACTUAL artifacts are collected, and [`orchestrating-feature-implementation`](/docs/plugins/tsh-product-engineering/skills/orchestrating-feature-implementation) names it as the capture contract behind the final UI check.

The capture side of UI verification: mechanical evidence collection with the Playwright CLI, plus preparing the shared design reference when the caller supplies one: a Figma URL or a Claude Design board. The ACTUAL artifacts come purely from the running application, so capture runs with or without a design reference. Capture never judges whether the UI matches the design; that is the `ui-reviewer` agent, applying the [`verifying-ui`](/docs/plugins/tsh-product-engineering/skills/verifying-ui) standard it preloads.

Local repository rules outrank the skill. If `playwright-cli` is not on PATH, the skill uses `npx playwright cli` (never `npx playwright-cli`, which fetches a deprecated package). When the preflight result's `binary` line names another binary than the one on PATH, that path is written wherever the skill writes `playwright-cli`. If nothing works, that is a blocker to escalate, with the fix `npm install -g @playwright/cli@latest`, never a reason to improvise another capture method.

A native iOS app is captured differently: the skill's Simulator capture reference replaces the capture procedure below. The rules that name the URL, the browser, `computed-styles.json` or `a11y-snapshot.yml` are the web's; the rules on the Figma reference, explicit artifact paths, escalation and never judging apply to both. See [Native iOS capture](#native-ios-capture).

## Key Areas

| Area | Coverage |
| :-- | :-- |
| **One command per call** | Every Bash call runs one command with literal absolute paths: no `cd`, no shell variables, no `$(…)`, no `&&`, `;` or pipes, for every design source. The permission check cannot read those forms, so the command waits for the user's approval, or is refused in an unattended run (`-p`, CI). Files are read with Read and listed with Glob, and anything that needs several steps is a bundled script |
| **Pinned URL** | Only the caller-provided, user-confirmed full URL is used, unchanged. No discovery, inference, normalization, port swaps or launching another server. A delegation without a URL is an immediate blocker, except a reference-only run that opens no app page |
| **Explicit output paths** | Every artifact is written to the caller-provided iteration directory. The CLI's default `.playwright-cli/` location is wrong for these artifacts. A session writes that scratch directory into the folder its `open` ran in, so `open` runs from the repository root and every later command of the session from the same folder. `open` does not git-ignore it, only `playwright-cli install` adds it to `.gitignore`, so it is never committed |
| **Three artifacts** | `actual.png`, `computed-styles.json` and `a11y-snapshot.yml` must all exist in the iteration directory for Figma or no design; a Claude Design pair needs `actual.png`, `inventory.json`, `a11y-snapshot.yml` and `diff.json`. Even one missing artifact makes the verification invalid |
| **Full-page screenshot** | `actual.png` is captured with `fullPage: true`, never the viewport, and its height, in CSS pixels, is checked against the page's `scrollHeight` before success is reported |
| **Provable measurements** | `computed-styles.json` is a JSON object or array, never a string containing JSON or split across companion files. Each entry carries a `label`, the `selector`, a `textSample`, a `rect` and the computed values. The component root is resolved and proven, by text it is known to render, before anything is measured |
| **No null entries** | An entry that is `null` or carries an `error` is never shipped. The selector is fixed and the element re-measured. Selectors are CSS only, and text matching is done in JavaScript |
| **Right element** | Each measured element must be the element its label claims, scoped to the component under verification. The visible rendered box, the ancestor that paints the border or background, is measured as well as the inner control |
| **Locale** | The pinned locale, language and text direction is captured the way the caller specified, and what was actually captured is recorded. A different language than requested is a blocker |
| **Pair checks, last** | After every pair of a view is captured, `check-pairs.mjs` checks both images of each pair: PNG, expected width equal to the pair's viewport, actual width at least the viewport. Heights, and an actual wider than the viewport, are printed as facts for the judges. A re-check of some pairs names them with `--pairs`. A pair it fails is recaptured once, then reported |
| **Banners and rows** | A cookie or consent banner is dismissed with its own button unless the pair's design draws it, and the summary says so. A list row, card or tab is targeted by its text in the click itself, never by a ref taken before the page changed |
| **Claude Design board** | The board is rendered only from the pair's `boardUrl`, printed by `pair-dirs.mjs --design-server <url>` from the caller's design server, which the skill never starts, stops or switches. EXPECTED is rendered once per board version with `render-board.mjs --version`, which records the version in `expected/version.txt`; the render is skipped only when that file matches the version the caller gave, and the app is measured at the board's width and state with `measure-page.mjs`, which also writes `diff.json`. `check-evidence.mjs --version` confirms the files and fails on a missing or different `version.txt`. A board that renders no elements is a blocker, and measurement is done with the bundled scripts only. The export version is fixed for the task: the skill never checks the live design or downloads it |
| **Figma reference** | When a Figma URL is supplied, the pair's `figma-expected.png` is exported or ensured through the Figma MCP at scale 1, so its width equals the pair's viewport, before browser capture begins. It is the whole full-width frame drawn at the pair's viewport, never a crop or a component node. It is written only in the pair directory, never inside `iteration-<N>/`, and never fetched through the browser |
| **Authentication** | The project's own authentication path is reused first. Authentication state is never bypassed, faked, seeded or injected |
| **Escalation** | Every blocker goes back to the caller immediately with exact details. A trivially bypassable access gate is reported as a potential security vulnerability and never exploited |
| **No judging** | The skill never judges visual correctness and never modifies UI code, tests or design artifacts |

## How it works

0. **Define and create the artifact directories first.** `pair-dirs.mjs` prints one JSON line per pair of the view under `specifications/<task-id>/ui-verification/` (or `specifications/<page-slug>/…` when no task ID exists): a Figma pair is `<view>-<pair-id>/` with `figma-expected.png` beside `iteration-<N>/`, a Claude Design pair is `<board>/` (light) or `<board>-dark/` (dark).
1. **Ensure the Figma reference** for every Figma pair when a Figma URL was provided. Reuse a valid existing file, otherwise export it. An export failure stops the capture before the app page is opened. A Claude Design board replaces steps 1 to 8 with its own reference.
2. **Open one named session for the whole view** through `open-session.mjs`, with the secrets file when the caller gave one and the first pair's theme. Sessions are machine-wide, so the name is `<worktree>-<view>` (the folder name of the repository root, then the view, any character outside `[A-Za-z0-9_-]` written as `-`), and a Claude Design EXPECTED render uses `<worktree>-<view>-<board>-exp`. Two worktrees never drive the same browser. A saved sign-in, `/tmp/<worktree>-<task-id>-auth/<view>.json`, is loaded with `state-load`; on the first run it does not exist and the command fails with `ENOENT`, which is expected and not a blocker, so the worker signs in. Every pair of the view is captured in this session, steps 3 to 9 once per pair.
3. **Resize** to the pair's viewport and set its colour scheme when it differs from the session's. The height only sizes the window.
4. **Navigate** to the full pinned URL, including query parameters, sign in through the app's form when the pair needs it, save the state, dismiss a banner, then reach the pair's state by its steps.
5. **Stabilize the render** with reduced motion and a wait for network idle. Route mocks are added only when the task explicitly requires deterministic data.
6. **Screenshot** the full page and prove it is full-page.
7. **Take the accessibility snapshot** into `a11y-snapshot.yml`.
8. **Measure computed styles** into `computed-styles.json`, covering every major container and control under verification.
9. **Confirm the artifacts landed** in the iteration directory, with nothing left in `.playwright-cli/`.
10. **Check the pairs, last** with `check-pairs.mjs` and return its lines as they are.
11. **Clean up** by closing the session at the end of the run, also after aborts. The next run signs in from the saved state.

Non-zero exit from `open` or `goto`, a login redirect, unexpected content or a missing target component are pre-verification blockers. The pass result is `VERIFICATION NOT RUN`, it consumes no iteration budget, and capture reruns once the blocker is resolved.

## Native iOS capture

The reference `simulator-capture.md` applies when the item is a screen of a native iOS app. The evidence comes from the project's own UI test target, run on the iOS Simulator: a capture test, which `ui-engineer` owns and the capture worker never writes or edits, brings the app to each state the design defines and attaches a screenshot named `<state>` and the view hierarchy as `<state>-hierarchy`. The delegation names the project or workspace, the scheme, the UI test target, the pinned Simulator device's UDID, the capture test class and the state names, and with a Figma URL the state map naming each state's Figma node; a missing input is a blocker.

1. **Ensure the Figma reference first**, as on the web. Every state other than the default that the state map gives its own node is exported from that node as `figma-expected-<state>.png` at the shared root, never from another state's node.
2. **Start the device and wait for it** with `xcrun simctl bootstatus <udid> -b`, because `xcodebuild test` can fail on a Simulator that is not running. **Set a pinned variant**, dark appearance or a text size, with `xcrun simctl ui`, capture into the labeled sibling directory, and reset the device straight after, because both settings persist.
3. **Run the capture test** with `xcodebuild test … -destination 'platform=iOS Simulator,id=<udid>' -only-testing:<UITestTarget>/<CaptureClass>` and a new result bundle outside `specifications/**`, with a long Bash timeout (up to 600000 ms) or in the background, because the app build can outlast the default two minutes. A non-zero exit is escalated with the failing test and its message.
4. **Export the attachments** with `xcrun xcresulttool export attachments`, then run the skill's `scripts/name_capture_attachments.py`, which reads `manifest.json`, copies the files as `actual-<state>.png` and `hierarchy-<state>.txt`, and exits non-zero naming any requested state left without both.
5. **Write `device.json`**: device, UDID, runtime, point size, scale, appearance, content size and the states captured.
6. **Confirm** every requested state has both files and that `device.json` exists. A missing pair is an incomplete capture, reported with the state named. A missing state or a failing test is a capture blocker, never a verdict and never a reason to capture it some other way.

The hierarchy carries structure and frames in points, not fonts or colours; the reviewer judges those from the screenshot.

## Authenticated capture

The reference `authenticated-capture.md` is loaded the moment a login redirect appears. A genuine login through the application's real sign-in UI, with inputs the user explicitly provided, is allowed; bypassing the gate never is. The ladder, stopping at the first hit:

1. An auth recipe the project documents in `CLAUDE.md`, `.claude/rules/` or the plan's Technical Context.
2. An existing end-to-end auth setup, such as a Playwright `global.setup`, a committed storage-state path or an auth fixture.
3. Existing `.env` variables that plainly match the login form's fields, used as they are and never renamed.
4. A seed or fixture that creates a known development account.
5. Only when none exists, the derived `TSH_UI_LOGIN_*` contract: one variable name per form field, derived in the order `name`, `autocomplete`, `id`, visible label text. If the variables are missing, capture stops and returns the exact names to the caller, who asks the user to add them to the repo-root `.env`. The values are never pasted into chat and never printed.

No credential value is ever typed. The session is opened through `open-session.mjs --secrets <file>`, which refuses a secrets file that git tracks, never prints a value and lists the variable names to fill. The agent then fills each field with the variable's name, one `fill` per field, and the tool looks the value up itself and shows only `<secret>NAME</secret>` in its output and snapshots. The secrets file is the one the caller pinned; the repo-root `.env` is only the default the orchestrator proposes. A `fill` reply that shows a value means the session was opened without the secrets file, so the agent stops and reports the tool's version. A credential field is never read back with `eval`, and the sign-in request and its response are never printed with `request`, `request-body` or `response-body`: the body is JSON-escaped, so the masking misses a password that holds `"` or `\`, and a response can carry a session token. `requests`, the list without bodies, is safe.

One `run-code` call then confirms the login and returns only a path or a boolean, never a field's value. When the sign-in form has its own path, it waits up to 15 seconds for the page to leave that path and prints only its origin and path, never the query or hash; still on the sign-in path means the login failed. When the form renders at the pinned page's own URL, the path proves nothing, so it waits for the password field to disappear and prints only `true` or `false`. The page is never snapshotted after a failed login.

After one real login the session is saved with `state-save` to `/tmp/<worktree>-<task-id>-auth/<view>.json`, outside `specifications/**`, and loaded in later sessions. When the task closes, `cleanup-task.mjs` deletes that folder, which holds live session cookies, and the `self-check/` screenshots of `ui-engineer`. Non-standard auth such as an SSO chooser, MFA or captcha can use a caller-provided storage-state path or a manual login in the open session. The mechanism that authenticated the run is reported in the capture summary.

## Reference Loading

| Reference | Load when | Covers |
| :-- | :-- | :-- |
| `playwright-cli-commands.md` | Before running any playwright-cli command, or when exact syntax or a fallback is needed | Install and minimum version, sessions through `open-session.mjs`, colour scheme, rows by text, cookie banners, screenshots, eval, run-code, route mocking, state, console and video |
| `claude-design-source.md` | The caller's design source is a Claude Design board | `render-board.mjs` for EXPECTED, state steps, `measure-page.mjs` for ACTUAL and the diff, `check-evidence.mjs` |
| `authenticated-capture.md` | The page redirects to login, a secrets file was provided, or an access gate blocks capture | The secrets-file login by variable name, the `TSH_UI_LOGIN_*` derivation, landing checks, login once and reuse, non-standard auth, secret handling |
| `simulator-capture.md` | The item is a screen of a native iOS app | The capture test contract, the `xcodebuild test` run, exporting and naming the attachments, `device.json`, variants |

## Browser preflight

`playwright-cli` 0.1.26 or newer is required. Once per task, before the first capture, `preflight-browser.mjs` prints one line per check (the version, each command the flow uses, a secrets-file `fill` on a local login page, the colour scheme in both directions, so that dark actually switches the page, and a short recording) and exits 1 when any fails. A failed check is a pre-verification blocker: it is reported, never worked around.

## Related skills

- [`verifying-ui`](/docs/plugins/tsh-product-engineering/skills/verifying-ui): the judging standard these artifacts feed.
- [`reviewing-ui`](/docs/plugins/tsh-product-engineering/skills/reviewing-ui): orchestrates capture plus judgment as one pass.

Web capture depends on the [Playwright CLI](/docs/integrations/playwright-cli) integration; native iOS capture needs Xcode and the iOS Simulator.

## Source

[`plugins/tsh-product-engineering/skills/capturing-ui-evidence/SKILL.md`](https://github.com/TheSoftwareHouse/agentic-collections/blob/main/plugins/tsh-product-engineering/skills/capturing-ui-evidence/SKILL.md)
