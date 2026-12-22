---
title: UI Capture Worker
sidebar_label: ui-capture-worker
sidebar_position: 4
description: Collects UI verification evidence from a running app into the iteration artifact directories, with Playwright CLI for every pair of a web view (a Figma pair with the Figma reference image, a Claude Design pair with the board rendered locally and measured by the same script as the app), or by running the project's XCUITest capture test on the iOS Simulator for a native iOS app.
sources:
  - plugins/tsh-product-engineering/agents/ui-capture-worker.md
  - plugins/tsh-product-engineering/agents/ui-view-checker.md
  - plugins/tsh-product-engineering/skills/reviewing-ui/SKILL.md
  - plugins/tsh-product-engineering/skills/orchestrating-feature-implementation/SKILL.md
sources_hash: "ac4ea1c093dff67980363e4da4483d6200a9ad16ffd8ad2071db58c13b15d7bb"
---

# UI Capture Worker

**Plugin:** [`tsh-product-engineering`](/docs/plugins/tsh-product-engineering/)  
**Mention:** `@tsh-product-engineering:ui-capture-worker`  
**Model:** `haiku` (frontmatter also sets `effort: low`)  
**Tools:** no `tools` list in the frontmatter; `disallowedTools: Write, Edit`  
**Skills preloaded:** [`capturing-ui-evidence`](/docs/plugins/tsh-product-engineering/skills/capturing-ui-evidence)

A mechanical capture worker for the UI verification loop. It collects a full-page screenshot, computed styles and an accessibility snapshot from a running web app, or a screenshot and a view hierarchy per state from a native iOS app's capture test on the iOS Simulator, and prepares the reference side: the Figma image for a Figma pair, the locally rendered board for a Claude Design pair. One run captures every pair of one view. It never judges whether the UI matches the design, never interprets visual correctness and never substitutes code reasoning for captured evidence. The preloaded `capturing-ui-evidence` skill is its capture contract. Use it during UI verification, always before [`ui-reviewer`](/docs/plugins/tsh-product-engineering/agents/ui-reviewer) judges design fidelity.

## Inputs it requires

One run is one view. The delegation must name:

- the **view id**, the path of `ui-views.json` and the `<ui-verification>` directory (`specifications/<task-id>/ui-verification/`),
- the **iteration number** N,
- the pinned inputs: the user-confirmed **exact full dev server URL**, the **secrets file** path (or "none"), the `preflight-browser.mjs` result and the task id,
- when the view's pairs name more than one locale, **how to select a locale**.

It reads the view's `pairs` from `ui-views.json`: each pair carries its viewport, theme, locale, state, `steps` (how to reach the state), `signIn` and `design`. For a Figma view the delegation also carries the **Figma URL** per pair. A missing full URL, view id or views file is a blocker returned immediately, except in a reference-only run (the Figma exports, or a board render into its `expected/` directory), which opens no app page.

For a Claude Design view it also carries the **design server URL** the caller started and the export's **version**; a missing one is a blocker. Each pair's directory, and for Claude Design its board and board URL, come from the `pair-dirs.mjs` script, never composed by the worker. A pair's iteration directory is `<pair-dir>/iteration-<N>/`, and its expected image is `<pair-dir>/expected/expected.png` (Claude Design) or `<pair-dir>/figma-expected.png` (Figma).

## One session for the whole view

It captures every pair of the view, or only the pairs the delegation names, in one run and one browser session named `<worktree>-<view>`, where `<worktree>` is the repository root's folder name with every character outside `[A-Za-z0-9_-]` replaced by `-`, the same name `cleanup-task.mjs` uses to remove the sign-in folder. It opens the session once through the `open-session.mjs` script of `capturing-ui-evidence`, loads the saved sign-in state, `/tmp/<worktree>-<task-id>-auth/<view>.json`, and then, for each pair in turn, resizes to the pair's viewport, sets the pair's theme when it differs from the session's, reaches the state by the pair's `steps` and captures into that pair's iteration directory. It signs in once, with the secrets-file login, when a pair needs it, and saves the state to that file for the pairs after it. On the first run the file does not exist and the load fails with `ENOENT`, the one failed command that is not a blocker: it signs in instead. The orchestrator deletes the state folder when the task closes. It closes the session at the end of the run, also after an abort. When the preflight result names another binary than the `playwright-cli` on PATH, it uses that one.

For a native iOS app the delegation names, in place of the URL, the locale and the session prefix (there is no browser session): the project or workspace path, the scheme, the UI test target, the pinned Simulator device's UDID, the capture test class and the state names to capture, plus, with a Figma URL, the state map naming each state's Figma node, and an appearance or text-size variant when one is pinned. The worker then follows the skill's Simulator capture reference instead of the browser procedure: it runs the capture test, and never writes, edits or skips parts of it.

## Responsibilities and boundaries

- Runs one command per Bash call, with absolute paths and no chaining, shell variables, subshells or loops, because the permission check cannot read them, so the command waits for the user's approval, or is refused in an unattended run (`-p`, CI). It reads files with Read and lists them with Glob.
- Never infers, normalizes or replaces the caller-provided URL, never inspects project config to pick another URL or port, and never launches or switches to another local app or server.
- For a Figma pair it exports or ensures the pair's `figma-expected.png`, the whole full-width frame and never a crop or a component node, in its pair directory through the Figma MCP before browser capture begins, once per pair at scale 1, because `check-pairs.mjs` fails any image whose width is not the pair's viewport. If the Figma MCP is unavailable it reports a blocker. It never opens figma.com in the browser and never saves a browser screenshot as the reference.
- For a Claude Design pair it never starts, stops or switches the design server or the app. EXPECTED comes from the board render, once per pair directory and board version, skipped only when that directory's `expected/version.txt` matches the version the caller gave; ACTUAL is the app driven through its real UI to the board's width and state, then measured, then checked with the evidence script. It measures with the bundled scripts only, never by hand.
- Writes every artifact into the pair's iteration directory with explicit paths, through the CLI's `--filename` or `path` options or the `cli-to-file.mjs` script, never leaving artifacts in `.playwright-cli/` or the working directory. It never modifies UI code, tests or design artifacts.
- Never bypasses, fakes, seeds or injects authentication, even for a trivially circumventable gate, which it flags as a potential security vulnerability in its escalation notes. A genuine login through the app's real sign-in UI is allowed only with the delegated secrets file, `.env` contract or storage-state path. It opens the session with the secrets file and fills each credential field with the variable's name, never its value, and it never reads a credential back, prints a value or snapshots a sign-in form after filling it. On a standard login redirect without prepared variables it derives the exact `TSH_UI_LOGIN_*` names from the live form and returns them.
- Dismisses a cookie or consent banner the way a user would, with its own button, unless the pair's design draws the banner, and records that it did.
- Targets a list row, card or tab by its text in the click itself, never by a ref taken before the page changed, and confirms the intended one changed.
- Runs `check-pairs.mjs` last, after every pair is captured, and returns its output lines as they are. A pair it reports as failing, an image missing or an expected image whose width is not the viewport, is a capture failure it retries once and then reports. An actual image wider than the viewport is a fact printed for the judges, not a failure.
- Escalates every blocker to the caller immediately (missing URL, unreachable page, login redirect, unexpected content, missing target component, failed command, except the first `state-load` above). It never stops silently and never asks the user directly.
- Never runs `git clean`, `git reset`, `git stash`, `git restore` or `git checkout -- <path>`.

## What it returns

One line per pair as `check-pairs.mjs` printed it, then the blockers and escalation notes ("no blockers" when there are none). It adds, in at most a few lines, what the caller needs to confirm the capture:

- the exact full URL used, and the locale, language and text direction actually captured, and how it was selected,
- the authentication mechanism used, when a page required one, and the exact derived `TSH_UI_LOGIN_*` variable names, in form order, when auth blocks capture on a standard credential screen,
- whether a cookie banner was dismissed, and how,
- the elements each pair's `computed-styles.json` measured, named, so the caller can confirm they cover what is under verification; for a Claude Design pair the measurement summary line and the evidence check result,
- the Figma references reused, exported now or blocked, and the board renders done now or reused,
- the named session used and the relevant failing exit codes, if any,
- any security-vulnerability flag.

For a native iOS app it returns instead the `xcodebuild` exit code, the states captured and any missing, the device and runtime, the variant and that the device was reset, and where the result bundle was left, plus any blocker.

## Used by

- [`ui-view-checker`](/docs/plugins/tsh-product-engineering/agents/ui-view-checker) delegates the capture of every pair of its view to it in each pass of its loop.
- [`reviewing-ui`](/docs/plugins/tsh-product-engineering/skills/reviewing-ui) delegates the capture half of each verification pass to it, with one delegation for the whole view.
- [`orchestrating-feature-implementation`](/docs/plugins/tsh-product-engineering/skills/orchestrating-feature-implementation) delegates it, through `reviewing-ui`, when nested agents are unavailable and the orchestrator runs a view's loop itself.

## Source

[`plugins/tsh-product-engineering/agents/ui-capture-worker.md`](https://github.com/TheSoftwareHouse/agentic-collections/blob/main/plugins/tsh-product-engineering/agents/ui-capture-worker.md)
