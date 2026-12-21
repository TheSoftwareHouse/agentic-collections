---
title: TSH Product Testing
sidebar_label: Overview
sidebar_position: 1
description: Quality assurance plugin from The Software House, covering test cases written from acceptance criteria with a test level for each, e2e.com end-to-end tests for web, iOS and Android, exploratory testing, WCAG 2.1 AA accessibility audits, and defect reports filed in Jira only after a yes.
sources:
  - plugins/tsh-product-testing/.claude-plugin/plugin.json
  - plugins/tsh-product-testing/README.md
  - plugins/tsh-product-testing/skills/reporting-defects/SKILL.md
  - plugins/tsh-product-testing/skills/writing-test-cases/SKILL.md
  - plugins/tsh-product-engineering/skills/capturing-ui-evidence/SKILL.md
sources_hash: "95ed2debdc6a1214c17c8568cd598026195ff10cde6ba4e5899837fd27a7bff3"
---

import PluginComponents from '@site/src/components/PluginComponents';

# TSH Product Testing

Quality assurance: test cases written from acceptance criteria with a test level for each; [e2e.com](https://e2e.com/docs) end-to-end tests for web, iOS and Android, each done only after 3 consecutive strict-cache runs with no model; exploratory testing whose findings are reproduced before they are called bugs; WCAG 2.1 AA accessibility audits that report the success criterion behind every finding; and defect reports that quote the acceptance criterion they break and are filed in Jira only after a yes. The plugin covers QA, meaning does the software work and can everyone use it.

## Who installs it and where

`tsh-product-testing` is a **discipline** plugin. Install it at **user** scope so it follows you across projects, because your job does not change from repo to repo. The install commands and the scope prompt are on the [installation page](/docs/getting-started/installation), which renders the repository README. The marketplace entry is `tsh-product-testing@tsh-agentic-collections`.

## What it ships

<PluginComponents plugin="tsh-product-testing" />

The E2E and exploration skills are [`writing-e2e-com-tests`](/docs/plugins/tsh-product-testing/skills/writing-e2e-com-tests) and [`exploring-apps-with-e2e-com`](/docs/plugins/tsh-product-testing/skills/exploring-apps-with-e2e-com). Skills are invoked as `/tsh-product-testing:<skill>` and the agent as `@tsh-product-testing:e2e-engineer`.

Say "e2e" or describe the user's flow: "Write e2e tests for the orders module" loads `writing-e2e-com-tests`, while "Write tests for the orders module" may not: Claude can read the code first and write unit or component tests without asking. To have Claude ask which kind of tests is meant, add this line to the project's `CLAUDE.md`:

```markdown
When someone asks for tests without saying which kind, ask first: unit, integration or end-to-end (e2e). Write nothing before the answer.
```

## Conventions the plugin holds to

- **A failing test is either a wrong test or a real bug**, and deciding which is the work. Nothing here weakens a check or loosens a goal to reach green: an application defect becomes a reported bug and a `test.fixme('BUG: …')` call in the test.
- **One green run is not evidence.** A test is done after 3 consecutive passes with retries off; on e2e.com, 3 `--strict-cache` runs with Claude Code signed out, in which every agent step replays and no model is called.
- **CI is deterministic.** It runs `--strict-cache` with retries off and no model credentials in the job, so a test never heals, retries or asks a model there. Tests use `expect`, never `agent.assert`, `agent.waitFor` or `agent.extract`, and fixes are re-recorded locally.
- **The same runner-neutral rules in every runner**: criteria mapped to scenarios, a pinned language, honest bug reporting, credentials as handles, no mocks of the app's own API, no auth bypass, and 3 consecutive passes with retries off.
- **An explorer's finding is a lead, not a bug**, until a repro test or a manual reproduction confirms it.
- **Every accessibility finding names its WCAG success criterion**, so it can be prioritized and verified rather than argued about.
- **The project's existing test conventions outrank these defaults.** Every skill starts by establishing them, and a project's own defect template and severity scale outrank `reporting-defects`' defaults. A repository whose suite already runs on another runner (Playwright, Cypress, Maestro or Detox) keeps it: the e2e.com skill writes tests in that runner and never migrates a suite unasked. On Playwright it also loads TSH's Playwright rules: locator priority, Page Objects, waiting and parallel-safe data.
- **A test case says what it checks and at which level.** Every case cites its acceptance criterion and sits at the lowest level that shows the behaviour, so developers automate most of them and a tester runs only the manual ones; a criterion with no case says why.
- **A defect report holds only what was observed.** Expected is quoted from its criterion, Actual is copied, and nothing goes to Jira without a yes for that report.
- **Never bypass authentication.** Real sign-in with environment-supplied credentials is fine; seeding or faking session state is not.

## Auditing versus building accessibility

Accessibility is split by outcome. [`auditing-accessibility`](/docs/plugins/tsh-product-testing/skills/auditing-accessibility) lives here and reports violations in an existing page, component or flow. Implementing accessible components belongs to [`ensuring-accessibility`](/docs/plugins/tsh-stack-frontend/skills/ensuring-accessibility) in [`tsh-stack-frontend`](/docs/plugins/tsh-stack-frontend/), the stack plugin that installs with the repo.

Verifying that implemented UI matches its design is a separate concern and does not live in this plugin. According to the plugin README, that work belongs with product engineering, alongside the implementation loop it feeds.

## Prerequisites and dependencies

- **e2e.com in the project.** The skills write tests for [e2e.com](https://e2e.com/docs), an open-source TypeScript runner whose `agent.act` steps run on a model the first time and replay from a committed cache after that. A project with no E2E suite gets it through `npx e2e init`, which the skill proposes and runs only with your agreement, because it edits `package.json`, `.gitignore` and `.mcp.json`. The skills were checked against `e2e` 0.26.1, `@e2e-dev/web` 0.17.2, `@e2e-dev/mobile` 0.13.1 and `@e2e-dev/acp` 0.1.5, and stop below `e2e` 0.26.
- **A model for agent steps, on developer machines only.** A Claude Code login through `@e2e-dev/acp`, on the developer's subscription. CI needs no model and no API key: it replays the committed recordings with `--strict-cache`, and a step that does not replay fails the job.
- **Mobile tools.** Mobile tests need Xcode with a simulator runtime, or the Android SDK with an emulator; `npx e2e doctor` checks both. Mobile replays without a model only once the app is ready for it, as the skill's mobile reference describes. Mobile is not proven yet: keep each platform out of the required checks until it passes the done gate in your project.
- **MCP servers.** The plugin ships no `.mcp.json` and no `hooks/hooks.json`. e2e.com's own `e2e mcp` server, which gives the agent a live session on the app, is registered per project by `npx e2e init`.
- **e2e.com's own skill.** The skills here hold only TSH's rules. The framework (config, locators, the `agent.*` API, the cache, the CLI, mobile setup) comes from e2e.com's own skill, which ships in the `e2e` package for the installed version: `npx e2e guide` prints it. Nothing extra to install. The skill runs `e2e init` with `--skills none`, because a copy in `.claude/skills/e2e/` would compete with TSH's skill for every e2e request. The fallback is `context7`, which [`tsh-core`](/docs/plugins/tsh-core/) bundles, under the library ID `/e2e-inc/e2e`.
- **`tsh-core`.** `e2e-engineer` and [`writing-test-cases`](/docs/plugins/tsh-product-testing/skills/writing-test-cases) read acceptance criteria from a Jira issue key, and [`reporting-defects`](/docs/plugins/tsh-product-testing/skills/reporting-defects) searches Jira for duplicates and files a Bug after a yes, using the Atlassian MCP tools that `tsh-core` bundles; reports written for people outside the team go through `/tsh-core:writing-technical-documents`. Without `tsh-core`, supply acceptance criteria directly instead of by issue key, and paste a defect report into the tracker by hand.
- **`tsh-product-management` (optional).** With it installed, [`writing-test-cases`](/docs/plugins/tsh-product-testing/skills/writing-test-cases) hands its writes in a project knowledge base to [`writing-project-knowledge`](/docs/plugins/tsh-product-management/skills/writing-project-knowledge), which puts them on a branch for the space's owner to review. Without it, the skill writes in the working tree and leaves committing to the person.

## Changelog

Release notes are on the [changelog page](/docs/changelog/tsh-product-testing).
