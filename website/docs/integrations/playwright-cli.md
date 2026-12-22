---
title: Playwright CLI
sidebar_label: Playwright CLI
sidebar_position: 7
description: The Playwright CLI is a command-line tool, not an MCP server — what installing and using it involves, and which UI verification workflows capture evidence with it.
sources:
  - plugins/tsh-product-engineering/README.md
  - plugins/tsh-product-engineering/skills/capturing-ui-evidence/SKILL.md
  - plugins/tsh-product-engineering/skills/capturing-ui-evidence/references/authenticated-capture.md
  - plugins/tsh-product-engineering/skills/capturing-ui-evidence/references/playwright-cli-commands.md
  - plugins/tsh-product-engineering/skills/reviewing-ui/SKILL.md
  - plugins/tsh-product-engineering/skills/orchestrating-feature-implementation/references/ui-verification-gate.md
  - plugins/tsh-product-engineering/agents/ui-capture-worker.md
  - plugins/tsh-product-engineering/agents/ui-engineer.md
  - plugins/tsh-product-engineering/agents/feature-verifier.md
  - plugins/tsh-product-testing/README.md
sources_hash: "c644b4331c100806c10790e20c64056b3fa1860fd2947b4ad33d50fe6d4f4c92"
---

# Playwright CLI

All browser evidence in `tsh-product-engineering` runs on the
[Playwright CLI](https://www.npmjs.com/package/@playwright/cli). It is a command-line
tool you install, not an MCP server, and no plugin bundles it.

Its output is files on disk, so only paths and measured values enter the model's
context. That is why it replaced the Playwright MCP server that `tsh-product-engineering`
bundled through 0.6.0, and none of its output spends MCP tool context.
`tsh-product-testing` writes new E2E suites on
[e2e.com](https://e2e.com/docs) instead (see the [plugin overview](/docs/plugins/tsh-product-testing/)), and uses
the CLI only to check locators when it adds tests to a suite that already runs on
Playwright.

## Install

Have `playwright-cli` on the machine. Node.js is required either way.

```shell
npm install -g @playwright/cli@latest
```

Alternatively, use a project-local install reached through `npx playwright cli` (the
`playwright` package's `cli` subcommand). This is the form the
[Playwright CLI README](https://github.com/microsoft/playwright-cli#readme) documents and the
one `tsh-product-engineering` uses. Never use
`npx playwright-cli`, which fetches a deprecated package.

UI verification needs version **0.1.26 or newer**. It is the lowest version every check
of the preflight script passes on, and the only one it was tested on. You do not have
to remember this. Once per task, before the first browser delegation, the workflow runs
the preflight script `preflight-browser.mjs`. It prints one line per check: the CLI
version, each command the flow uses, a masked sign-in on a local login page, the colour
scheme (light, then a switch to dark that must read back as dark) and a short recording. When the CLI is missing or too old, the workflow asks
whether to install it for you or wait while you do it yourself. Any failed check
reaches you before an agent starts, because a subagent cannot ask. A locator check in an
existing Playwright suite runs `playwright-cli --version` first, with an `npx` fallback,
and asks the same way. An agent that cannot ask reports the missing prerequisite instead,
and never guesses locators blind.

## What uses it

| Component | What it does with the CLI |
| :-- | :-- |
| [`ui-capture-worker`](/docs/plugins/tsh-product-engineering/agents/ui-capture-worker) and its contract [`capturing-ui-evidence`](/docs/plugins/tsh-product-engineering/skills/capturing-ui-evidence) | Collect the ACTUAL artifacts for UI verification of a web app, and render a Claude Design board locally for its EXPECTED side |
| [`reviewing-ui`](/docs/plugins/tsh-product-engineering/skills/reviewing-ui) and [`orchestrating-feature-implementation`](/docs/plugins/tsh-product-engineering/skills/orchestrating-feature-implementation) | Run the preflight before a capture or the UI verification gate runs |
| [`ui-engineer`](/docs/plugins/tsh-product-engineering/agents/ui-engineer) | Light self-check screenshots of its own implementation, saved under the plan's `self-check/` folder and removed when the task closes |
| [`feature-verifier`](/docs/plugins/tsh-product-engineering/agents/feature-verifier) | Browser walkthroughs, with per-step screenshots as evidence and a recording of the scenarios tagged for video |

A native iOS app is captured and verified without it: the UI verification gate runs the project's XCUITest capture test on the iOS Simulator, and `feature-verifier` runs UI tests and `xcrun simctl` there.

## How UI evidence is captured

`capturing-ui-evidence` is the mechanical capture contract. It drives the CLI against
the dev server URL you confirmed once, and writes three artifacts into each pair's
iteration directory under `specifications/<task-id>/ui-verification/`:

- `actual.png`, a full-page screenshot,
- `computed-styles.json`, the computed styles of the measured elements,
- `a11y-snapshot.yml`, the accessibility snapshot.

When a Figma URL is supplied, it names a full-width frame drawn at the pair's viewport, and the shared reference image is exported through the
[Figma](/docs/integrations/figma) server, never through the browser. For a Claude Design
board the CLI renders the board locally and the same bundled script measures the board
and the app, so the artifacts are `actual.png`, `inventory.json`, `a11y-snapshot.yml`
and `diff.json`. Capture only
collects evidence; judging it is the job of `ui-reviewer` on the measurements and
`ui-visual-reviewer` on the images.

The procedure uses one named session per view (the name is `<worktree>-<view>`, where
the worktree is the repository root's folder name, because sessions are machine-wide),
opened through the `open-session.mjs` script. Then `resize` to the pair's viewport,
`goto` the full URL, `run-code` to stabilize the render and take the full-page
screenshot, `snapshot` and `eval` for the other two artifacts, and `close` at the end.
Each command is its own Bash call with literal absolute paths, with no shell variables
and no chained commands, because the permission check cannot read them: the command then waits for your approval, or is refused in an unattended run (`-p`, CI).

Sign-in uses a secrets file. The session opens with the file in its environment, and
the agent fills each credential field by the variable's name, never its value. The
tool looks the value up itself and shows only the name in its output, so no value is
typed, read back or printed. The script refuses a secrets file that git tracks, and
credentials never travel through the chat. Authentication reuses the project's own
login path, and a login is never bypassed or faked. The saved sign-in state sits in `/tmp/<worktree>-<task-id>-auth/<view>.json`, one folder per task, and `cleanup-task.mjs` deletes it when the task closes. The first `state-load` of a file that does not exist yet fails with `ENOENT`; that is expected, and the worker signs in. Agents never print the sign-in request's body (`request`, `request-body`, `response-body`), which would show the password.

A session writes its `.playwright-cli/` scratch directory into the folder its `open`
ran in, so `open` runs from the repository root and every later command of the session
runs from that same folder. `open` does not git-ignore that directory, only
`playwright-cli install` adds it to `.gitignore`, and its files can hold what the page
showed, so it is never committed.

## Before you run a capture

Have the target app running, and know its exact full dev server URL. The workflow
asks you to confirm the URL once and pins it for the whole loop.
