---
title: Capturing UI Evidence
sidebar_label: capturing-ui-evidence
sidebar_position: 1
description: The mechanical capture contract for UI verification, driving Playwright CLI against the pinned dev server URL to collect a full-page screenshot, computed styles and an accessibility snapshot, or, for a Claude Design board, the rendered board and the app measured by the same script; for a native iOS app it runs the project's XCUITest capture test on the iOS Simulator and exports its screenshots and view hierarchies.
sources:
  - plugins/tsh-product-engineering/skills/capturing-ui-evidence/
sources_hash: "05f93066366f487eda122080f9ab681d9e1088c0e129fea28818f58abd22bcc0"
---

# Capturing UI Evidence

**Plugin:** [`tsh-product-engineering`](/docs/plugins/tsh-product-engineering/)  
**Invoke:** no command (`user-invocable: false`). Claude or an agent loads it when the work matches its description: the [`ui-capture-worker`](/docs/plugins/tsh-product-engineering/agents/ui-capture-worker) agent preloads it, and `disable-model-invocation` is not set.  
**Used by:** the [`ui-capture-worker`](/docs/plugins/tsh-product-engineering/agents/ui-capture-worker) agent. [`reviewing-ui`](/docs/plugins/tsh-product-engineering/skills/reviewing-ui) loads it to diagnose capture blockers and prepare auth inputs, [`verifying-ui`](/docs/plugins/tsh-product-engineering/skills/verifying-ui) points to it for how ACTUAL artifacts are collected, and [`orchestrating-feature-implementation`](/docs/plugins/tsh-product-engineering/skills/orchestrating-feature-implementation) names it as the capture contract behind the UI gate.

The capture side of UI verification: mechanical evidence collection with the Playwright CLI, plus preparing the shared design reference when the caller supplies one: a Figma URL or a Claude Design board. The three ACTUAL artifacts come purely from the running application, so capture runs with or without a design reference. The Figma export is a conditional extra step, not a prerequisite. Capture never judges whether the UI matches the design; that is the `ui-reviewer` agent, applying the [`verifying-ui`](/docs/plugins/tsh-product-engineering/skills/verifying-ui) standard.

If `playwright-cli` is not on PATH, the skill uses `npx playwright cli` (never `npx playwright-cli`, which fetches a deprecated package). If neither works, that is a blocker to escalate, with the fix `npm install -g @playwright/cli@latest`, never a reason to improvise another capture method. Local repository rules outrank the skill.

A native iOS app is captured differently: the skill's Simulator capture reference replaces the capture procedure below. The rules that name the URL, the browser, `computed-styles.json` or `a11y-snapshot.yml` are the web's; the rules on the Figma reference, explicit artifact paths, escalation and never judging apply to both. See [Native iOS capture](#native-ios-capture).

## Key Areas

| Area | Coverage |
| :-- | :-- |
| **One command per call** | Every Bash call runs one command with literal absolute paths: no shell variables, no `$(…)`, no `&&`, `;` or pipes, for every design source. The permission check refuses them, so a capture that uses them never starts. The single exception is the `.env` login, which loads `.env` and fills the form in one Bash call that the user approves once. Its output is discarded so no value is echoed, it deletes the snapshot files it writes, and the filled form is never snapshotted |
| **Pinned URL** | Only the caller-provided, user-confirmed full URL is used, unchanged. No discovery, inference, normalization, port swaps or launching another server. A delegation without a URL is an immediate blocker |
| **Explicit output paths** | Every artifact is written to the caller-provided iteration directory. The CLI's default `.playwright-cli/` location is wrong for these artifacts. A session writes that scratch directory into the folder its `open` ran in, so `open` runs from the repository root and every later command of the session from the same folder. `open` does not git-ignore it, only `playwright-cli install` adds it to `.gitignore`, so it is never committed |
| **Three artifacts** | `actual.png`, `computed-styles.json` and `a11y-snapshot.yml` must all exist in the iteration directory. Even one missing artifact makes the verification invalid |
| **Full-page screenshot** | `actual.png` is captured with `fullPage: true`, never the viewport, and its pixel height is checked against the page's `scrollHeight` before success is reported |
| **Provable measurements** | `computed-styles.json` is a JSON object, never a string containing JSON or split across companion files. Each entry carries a `label`, the `selector`, a `textSample`, a `rect` and the computed values. The component root is resolved and proven, by text it is known to render, before anything is measured |
| **No null entries** | An entry that is `null` or carries an `error` is never shipped. The selector is fixed and the element re-measured. Selectors are CSS only, and text matching is done in JavaScript |
| **Right element** | Each measured element must be the element its label claims, scoped to the component under verification. The visible rendered box, the ancestor that paints the border or background, is measured as well as the inner control |
| **Locale** | The pinned locale, language and text direction is captured the way the caller specified, and what was actually captured is recorded. A different language than requested is a blocker |
| **Claude Design board** | The board is rendered only from the board URL the caller gives on its design server, which the skill never starts, stops or switches. EXPECTED is rendered once per board version with `render-board.mjs --version`, which records the version in `expected/version.txt`; the render is skipped only when that file matches the version the caller gave, and the app is measured at the board's width and state with `measure-page.mjs`, which also writes `diff.json`. The ACTUAL files are `actual.png`, `inventory.json`, `a11y-snapshot.yml` and `diff.json`, and `check-evidence.mjs --version` confirms them and fails on a missing or different `version.txt`. A board that renders no elements is a blocker, and measurement is done with the bundled scripts only. The export version is fixed for the task: the skill never checks the live design or downloads it |
| **Figma reference** | When a Figma URL and shared root are supplied, the shared `figma-expected.png` is exported or ensured through the Figma MCP before browser capture begins. It is written only at the verification root, never inside `iteration-<N>/`, and never fetched through the browser |
| **Authentication** | The project's own authentication path is reused first. Authentication state is never bypassed, faked, seeded or injected |
| **Escalation** | Every blocker goes back to the caller immediately with exact details. A trivially bypassable access gate is reported as a potential security vulnerability and never exploited |
| **No judging** | The skill never judges visual correctness and never modifies UI code, tests or design artifacts |

## How it works

0. **Define and create the artifact directory first:** `specifications/<task-id>/ui-verification/iteration-<N>/` (or `specifications/<page-slug>/…` when no task ID exists), with the shared `figma-expected.png` path beside it.
1. **Ensure the shared Figma reference** when a Figma URL was provided. Reuse a valid existing file, otherwise export it. An export failure stops the capture before the app page is opened.
2. **Open a named session** with `playwright-cli open -s <session-name>`. Sessions are machine-wide, so the caller passes a session prefix `<worktree>-<item>`: the folder name of `git rev-parse --show-toplevel`, then the item, only `[A-Za-z0-9_-]`. A Figma item, or one with no design, uses the prefix itself as the session name; a Claude Design item opens `<prefix>-<board>`, and `<prefix>-<board>-exp` for the board render. Two worktrees never drive the same browser.
3. **Resize** to the Figma frame width. The height only sizes the window.
4. **Navigate** to the full pinned URL, including query parameters.
5. **Stabilize the render** with reduced motion and a wait for network idle. Route mocks are added only when the task explicitly requires deterministic data.
6. **Screenshot** the full page and prove it is full-page.
7. **Take the accessibility snapshot** into `a11y-snapshot.yml`.
8. **Measure computed styles** into `computed-styles.json`, covering every major container and control under verification.
9. **Confirm the artifacts landed** in the iteration directory, with nothing left in `.playwright-cli/`.
10. **Clean up** by closing the session, unless the caller says the verification loop continues. Then the named session stays open and its name is reported, so the next iteration reuses the browser and its login.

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

A login from `.env` variables runs as one Bash call that loads the file and fills the form together, because no shell state survives between calls. Its whole output is discarded, since `fill` prints the value it typed and `source` prints a malformed `.env` line, and it deletes the page snapshots it wrote under `.playwright-cli/`, because the one `--submit` writes holds the typed values unmasked. The call runs in the folder the session's `open` ran in, never after a `cd`, because that is where the session writes its snapshots. A second call then confirms the login, returning no field value. When the sign-in form has its own path, it waits up to 15 seconds for the page to leave that path and prints only its origin and path, never the query or hash; still on the sign-in path means the login failed. When the form renders at the pinned page's own URL, the path proves nothing, so it waits for the password field to disappear and prints only `true` or `false`. The filled form is never snapshotted.

After one real login the session can be saved with `state-save` to a path outside `specifications/**` and reused in later iterations. Non-standard auth such as an SSO chooser, MFA or captcha can use a caller-provided storage-state path or a manual login in the open session. The mechanism that authenticated the run is reported in the capture summary.

## Reference Loading

| Reference | Load when | Covers |
| :-- | :-- | :-- |
| `playwright-cli-commands.md` | Before running any playwright-cli command, or when exact syntax or a fallback is needed | Install and npx fallback, sessions, navigation, snapshots, `--raw`, eval, screenshots, run-code, route mocking, state save and load, and a worked computed-styles payload |
| `claude-design-source.md` | The caller's design source is a Claude Design board | `render-board.mjs` for EXPECTED, state steps, `measure-page.mjs` for ACTUAL and the diff, `check-evidence.mjs`, one-command-per-call rule |
| `authenticated-capture.md` | The page redirects to login, auth inputs were provided, or an access gate blocks capture | The auth ladder, the `TSH_UI_LOGIN_*` contract, `.env` reload, storage-state reuse, non-standard auth fallbacks and secret handling |
| `simulator-capture.md` | The item is a screen of a native iOS app | The capture test contract, the `xcodebuild test` run, exporting and naming the attachments, `device.json`, variants |

## Related skills

- [`verifying-ui`](/docs/plugins/tsh-product-engineering/skills/verifying-ui): the judging standard these artifacts feed.
- [`reviewing-ui`](/docs/plugins/tsh-product-engineering/skills/reviewing-ui): orchestrates capture plus judgment as one pass.

Web capture depends on the [Playwright CLI](/docs/integrations/playwright-cli) integration; native iOS capture needs Xcode and the iOS Simulator.

## Source

[`plugins/tsh-product-engineering/skills/capturing-ui-evidence/SKILL.md`](https://github.com/TheSoftwareHouse/agentic-collections/blob/main/plugins/tsh-product-engineering/skills/capturing-ui-evidence/SKILL.md)
