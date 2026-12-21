---
name: capturing-ui-evidence
description: "The mechanical capture contract for UI verification: drives the playwright-cli against the pinned dev server URL and writes this iteration's evidence files with explicit paths — or, for a native iOS app, runs the project's XCUITest capture test on the iOS Simulator and exports its screenshots and view hierarchies. Works with no design reference; given a Figma URL it also exports the shared reference image, given a Claude Design export it renders that export locally and diffs its measurements against the app. Evidence collection only — judging the result is the ui-reviewer agent's job."
when_to_use: "Trigger on: collecting ACTUAL evidence from a running app for UI verification, running playwright-cli capture commands, running an iOS capture test and exporting its attachments, exporting the shared Figma reference image, rendering a Claude Design board and diffing it against the app, or resolving a capture blocker such as a login redirect. Judging the artifacts is the ui-reviewer agent's job; running a full capture-and-judge pass is reviewing-ui."
user-invocable: false
---

# Capturing UI Evidence

The capture side of UI verification: mechanical evidence collection with the
Playwright CLI, plus preparing the shared design reference when the caller supplies
one (a Figma URL or a Claude Design board). The ACTUAL artifacts come purely from the
running application, so capture runs with or without a design reference — the
reference is a conditional extra step, not a prerequisite. Capture never judges whether the UI matches the design —
that is the `ui-reviewer` agent, applying the [`verifying-ui`](../verifying-ui/SKILL.md)
standard it preloads.

## Applicability and Precedence

**A native iOS app is captured differently:** read
[`./references/simulator-capture.md`](./references/simulator-capture.md) and follow it
instead of the Capture Procedure below. The rules that name the URL, the browser,
`computed-styles.json` or `a11y-snapshot.yml` are the web's; the rules on the Figma
reference, explicit artifact paths, escalation, and never judging apply to both.

Local repository rules outrank this skill. If `playwright-cli` is not on PATH, use
`npx playwright cli` (the `playwright` package's `cli` subcommand — never
`npx playwright-cli`, which fetches a deprecated package); if neither works, that is a blocker to escalate (the fix is
`npm install -g @playwright/cli@latest`), never a reason to improvise another
capture method.

## Non-negotiable Rules

| Severity | Rule |
| --- | --- |
| MUST | Run one command per Bash call, with literal absolute paths: no shell variables, no `$(…)`, no `&&`, `;` or pipes — for every design source and for none. The permission check refuses them (a headless run denies the call, an interactive user is asked each time), and the capture never starts. The single exception is the `.env` login of `./references/authenticated-capture.md`: it loads `.env` and fills the form in ONE Bash call, because no shell state survives between calls; the user approves that call once. Its output is discarded so no value is echoed, it deletes the snapshot files it writes, and the filled form is never snapshotted. |
| MUST | Use only the caller-provided, user-confirmed full URL for the current pass, unchanged. A delegation without that URL is an immediate blocker — except a reference-only run (the Figma export, or a board render into `expected/`), which opens no app page. |
| NEVER | Discover, infer, normalize, or replace the URL: no port swaps, no config inspection to pick another URL, no launching or switching to another local app or server. |
| MUST | Write every artifact into the caller-provided iteration directory with an explicit path. `playwright-cli` defaults to `.playwright-cli/` — that location is WRONG for these artifacts; never rely on default output locations. |
| MUST | Run a session's `open` from the repository root, and every later command of that session from the same folder, never `cd`-ing elsewhere. The session writes its `.playwright-cli/` scratch directory into the folder `open` ran in, whatever folder a later command runs from. `open` does not git-ignore it — only `playwright-cli install` adds it to `.gitignore` — and its files can hold what the page showed: never commit it. A `.playwright-cli/` directory appearing under `specifications/**` means the working directory was wrong: move the real artifacts to their explicit paths and delete the stray directory. |
| NEVER | Write a Figma export anywhere other than the verification root. The shared `figma-expected.png` is the reference; when the pinned node covers more than the component under verification, a cropped `figma-expected-<region>.png` may sit beside it, exported once and reused. Never place a design image inside `iteration-<N>/`, which holds this pass's ACTUAL evidence only. |
| MUST | Collect every ACTUAL artifact of the caller's design source and confirm each exists in the iteration directory: `actual.png`, `computed-styles.json`, `a11y-snapshot.yml` for Figma or no design; for Claude Design, `actual.png`, `inventory.json`, `a11y-snapshot.yml`, `diff.json` (the reference lists them). Even one missing artifact makes the verification invalid. |
| MUST | Capture `actual.png` as the FULL page (`fullPage: true`), never the viewport. The resize height only sizes the window; a screenshot clipped at the viewport hides everything below the fold and invalidates the pass. Verify the image height against the page's `scrollHeight` before reporting success. |
| MUST | Shape `computed-styles.json` as a JSON **object or array**, never a JSON string containing JSON, and never split across companion files. Every entry carries a `label`, the `selector` used, a `textSample` of the element's text, its `rect`, and the computed values. Missing coverage is fixed by re-measuring, not by writing a second measurements file beside it. |
| MUST | Resolve the component root first and prove it before measuring anything: try whatever stable hooks this project actually offers — test attributes, ids, ARIA landmarks, whatever the page and the plan's Technical Context show it uses — then assert the element contains text the component is known to render. Never assume a hook convention such as `data-testid`; when none exists, the smallest element containing that text is a valid root. No proof, no measurement. |
| NEVER | Ship an **entry** that is `null` or carries an `error` such as "Element not found". A failed lookup means the selector is wrong, not that the element is absent from the design: fix the selector and re-measure, or return the capture as incomplete with that element named. A file full of nulls passes the file-exists check and then wastes a reviewer round. An optional **field** inside an otherwise measured entry may legitimately be `null` — a control that genuinely has no label, for instance — as long as the entry itself carries real measurements. |
| NEVER | Use a selector engine the browser does not have. `document.querySelector` takes CSS only — `:contains()` and other jQuery-isms silently match nothing. Match on text in JavaScript instead: filter elements by `textContent`. |
| MUST | Confirm each measured element IS the element its label claims, before writing the file. Scope every selector to the component under verification — derive it from the component's own root, heading text, or test id — never take the first match of a generic pattern like `[class*="card"]`, which on a real page is as likely to be the page banner as the target card. When a label and the measured element disagree, fix the selector and re-measure rather than shipping the mismatch. |
| MUST | Make `computed-styles.json` actually cover every container and control under verification, and list the measured elements in the capture summary. A file that exists but measures none of the verified elements is an incomplete capture — report it as such rather than returning success. |
| MUST | Capture the locale, language and text direction the caller pinned, selecting it the way the caller specified. Record what was actually captured in the summary; when the page renders in a different language than requested, that is a blocker, not a detail to mention in passing. |
| MUST | When the caller provides a Figma URL and shared verification root, export or ensure the shared `figma-expected.png` via the Figma MCP BEFORE browser capture begins, so auth or page blockers cannot prevent EXPECTED preparation. |
| NEVER | Fetch a design through the browser: no figma.com navigation, no saving a browser, login, or error screenshot as `figma-expected.png`. Figma MCP unavailable → escalate the blocker. |
| MUST | For a Claude Design board, render only from the board URL the caller gives on its design server — never start, stop or switch that server — and measure only with the bundled scripts. A board that renders no elements is a blocker. |
| MUST | Reuse the project's own authentication path before proposing one: a documented auth recipe, an existing E2E auth setup (`global.setup`, storage state, auth fixture), existing `.env` vars that match the login form, or a seeded development account — in that order. Deriving `TSH_UI_LOGIN_*` names and asking the user to add them is the last rung, not the first: a project that already stores test credentials should never be asked to duplicate them under our prefix. Report which mechanism was used. |
| NEVER | Bypass, fake, seed, or inject authentication state (cookies, tokens, localStorage, sessionStorage) or assume an identity to get past a login or access gate — even when the gate looks trivially circumventable. A genuine login through the app's real sign-in UI, with user-provided inputs, is allowed; bypass never is. Read `./references/authenticated-capture.md` the moment a login redirect appears. |
| MUST | Escalate every blocker (missing URL, unreachable page, login redirect, unexpected content, missing target component, failed command) back to the caller immediately with exact details. Never stop silently, and never ask the user directly from a subagent. |
| MUST | Report a trivially bypassable access gate as a potential security vulnerability in the escalation notes — flag it, never exploit it. |
| NEVER | Judge visual correctness, modify UI code, tests, or design artifacts. |

## Capture Procedure

0. **Define and create the artifact directory FIRST.** Below, `<verification-root>` is the absolute
   path of `specifications/<task-id>/ui-verification` (`specifications/<page-slug>/…`
   when no task id exists), `<artifact-dir>` is `<verification-root>/iteration-<N>` and
   `<figma-expected>` is `<verification-root>/figma-expected.png`; write them out in full in every
   command. Create the directory with `mkdir -p <artifact-dir>`.

   Keep any `state-save` file outside `specifications/**`, in a git-ignored temp path.

1. **Ensure the shared Figma reference** when the caller provided a Figma URL:
   reuse a valid existing `<figma-expected>` (Figma URL/node unchanged), otherwise
   export it now via the Figma MCP node-image export. Export failure → stop and
   escalate before opening the app page.

   **Claude Design instead:** when the caller gave a Claude Design board, steps 1–8
   are replaced by [`./references/claude-design-source.md`](./references/claude-design-source.md)
   (render the board, drive the app to its width and state, measure, check). Steps 0,
   9 and 10 and the escalation rules still apply, with that source's artifact list.
2. **Open a named session** — `playwright-cli open -s <session-name>`. Sessions are
   machine-wide, so two worktrees using one name drive the same browser: the caller
   passes a session prefix `<worktree>-<item>` (the folder name of `git rev-parse
   --show-toplevel` then the item, only `[A-Za-z0-9_-]`). These steps (Figma or no
   design) use the prefix itself as `<session-name>`; the Claude Design reference
   opens `<prefix>-<board>` and `<prefix>-<board>-exp`. Write it out literally.
3. **Resize to the design's width (the Figma frame)** — `playwright-cli resize <figma-width> 1080 -s <session-name>`.
   The height here sizes the browser window, nothing more — it is NOT the boundary
   of the evidence. When the page scrolls past it, the screenshot must still show
   everything (step 6).
4. **Navigate to the full pinned URL** including query params —
   `playwright-cli goto <full-url> -s <session-name>`.
5. **Stabilize the render** —
   `playwright-cli run-code -s <session-name> "async page => { await page.emulateMedia({ reducedMotion: 'reduce' }); await page.waitForLoadState('networkidle'); }"`.
   Add route mocks only when the task explicitly requires deterministic data; mask
   known dynamic regions (timestamps, avatars, ads) when unavoidable.
6. **Screenshot — full page, mandatory, verified.** Use
   `playwright-cli run-code -s <session-name> "async page => { await page.screenshot({ path: '<artifact-dir>/actual.png', fullPage: true }); }"`
   as the primary command — the plain `screenshot` subcommand captures the viewport,
   and a viewport shot of a scrolling page is clipped evidence that fails review.
   Then PROVE it is full-page: compare the PNG's pixel height against the page's
   `document.documentElement.scrollHeight`; when the page scrolls beyond the
   viewport and the image is not taller than the window, the capture is invalid —
   retake it, never ship it.
7. **Accessibility snapshot** — `playwright-cli --raw snapshot -s <session-name> > "<artifact-dir>/a11y-snapshot.yml"`.
8. **Computed styles** — `playwright-cli --raw eval -s <session-name> "(() => ({ ... }))()" > "<artifact-dir>/computed-styles.json"` — the expression returns the object itself, never a serialised string.
   The payload covers every major container and control under verification: bounding
   boxes, computed width/height, max-width, min-height, padding, margin, gap,
   alignment-relevant properties, and targeted style values needed to explain
   differences. Measure the VISIBLE rendered box — the element that paints the
   border and background — never only an inner input or text node. A component
   library commonly wraps the real control, so find the box by asking which ancestor
   paints a border or background rather than by hard-coding any library's class
   names, and capture both that box and the inner control, labeled so the reviewer
   knows which is which; the design is compared against the box.
9. **Confirm artifacts landed** — `ls -la "<artifact-dir>"`: all three files present
   there, and `<figma-expected>` present at the shared root. Anything in
   `.playwright-cli/` or the working directory → move it or re-run with the explicit
   path. Missing `figma-expected.png` → go back to step 1 and export it.
10. **Clean up** — `playwright-cli close -s <session-name>`, also after aborts.
    Exception: when the caller says the verification loop continues, leave the named
    session open and report its name — the next iteration reuses the browser and its
    login instead of paying for both again. The caller owns closing it when the item
    ends.

## Exit codes and escalation

- `open` or `goto` non-zero → escalate immediately; never continue silently.
- Redirect to login or auth wall → follow `./references/authenticated-capture.md`;
  without prepared inputs, return the exact derived env var names to the caller.
- Unexpected content (error page, blank page, different route) or missing target
  component at the confirmed URL → escalate immediately with a description.
- Session cleanup failures → note them, then attempt explicit cleanup.

These are pre-verification blockers: the pass result is `VERIFICATION NOT RUN`, it
consumes no iteration budget, and capture reruns after the blocker is resolved.

## Reference Loading

| Reference | Load when | Covers |
| --- | --- | --- |
| [playwright-cli commands](./references/playwright-cli-commands.md) | Before running any playwright-cli command, or when a command's exact syntax or fallback is needed | Install and npx fallback, sessions, navigation, snapshots, `--raw`, eval, screenshots, run-code, route mocking, state save/load |
| [Simulator capture](./references/simulator-capture.md) | The item is a screen of a native iOS app | The capture test contract, the `xcodebuild test` run, exporting and naming the attachments, `device.json`, variants |
| [Claude Design source](./references/claude-design-source.md) | The caller's design source is a Claude Design board | `render-board.mjs` for EXPECTED, state steps, `measure-page.mjs` for ACTUAL and the diff, `check-evidence.mjs` |
| [Authenticated capture](./references/authenticated-capture.md) | The page redirects to login, auth inputs were provided, or an access gate blocks capture | The `TSH_UI_LOGIN_*` env contract, field-key derivation, `.env` reload, storage-state reuse, non-standard auth fallbacks, secret handling |

The scripts live in `${CLAUDE_PLUGIN_ROOT}/skills/capturing-ui-evidence/scripts/`; the references call that folder `<scripts>`.

## Related Skills

- [`verifying-ui`](../verifying-ui/SKILL.md) — the judging standard these artifacts
  feed; preloaded by `ui-reviewer`.
- [`reviewing-ui`](../reviewing-ui/SKILL.md) — orchestrates capture plus judgment as one pass.
