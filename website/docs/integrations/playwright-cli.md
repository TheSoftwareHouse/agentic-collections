---
title: Playwright CLI
sidebar_label: Playwright CLI
sidebar_position: 7
description: The Playwright CLI is a command-line tool, not an MCP server — what installing and using it involves, and which workflows capture UI evidence or explore pages with it.
sources:
  - plugins/tsh-product-engineering/README.md
  - plugins/tsh-product-engineering/skills/capturing-ui-evidence/SKILL.md
  - plugins/tsh-product-engineering/skills/capturing-ui-evidence/references/playwright-cli-commands.md
  - plugins/tsh-product-engineering/skills/reviewing-ui/SKILL.md
  - plugins/tsh-product-engineering/skills/orchestrating-feature-implementation/references/ui-verification-gate.md
  - plugins/tsh-product-engineering/agents/ui-capture-worker.md
  - plugins/tsh-product-engineering/agents/ui-engineer.md
  - plugins/tsh-product-engineering/agents/feature-verifier.md
  - plugins/tsh-product-testing/README.md
  - plugins/tsh-product-testing/agents/e2e-engineer.md
  - plugins/tsh-product-testing/skills/writing-playwright-e2e-tests/SKILL.md
  - plugins/tsh-product-testing/skills/writing-playwright-e2e-tests/references/playwright-cli-exploration.md
sources_hash: "d44be29ad6c2ae818304c8b7d721101bc7bbe3a6bac69613dde1b7d65cfdf2ab"
---

# Playwright CLI

All browser evidence in the TSH plugins runs on the
[Playwright CLI](https://www.npmjs.com/package/@playwright/cli). It is a command-line
tool you install, not an MCP server, and no plugin bundles it.

Its output is files on disk, so only paths and measured values enter the model's
context. That is why it replaced the Playwright MCP server that `tsh-product-engineering`
bundled through 0.6.0, and it means one browser tool across `tsh-product-engineering`
and `tsh-product-testing`, with none of its output spending MCP tool context.

## Install

Have `playwright-cli` on the machine. Node.js is required either way.

```shell
npm install -g @playwright/cli@latest
```

Alternatively, use a project-local install reached through `npx playwright cli` (the
`playwright` package's `cli` subcommand). This is the form the
[Playwright CLI README](https://github.com/microsoft/playwright-cli#readme) documents and the
one both `tsh-product-engineering` and `tsh-product-testing` use. Never use
`npx playwright-cli`, which fetches a deprecated package.

You do not have to remember this. Before the first capture or exploration, the
workflow runs `playwright-cli --version`, with an `npx` fallback, and when neither
answers it asks whether to install the CLI for you or wait while you do it yourself.
An agent that cannot ask reports the missing prerequisite instead, and never guesses
locators blind.

## What uses it

| Component | What it does with the CLI |
| :-- | :-- |
| [`ui-capture-worker`](/docs/plugins/tsh-product-engineering/agents/ui-capture-worker) and its contract [`capturing-ui-evidence`](/docs/plugins/tsh-product-engineering/skills/capturing-ui-evidence) | Collect the ACTUAL artifacts for UI verification, and render a Claude Design board locally for its EXPECTED side |
| [`reviewing-ui`](/docs/plugins/tsh-product-engineering/skills/reviewing-ui) and [`orchestrating-feature-implementation`](/docs/plugins/tsh-product-engineering/skills/orchestrating-feature-implementation) | Check the CLI is available before a capture or the UI verification gate runs |
| [`ui-engineer`](/docs/plugins/tsh-product-engineering/agents/ui-engineer) | Standalone screenshot checks of its own implementation |
| [`feature-verifier`](/docs/plugins/tsh-product-engineering/agents/feature-verifier) | Browser walkthroughs, with per-step screenshots as evidence |
| [`e2e-engineer`](/docs/plugins/tsh-product-testing/agents/e2e-engineer) and [`writing-playwright-e2e-tests`](/docs/plugins/tsh-product-testing/skills/writing-playwright-e2e-tests) | Explore the live page to confirm a locator before it is committed to a test |

## How UI evidence is captured

`capturing-ui-evidence` is the mechanical capture contract. It drives the CLI against
the dev server URL you confirmed once, and writes three artifacts into the iteration
directory under `specifications/<task-id>/ui-verification/`:

- `actual.png`, a full-page screenshot,
- `computed-styles.json`, the computed styles of the measured elements,
- `a11y-snapshot.yml`, the accessibility snapshot.

When a Figma URL is supplied, the shared reference image is exported through the
[Figma](/docs/integrations/figma) server, never through the browser. For a Claude Design
board the CLI renders the board locally and the same bundled script measures the board
and the app, so the artifacts are `actual.png`, `inventory.json`, `a11y-snapshot.yml`
and `diff.json`. Capture only
collects evidence; judging it is the `ui-reviewer` agent's job.

The procedure uses a named session (`open -s <name>`, where the name derives from a
session prefix that starts with the working tree's folder name, because sessions are
machine-wide), `resize` to the design width,
`goto` the full URL, `run-code` to stabilize the render and take the screenshot,
`snapshot` and `eval` for the other two artifacts, and `close` at the end. Each
command is its own Bash call with literal absolute paths, with no shell variables and
no chained commands, because the permission check refuses those. The one exception
is a login from `.env`: loading the file and filling the form run as one call the user
approves once. Its output is discarded so no value is echoed, it deletes the snapshot
files it writes, and the filled form is never snapshotted. A session writes its
`.playwright-cli/` scratch directory into the folder its `open` ran in, so `open` runs
from the repository root and every later command of the session, the login included,
runs from that same folder. `open` does not git-ignore that directory, only
`playwright-cli install` adds it to `.gitignore`, so it is never committed.
Authentication reuses the project's own login
path, and a login is never bypassed or faked.

## How E2E exploration uses it

For `tsh-product-testing`, `snapshot` returns the accessibility tree that `getByRole`
resolves against. So it is how a locator gets confirmed before it goes into a test,
and a candidate locator string can be executed against the live page. A test that
drives no browser, such as a pure API scenario, has no locators to confirm.

If the dev server is unreachable, confirmation may be skipped, and the report must
name that.

## Before you run a capture

Have the target app running, and know its exact full dev server URL. The workflow
asks you to confirm the URL once and pins it for the whole loop.
