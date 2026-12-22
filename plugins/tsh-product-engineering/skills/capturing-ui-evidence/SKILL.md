---
name: capturing-ui-evidence
description: "The mechanical capture contract for UI verification: drives the playwright-cli against the pinned dev server URL and writes this iteration's evidence files with explicit paths, every pair of a view in one session — or, for a native iOS app, runs the project's XCUITest capture test on the iOS Simulator and exports its screenshots and view hierarchies. Works with no design reference; given a Figma URL it also exports the shared reference image, given a Claude Design export it renders that export locally and diffs its measurements against the app. Evidence collection only — judging the result is the ui-reviewer agent's job."
when_to_use: "Trigger on: collecting ACTUAL evidence from a running app for UI verification, running playwright-cli capture commands, running an iOS capture test and exporting its attachments, exporting the shared Figma reference image, rendering a Claude Design board and diffing it against the app, or resolving a capture blocker such as a login redirect. Judging the artifacts is the ui-reviewer agent's job; running a full capture-and-judge pass is reviewing-ui."
user-invocable: false
---

# Capturing UI Evidence

The capture side of UI verification: mechanical evidence collection with the
Playwright CLI, plus preparing the shared design reference when the caller supplies
one (a Figma URL or a Claude Design board). The ACTUAL artifacts come purely from the
running application, so capture runs with or without a design reference. Capture never
judges whether the UI matches the design — that is the `ui-reviewer` agent, applying the
[`verifying-ui`](../verifying-ui/SKILL.md) standard it preloads.

## Applicability and Precedence

**A native iOS app is captured differently:** read
[`./references/simulator-capture.md`](./references/simulator-capture.md) and follow it
instead of the Capture Procedure below. The rules that name the URL, the browser,
`computed-styles.json` or `a11y-snapshot.yml` are the web's; the rules on the Figma
reference, explicit artifact paths, escalation, and never judging apply to both,
with the verification root the caller names in place of the pair directory
(`pair-dirs.mjs` and `check-pairs.mjs` need `ui-views.json`, which iOS does not have).

Local repository rules outrank this skill. When the preflight result's `binary` line
names another binary than the `playwright-cli` on PATH, write that path wherever this
skill writes `playwright-cli`. If `playwright-cli` is not on PATH, use
`npx playwright cli` (never `npx playwright-cli`, a deprecated package); if neither
works, that is a blocker to escalate (the fix is `npm install -g @playwright/cli@latest`),
never a reason to improvise another capture method.

## Non-negotiable Rules

| Severity | Rule |
| --- | --- |
| MUST | Run one command per Bash call, with absolute paths. Never `cd`, never chain commands with `&&`, `;` or `|`, and never use shell variables, `$(…)`, subshells or loops: the permission check cannot read them, so the command waits for the user's approval, or is refused in an unattended run (`-p`, CI). Read files with Read and list them with Glob, never `cat`, `ls` or `find` — a path such as `app/[locale]/page.tsx` or `(shop)/` trips the same check in a shell command. Anything that needs several steps is a script: run the bundled one, or report that one is missing. |
| MUST | Use only the caller-provided, user-confirmed full URL for the current pass, unchanged. A delegation without that URL is an immediate blocker — except a reference-only run (the Figma export, or a board render into `expected/`), which opens no app page. |
| NEVER | Discover, infer, normalize, or replace the URL: no port swaps, no config inspection to pick another URL, no launching or switching to another local app or server. |
| MUST | Write every artifact into the caller-provided iteration directory with an explicit path. `playwright-cli` defaults to `.playwright-cli/` — that location is WRONG for these artifacts; never rely on default output locations. |
| MUST | Run a session's `open` from the repository root, and every later command of that session from the same folder, never `cd`-ing elsewhere. The session writes its `.playwright-cli/` scratch directory into the folder `open` ran in, whatever folder a later command runs from. `open` does not git-ignore it — only `playwright-cli install` adds it to `.gitignore` — and its files can hold what the page showed: never commit it. A `.playwright-cli/` directory appearing under `specifications/**` means the working directory was wrong: move the real artifacts to their explicit paths and delete the stray directory. |
| NEVER | Write a Figma export anywhere other than the pair directory (`pair-dirs.mjs`). The pair's `figma-expected.png` is the reference: the whole full-width frame drawn at the pair's viewport, never a crop or a component node. Never place a design image inside `iteration-<N>/`, which holds this pass's ACTUAL evidence only. |
| MUST | Collect every ACTUAL artifact of the caller's design source and confirm each exists in the iteration directory: `actual.png`, `computed-styles.json`, `a11y-snapshot.yml` for Figma or no design; for Claude Design, `actual.png`, `inventory.json`, `a11y-snapshot.yml`, `diff.json` (the reference lists them). Even one missing artifact makes the verification invalid. |
| MUST | Capture `actual.png` as the FULL page (`fullPage: true`), never the viewport. The resize height only sizes the window; a screenshot clipped at the viewport hides everything below the fold and invalidates the pass. Verify the image height against the page's `scrollHeight` before reporting success. |
| MUST | Shape `computed-styles.json` as a JSON **object or array**, never a JSON string containing JSON, and never split across companion files. Every entry carries a `label`, the `selector` used, a `textSample` of the element's text, its `rect`, and the computed values. Missing coverage is fixed by re-measuring, not by writing a second measurements file beside it. |
| MUST | Resolve the component root first and prove it before measuring anything: try whatever stable hooks this project actually offers — test attributes, ids, ARIA landmarks, whatever the page and the plan's Technical Context show it uses — then assert the element contains text the component is known to render. Never assume a hook convention such as `data-testid`; when none exists, the smallest element containing that text is a valid root. No proof, no measurement. |
| NEVER | Ship an **entry** that is `null` or carries an `error` such as "Element not found". A failed lookup means the selector is wrong, not that the element is absent from the design: fix the selector and re-measure, or return the capture as incomplete with that element named. A file full of nulls passes the file-exists check and then wastes a reviewer round. An optional **field** inside an otherwise measured entry may legitimately be `null` — a control that genuinely has no label, for instance — as long as the entry itself carries real measurements. |
| NEVER | Use a selector engine the browser does not have. `document.querySelector` takes CSS only — `:contains()` and other jQuery-isms silently match nothing. Match on text in JavaScript instead: filter elements by `textContent`. |
| MUST | Confirm each measured element IS the element its label claims, before writing the file. Scope every selector to the component under verification — derive it from the component's own root, heading text, or test id — never take the first match of a generic pattern like `[class*="card"]`, which on a real page is as likely to be the page banner as the target card. When a label and the measured element disagree, fix the selector and re-measure rather than shipping the mismatch. |
| MUST | Make `computed-styles.json` actually cover every container and control under verification, and list the measured elements in the capture summary. A file that exists but measures none of the verified elements is an incomplete capture — report it as such rather than returning success. |
| MUST | Capture the locale, language and text direction the caller pinned, selecting it the way the caller specified. Record what was actually captured in the summary; when the page renders in a different language than requested, that is a blocker, not a detail to mention in passing. |
| MUST | When the caller provides a Figma URL, export or ensure the pair's `figma-expected.png` in its pair directory via the Figma MCP at scale 1 — image width = frame width = the pair's viewport; `check-pairs.mjs` fails any other width — BEFORE browser capture begins, so auth or page blockers cannot prevent EXPECTED preparation. |
| NEVER | Fetch a design through the browser: no figma.com navigation, no saving a browser, login, or error screenshot as `figma-expected.png`. Figma MCP unavailable → escalate the blocker. |
| MUST | For a Claude Design board, render only from the pair's `boardUrl`, printed by `pair-dirs.mjs --design-server <design server URL>` from the caller's design server URL — never start, stop or switch that server — and measure only with the bundled scripts. A board that renders no elements is a blocker. |
| MUST | Sign in with the secrets file: open the session through `open-session.mjs --secrets <file>` and fill each credential field with the variable's NAME, one `fill` per field (`./references/authenticated-capture.md`). Never type, read back or print a credential value; a `fill` reply that shows a value means the session lacks the secrets file — stop and report the tool's version. |
| MUST | Dismiss a cookie or consent banner the way a user would, with its own button, unless the pair's design draws it. Record in the summary that you dismissed it and how. |
| MUST | Target a list row, card or tab by its text in the click itself, never by a ref taken before the page changed, and confirm the intended one changed. |
| MUST | Reuse the project's own authentication path before proposing one: a documented auth recipe, an existing E2E auth setup (`global.setup`, storage state, auth fixture), existing `.env` vars that match the login form, or a seeded development account — in that order. Deriving `TSH_UI_LOGIN_*` names and asking the user to add them is the last rung, not the first: a project that already stores test credentials should never be asked to duplicate them under our prefix. Report which mechanism was used. |
| NEVER | Bypass, fake, seed, or inject authentication state (cookies, tokens, localStorage, sessionStorage) or assume an identity to get past a login or access gate — even when the gate looks trivially circumventable. A genuine login through the app's real sign-in UI, with user-provided inputs, is allowed; bypass never is. Read `./references/authenticated-capture.md` the moment a login redirect appears. |
| MUST | Escalate every blocker (missing URL, unreachable page, login redirect, unexpected content, missing target component, failed command) back to the caller immediately with exact details. Never stop silently, and never ask the user directly from a subagent. The one failure that is not a blocker: `state-load` of a state file that does not exist yet (`ENOENT`) — sign in instead. |
| MUST | Report a trivially bypassable access gate as a potential security vulnerability in the escalation notes — flag it, never exploit it. |
| NEVER | Judge visual correctness, modify UI code, tests, or design artifacts. |

## Capture Procedure

0. **Define and create the artifact directories FIRST.** `<verification-root>` is the absolute
   path of `specifications/<task-id>/ui-verification` (`specifications/<page-slug>/…`
   when no task id exists). Each pair's `<pair-dir>` comes from
   `node <scripts>/pair-dirs.mjs <view-id> --views <ui-views.json> --root <verification-root> [--design-server <url>]`
   (one JSON line per pair; `--design-server` required for Claude Design): Figma
   `<verification-root>/<view>-<pair-id>`, Claude Design `<verification-root>/<board>`
   (light) or `<board>-dark` (dark). Its `<artifact-dir>` is `<pair-dir>/iteration-<N>`,
   `<figma-expected>` is `<pair-dir>/figma-expected.png`, never the root. Write every
   path out in full and create each `<artifact-dir>` with `mkdir -p`.
1. **Ensure the Figma reference** for every Figma pair when the caller provided a
   Figma URL: reuse a valid existing `<figma-expected>` (Figma URL/node unchanged),
   otherwise export it now via the Figma MCP node-image export at scale 1. Export
   failure → stop and escalate before opening the app page.

   **Claude Design instead:** when the caller gave a Claude Design board, steps 1–8
   are replaced by [`./references/claude-design-source.md`](./references/claude-design-source.md)
   (render the board, drive the app to its width and state, measure, check), once per
   pair. Steps 0, 9–11 and the escalation rules still apply, with that source's artifact list.
2. **Open one named session for the whole view**, through the script, with the secrets
   file when the caller gave one and the first pair's theme:
   `node <scripts>/open-session.mjs --session <session-name> --secrets <file> --theme <light|dark>`.
   Sessions are machine-wide, so derive `<session-name>` yourself as `<worktree>-<view>`
   (`<worktree>` the repository root's folder name, other characters than `[A-Za-z0-9_-]` as `-`) and write
   it out literally; the Claude Design EXPECTED render uses `<worktree>-<view>-<board>-exp`.
   `state-load <state-file>`, which is `/tmp/<worktree>-<task-id>-auth/<view>.json`; on the first run it fails with `ENOENT` — expected, so sign in (`./references/authenticated-capture.md`).
   Capture every pair of the view in this session, steps 3–9 once per pair.
3. **Resize to the pair's viewport** — `playwright-cli resize <viewport> 1080 -s <session-name>`.
   The height sizes the browser window, nothing more — it is NOT the boundary of the
   evidence. Set the pair's theme with `playwright-cli set-color-scheme <light|dark> -s
   <session-name>` when it differs from the session's; never `clear-color-scheme`.
4. **Navigate to the full pinned URL** including query params —
   `playwright-cli goto <full-url> -s <session-name>` — sign in through the app's form
   when the pair needs it and the session is not signed in yet, then `state-save` to
   `<state-file>`; dismiss a banner, then reach the pair's state by its `steps`.
5. **Stabilize the render** —
   `playwright-cli run-code -s <session-name> "async page => { await page.emulateMedia({ reducedMotion: 'reduce' }); await page.waitForLoadState('networkidle'); }"`.
   Add route mocks only when the task requires deterministic data; mask known dynamic
   regions (timestamps, avatars, ads) when unavoidable.
6. **Screenshot — full page, mandatory, verified.** Use
   `playwright-cli run-code -s <session-name> "async page => { await page.screenshot({ path: '<artifact-dir>/actual.png', fullPage: true }); }"`
   as the primary command — the plain `screenshot` subcommand captures the viewport,
   and a viewport shot of a scrolling page is clipped evidence that fails review.
   Then PROVE it is full-page: compare the PNG's pixel height against the page's
   `document.documentElement.scrollHeight`; a scrolling page whose image is not taller
   than the window is invalid — retake it, never ship it.
7. **Accessibility snapshot** — `node <scripts>/cli-to-file.mjs <artifact-dir>/a11y-snapshot.yml --raw snapshot -s <session-name>`
   (it runs the preflight's binary and writes its output to the file; never a `>` redirection).
8. **Computed styles** — `node <scripts>/cli-to-file.mjs <artifact-dir>/computed-styles.json --raw eval -s <session-name> "(() => ({ ... }))()"` — the expression returns the object itself, never a serialised string.
   The payload covers every major container and control under verification: bounding
   boxes, computed width/height, max-width, min-height, padding, margin, gap,
   alignment-relevant properties, and the style values that explain differences.
   Measure the VISIBLE rendered box — the element that paints the border and
   background — never only an inner input or text node: find it by asking which
   ancestor paints a border or background, not by a library's class names, and capture
   both that box and the inner control, labeled; the design is compared against the box.
9. **Confirm artifacts landed** — list each `<artifact-dir>` with Glob: all three files
   and `<figma-expected>` present. Anything in `.playwright-cli/` or the working
   directory → move it or re-run with the explicit path; no `figma-expected.png` → step 1.
10. **Check the pairs, last** — after every pair is captured:
    `node <scripts>/check-pairs.mjs <view-id> --views <ui-views.json> --root <verification-root> --iteration <N>`.
    Return its lines as they are; a pair it fails is recaptured once, then reported. An
    actual wider than the viewport is a fact for the judges (the page scrolls sideways).
11. **Clean up** — `playwright-cli close -s <session-name>` at the end of the run, also
    after aborts; the next run signs in from the saved state.

## Exit codes and escalation

- `open` or `goto` non-zero → escalate immediately; never continue silently.
- Redirect to login or auth wall → follow `./references/authenticated-capture.md`;
  without prepared inputs, return the exact derived env var names to the caller.
- Unexpected content (error page, blank page, other route) or a missing target
  component at the confirmed URL → escalate immediately with a description.
- Session cleanup failures → note them, then attempt explicit cleanup.

These are pre-verification blockers: the pass result is `VERIFICATION NOT RUN`, it
consumes no iteration budget, and capture reruns after the blocker is resolved.

## Reference Loading

| Reference | Load when | Covers |
| --- | --- | --- |
| [playwright-cli commands](./references/playwright-cli-commands.md) | Before running any playwright-cli command, or when a command's exact syntax or fallback is needed | Install and minimum version, sessions via `open-session.mjs`, colour scheme, rows by text, cookie banners, screenshots, eval, run-code, mocking, state, console, video |
| [Simulator capture](./references/simulator-capture.md) | The item is a screen of a native iOS app | The capture test contract, the `xcodebuild test` run, exporting and naming the attachments, `device.json`, variants |
| [Claude Design source](./references/claude-design-source.md) | The caller's design source is a Claude Design board | `render-board.mjs` for EXPECTED, state steps, `measure-page.mjs` for ACTUAL and the diff, `check-evidence.mjs` |
| [Authenticated capture](./references/authenticated-capture.md) | The page redirects to login, a secrets file was provided, or an access gate blocks capture | The secrets-file login by variable name, the `TSH_UI_LOGIN_*` derivation, landing checks, login once and reuse, non-standard auth, secret handling |

The scripts live in `${CLAUDE_PLUGIN_ROOT}/skills/capturing-ui-evidence/scripts/`; the references call that folder `<scripts>`.

## Related Skills

- [`verifying-ui`](../verifying-ui/SKILL.md) — the judging standard these artifacts feed.
- [`reviewing-ui`](../reviewing-ui/SKILL.md) — runs capture plus judgment as one pass.
