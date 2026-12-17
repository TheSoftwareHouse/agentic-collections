---
title: E2E Engineer
sidebar_label: e2e-engineer
sidebar_position: 1
description: Writes, debugs and stabilises end-to-end tests on e2e.com for web, iOS and Android from acceptance criteria or a plan task, with agent steps that replay from the committed cache, and proves the suite with 3 consecutive `--strict-cache` runs with no model.
sources:
  - plugins/tsh-product-testing/agents/e2e-engineer.md
sources_hash: "21de198a293b3602d3d479b3c4474db981f859835e0076abfd2d05e7b2e74c79"
---

# E2E Engineer

**Plugin:** [`tsh-product-testing`](/docs/plugins/tsh-product-testing/)  
**Mention:** `@tsh-product-testing:e2e-engineer`  
**Model:** `sonnet`  
**Tools:** none set in frontmatter (the agent has no `tools` field)  
**Skills:** [`writing-e2e-com-tests`](/docs/plugins/tsh-product-testing/skills/writing-e2e-com-tests)  
**Used by:** no skill or agent in `plugins/` delegates to it. Its description targets delegated E2E test tasks, and suites that are failing, flaky or keep calling the model

Writes, debugs and stabilises end-to-end tests on e2e.com for web, iOS and Android from acceptance criteria or a plan task. It maps criteria to scenarios, drives the UI with agent steps that replay from the committed cache, and proves the suite with 3 consecutive `--strict-cache` runs with no model before reporting. In a repository whose suite uses another runner, it follows that runner's conventions. It would rather report a real bug than deliver a green suite. It writes and fixes **test** code and does not fix the application under test.

## Responsibilities

| Area | What the agent does |
| :-- | :-- |
| **Inputs** | Expects a plan file path and task IDs, a ticket, or the acceptance criteria directly. For a plan it reads the Technical Context first. For a multilingual app the delegation should pin the language version under test; when nothing does, the agent derives it from the plan, the config or existing tests and states the choice in the report |
| **Written test cases** | When the project's written test cases hold `e2e` cases for the story, it takes them as the scenarios, one test per case with its ID in the test name, instead of mapping the criteria again |
| **Jira issue key** | Given only an issue key, it fetches the issue with the Atlassian MCP tools from [`tsh-core`](/docs/plugins/tsh-core/) and takes the acceptance criteria from there, reading linked issues when the criteria reference them. If the issue has no acceptance criteria it says so instead of inferring them from the summary |
| **Coverage** | If it cannot determine which behaviours to cover, it says so and writes nothing rather than inventing scenarios |
| **Conventions** | Reads `e2e.config.ts`, existing tests, fixtures, page objects, the `test:e2e` script and the installed `e2e` version first, and e2e.com's own skill for that version (`npx e2e guide`). Existing patterns outrank any default |
| **Flow walk** | Walks the flow in the running app with the `e2e mcp` session when the project registers it, or by running one test. A URL or device it is given is pinned: it never switches ports, devices or servers |
| **Implementation** | Writes the tests under the skill's rules: UI through `agent.act`, run-unique values as `unique()` params, checks with `expect` at the end, no `agent.assert`, `agent.waitFor` or `agent.extract`, data in fixtures |
| **Loop and done gate** | Runs under the bounded loop of 5 iterations per test and 15 per suite, then passes the done gate: 3 consecutive passes with retries off. On e2e.com, 3 strict runs with no model (keys blanked, Claude Code signed out through an empty `CLAUDE_CONFIG_DIR`, `E2E_CACHE_DIR` unset, every step `self-finalized` in `report.json`), after stopping a dev server or Metro when the target sets `app.command` (or asking the user to, when they started it); each mobile gate run is its own command with a 600000 ms timeout. It copies the last `Cache` line into the report. Any `missed` or `handed off` step, or an `AI` line in the summary, means the gate is not passed |
| **CI readiness** | `.e2e/cache/` un-ignored, its diff read and ready to commit, no `.only`, and the CI job as the skill describes. A platform that does not pass the gate stays out of the required checks, and the agent reports why |
| **Plan bookkeeping** | When working from a `*.plan.md`, checks the boxes for its delegated scope only and never edits the text of a Definition of Done or acceptance criterion |
| **Working style** | Works non-interactively: makes reasonable decisions, documents them in the test file or the report, and asks only when a behaviour is genuinely ambiguous |

For e2e.com API detail it uses `npx e2e guide <topic>`, which matches the installed version. It uses `context7` with the library ID `/e2e-inc/e2e` only as a fallback. Where a Figma MCP is connected and a design is referenced, it reads the intended labels and flow and does not judge visual styling.

## Boundaries

- **Never modify application code.** A test that fails because the application is broken is a finding: it calls `test.fixme('BUG: …')` and is reported with reproduction steps.
- **Never weaken a check or loosen a goal to go green.** If the app contradicts the acceptance criterion, the criterion wins and the bug gets reported.
- **Never add e2e.com to a project, or migrate a suite to it, on its own.** In a project whose suite runs on another runner, it writes the tests in that runner, and on Playwright it also follows the skill's Playwright reference. A project with no E2E suite gets e2e.com only when the delegation says so; otherwise the agent reports that decision as a blocker.
- **Never mock the application's own API.** Only genuinely external third-party boundaries may be mocked, and each goes in the coverage table.
- **Never bypass, fake, seed or inject authentication state.** It signs in through the real flow with `credentials` read from environment variables; reusing a session that a `test.setup` saved after that sign-in is fine. Without credentials it stops and reports which login is blocking it, and it keeps credential values out of reports, test files, the cache and tool output.
- **No dead code.** No fixtures, page objects or helpers for tests outside the scope.
- **Pre-existing uncommitted changes are outside its scope.** It never runs `git clean`, `git reset`, `git stash`, `git restore` or `git checkout -- <path>`.

## What it returns

The skill's `E2E Test Summary`, with the `Runner`, `Language pinned by` and `Strict-cache run` lines filled with real values and a `Consecutive passes (--retries 0)` count per file:

| Section | Content |
| :-- | :-- |
| **Coverage** | A table of criterion, test and status, and a `Coverage: X/Y` line naming anything uncovered |
| **Results** | Per file: pass, fail, flaky and consecutive passes with retries off |
| **Issues** | `BUG` entries that became `test.fixme` and need an application fix, `FLAKY` entries with what was tried, `NOT REPLAYED` entries naming the step and its reason from `report.json`, and `BLOCKED` entries for what only an app or environment change can fix |
| **Files** | New and modified test files |

The agent reports what happened: it states why a test was marked `fixme`, that an iteration limit was hit, which step still misses the cache, and when stability is unproven.

## Requirements

- [`tsh-core`](/docs/plugins/tsh-core/), for the Atlassian MCP tools used to read acceptance criteria from an issue key, and for `/tsh-core:writing-technical-documents`, which the plugin README names for reports written for people outside the team. Without it, supply acceptance criteria directly instead of by issue key.
- e2e.com in the project. The agent does not add it by itself; the [plugin overview](/docs/plugins/tsh-product-testing/) describes the prerequisite.

## Source

[`plugins/tsh-product-testing/agents/e2e-engineer.md`](https://github.com/TheSoftwareHouse/agentic-collections/blob/main/plugins/tsh-product-testing/agents/e2e-engineer.md)
