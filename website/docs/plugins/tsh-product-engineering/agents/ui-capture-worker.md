---
title: UI Capture Worker
sidebar_label: ui-capture-worker
sidebar_position: 4
description: Collects UI verification evidence from a running app into the iteration artifact directory, with Playwright CLI for a web app (for a Figma item with the shared Figma reference image, for a Claude Design item with the board rendered locally and measured by the same script as the app) or by running the project's XCUITest capture test on the iOS Simulator for a native iOS app.
sources:
  - plugins/tsh-product-engineering/agents/ui-capture-worker.md
sources_hash: "56743f1f5dacf774a731f25fde24b9fdd5158747bbafa702368e0034bc852d6f"
---

# UI Capture Worker

**Plugin:** [`tsh-product-engineering`](/docs/plugins/tsh-product-engineering/)  
**Mention:** `@tsh-product-engineering:ui-capture-worker`  
**Model:** `haiku` (frontmatter also sets `effort: low`)  
**Tools:** no `tools` list in the frontmatter; `disallowedTools: Write, Edit`  
**Skills preloaded:** [`capturing-ui-evidence`](/docs/plugins/tsh-product-engineering/skills/capturing-ui-evidence)

A mechanical capture worker for the UI verification loop. It collects a full-page screenshot, computed styles and an accessibility snapshot from a running web app, or a screenshot and a view hierarchy per state from a native iOS app's capture test on the iOS Simulator, and prepares the reference side: the shared Figma image for a Figma item, the locally rendered board for a Claude Design item. It never judges whether the UI matches the design, never interprets visual correctness and never substitutes code reasoning for captured evidence. The preloaded `capturing-ui-evidence` skill is its capture contract. Use it during UI verification, always before [`ui-reviewer`](/docs/plugins/tsh-product-engineering/agents/ui-reviewer) judges design fidelity.

## Inputs it requires

The delegation must name:

- the user-confirmed **exact full URL** for this pass. Without it the worker returns a blocker immediately, except in a reference-only run (the Figma export, or a board render into its `expected/` directory), which opens no app page,
- the pinned **locale, language and text direction**, with how to select them when the app supports more than one,
- the **iteration artifact directory** `specifications/<task-id>/ui-verification/iteration-<N>/`,
- the **shared verification root** with the `figma-expected.png` path,
- the **session prefix** `<worktree>-<item>`, which a Figma item uses as its session name.

It may also carry a Figma URL or node link, and prepared auth inputs: a repo-root `.env` contract or an already-authenticated storage-state path.

For a Claude Design item the delegation carries instead of the Figma URL and `figma-expected.png` path: the board name and width, the board URL on the design server the caller started, the state steps that reach the state the board shows, whether sign-in is needed, the board's `expected/` directory, the `iteration-<N>/` directory and the export's version. From the session prefix it opens `<prefix>-<board>` and `<prefix>-<board>-exp`. A missing board URL, name or width is a blocker too.

For a native iOS app the delegation names, in place of the URL, the locale and the session prefix (there is no browser session): the project or workspace path, the scheme, the UI test target, the pinned Simulator device's UDID, the capture test class and the state names to capture, plus, with a Figma URL, the state map naming each state's Figma node, and an appearance or text-size variant when one is pinned. The worker then follows the skill's Simulator capture reference instead of the browser procedure: it runs the capture test, and never writes, edits or skips parts of it.

## Responsibilities and boundaries

- Runs one command per Bash call, with literal absolute paths: no shell variables, no `$(…)`, no `&&`, `;` or pipes, whatever the design source. The permission check refuses them, and a refused command means no capture at all. The single exception is the `.env` login: loading `.env` and filling the form run as one Bash call that the user approves once. Its output is discarded so no value is echoed, and it deletes the snapshot files it writes; the filled form is never snapshotted, and `.playwright-cli/` is never committed.
- Never infers, normalizes or replaces the caller-provided URL, never inspects project config to pick another URL or port, and never launches or switches to another local app or server.
- When a Figma URL and shared root are provided, exports or ensures the shared `figma-expected.png` through the Figma MCP before browser capture begins, so auth or page blockers cannot prevent EXPECTED preparation. If the Figma MCP is unavailable it reports a blocker. It never opens figma.com in the browser and never saves a browser screenshot as the reference.
- For a Claude Design item it never starts, stops or switches the design server or the app. EXPECTED comes from the board render, once per board version, skipped only when `expected/version.txt` matches the version the caller gave; ACTUAL is the app driven through its real UI to the board's width and state, then measured, then checked with the evidence script. It measures with the bundled scripts only, never by hand.
- Writes every artifact into the caller-provided iteration directory with explicit paths, never leaving artifacts in `.playwright-cli/` or the working directory. It never modifies UI code, tests or design artifacts.
- Never bypasses, fakes, seeds or injects authentication, even for a trivially circumventable gate, which it flags as a potential security vulnerability in its escalation notes. A genuine login through the app's real sign-in UI is allowed only with the delegated `.env` contract or storage-state path. On a standard login redirect without prepared variables it derives the exact `TSH_UI_LOGIN_*` names from the live form and returns them, and on a rerun it reloads `.env` in that one login call. Credential values are never printed, and a sign-in form is never snapshotted after it was filled.
- Escalates every blocker to the caller immediately (missing URL, unreachable page, login redirect, unexpected content, missing target component, failed command). It never stops silently and never asks the user directly.
- Never runs `git clean`, `git reset`, `git stash`, `git restore` or `git checkout -- <path>`.

## What it returns

A structured capture summary containing:

- the exact full URL used, or for a native iOS app the project, scheme, device and runtime, the capture test run with its exit code, and each state captured or missing,
- the locale, language and text direction actually captured, and how it was selected,
- the authentication mechanism used, when the page required one (documented recipe, existing E2E setup, existing `.env` variables, seeded account, or the derived `TSH_UI_LOGIN_*` fallback),
- the elements `computed-styles.json` measured, named, so the caller can confirm they cover what is under verification, for a web app,
- the iteration artifact directory path,
- the shared Figma reference path and status (reused, exported now, or blocked), for a Figma item,
- for a Claude Design item: the board name and width, both URLs, the state steps performed and their result, whether a sign-in was used, whether EXPECTED was rendered now or reused, the measurement summary line and the evidence check result,
- the files written, with confirmation that each exists at its explicit path,
- for a web app, the named session used and the exit codes for open, goto, screenshot, snapshot, eval and cleanup,
- blocker or escalation notes, including any security-vulnerability flag,
- the exact derived `TSH_UI_LOGIN_*` variable names, in form order, when auth blocks capture on a standard credential screen.

## Used by

- [`orchestrating-feature-implementation`](/docs/plugins/tsh-product-engineering/skills/orchestrating-feature-implementation) delegates capture to it per gate iteration, and also a background export of `figma-expected.png`, or a background render of each Claude Design board, while implementation is still running.
- [`reviewing-ui`](/docs/plugins/tsh-product-engineering/skills/reviewing-ui) delegates the capture half of each verification pass to it.

## Source

[`plugins/tsh-product-engineering/agents/ui-capture-worker.md`](https://github.com/TheSoftwareHouse/agentic-collections/blob/main/plugins/tsh-product-engineering/agents/ui-capture-worker.md)
