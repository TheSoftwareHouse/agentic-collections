# TSH Product Testing

Quality assurance: test cases written from acceptance criteria with a test level for
each; [e2e.com](https://e2e.com/docs) end-to-end tests for web, iOS and Android, each
done only after 3 consecutive strict-cache runs with no model; exploratory testing whose
findings are reproduced before they are called bugs; WCAG 2.1 AA accessibility audits
that report the success criterion behind every finding; and defect reports that quote
the acceptance criterion they break and are filed in Jira only after a yes.

## Install

```shell
/plugin marketplace add TheSoftwareHouse/agentic-collections
/plugin install tsh-product-testing@tsh-agentic-collections
```

## What's in it

### Skills

| Skill | Use for |
| :-- | :-- |
| `writing-test-cases` | Test cases from a story's acceptance criteria — each citing its criterion (`PROJ-123#2`), positive, negative or boundary, at the lowest level that shows it (unit, integration, e2e, manual) with the reason — then coverage per criterion, the test pyramid and the automation gaps for developers; reviews existing cases against the criteria |
| `writing-e2e-com-tests` | TSH's standard for E2E tests in any runner, with e2e.com the default for a new suite. On e2e.com, the rules on top of its own skill: acceptance criteria to scenarios, agent steps that replay from the committed cache, checks with `expect`, a done gate of 3 strict runs with no model, CI with no model credentials, mobile targets |
| `exploring-apps-with-e2e-com` | TSH's rules for `e2e explore` and bug bashes: a safe environment, a small announced scope, and triage that reports as a bug only what a repro test or a manual reproduction confirms |
| `auditing-accessibility` | WCAG 2.1 AA audits — semantics, keyboard and focus, ARIA correctness, contrast, reflow, axe-core triage — and the same criteria when building |
| `reporting-defects` | Writing up a failed test case or wrong behaviour as a defect report — triage first, Expected quoted from its criterion, Actual copied, severity from impact — and filing it in Jira as a Bug only after an explicit yes |

Invoked as `/tsh-product-testing:<skill>`.

**Say "e2e" or describe the user's flow.** "Write e2e tests for the orders module"
and "test it the way a user clicks through it" load `writing-e2e-com-tests`. "Write
tests for the orders module" may not: Claude can read the code first and write unit
or component tests without asking. To have it ask instead, add this line to the
project's `CLAUDE.md`:

```markdown
When someone asks for tests without saying which kind, ask first: unit, integration or end-to-end (e2e). Write nothing before the answer.
```

### Agents

| Agent | Use for |
| :-- | :-- |
| `e2e-engineer` | Delegated E2E test tasks on e2e.com, and diagnosing a failing, flaky or non-replaying suite |

Invoked as `@tsh-product-testing:e2e-engineer`.

Release notes live in [`CHANGELOG.md`](CHANGELOG.md).

### MCP servers

This plugin ships no `.mcp.json`. e2e.com's own `e2e mcp` server, which gives the
agent a live session on the app, is registered per project by `npx e2e init`.

### e2e.com's own skill does the rest

The skills here hold only what TSH decided and the mistakes agents make with
e2e.com. The framework itself (config, locators, the `agent.*` API, the cache, the CLI,
mobile setup) comes from e2e.com's own skill, which ships in the `e2e` package and
matches the installed version: `npx e2e guide` prints it, `npx e2e guide <topic>` one
part of it. Nothing extra to install. The skill runs `e2e init` with `--skills none`:
a copy in `.claude/skills/e2e/` would be a second skill competing for every e2e
request, with rules that contradict TSH's. `context7`, which `tsh-core` bundles, is the fallback under the library ID
`/e2e-inc/e2e`.

### Prerequisite: e2e.com in the project

The skills write tests for [e2e.com](https://e2e.com/docs), an open-source
TypeScript runner whose `agent.act` steps run on a model the first time and replay
from a committed cache after that. A project with no E2E suite gets it through
`npx e2e init`, which the skill proposes and runs only with your agreement, because
it edits `package.json`, `.gitignore` and `.mcp.json`. A project whose suite already
uses another runner (Playwright, Cypress, Maestro, Detox) keeps it: the skill writes
tests in that runner and never migrates a suite unasked. On Playwright it also loads
TSH's Playwright rules: locator priority, Page Objects, waiting and parallel-safe data.

Agent steps need a model only on developer machines: a Claude Code login through
`@e2e-dev/acp`, on the developer's subscription.
CI needs no model and no API key: it replays the committed recordings with
`--strict-cache`, and a step that does not replay fails the job. Mobile tests need
Xcode with a simulator runtime, or the Android SDK with an emulator; `npx e2e doctor`
checks both. Adding tests to an existing Playwright suite uses
[`playwright-cli`](https://www.npmjs.com/package/@playwright/cli) to check locators;
the skill asks before installing it. Mobile replays without a model only once the app
is ready for it, and the mobile reference lists what that takes. Mobile is not proven
yet: keep each platform out of the required checks until it passes the done gate in
your project.

The skills were checked against `e2e` 0.26.1, `@e2e-dev/web` 0.17.2,
`@e2e-dev/mobile` 0.13.1 and `@e2e-dev/acp` 0.1.5.

## Assumes tsh-core

`e2e-engineer` and `writing-test-cases` read acceptance criteria from a Jira issue key,
and `reporting-defects` searches Jira for duplicates and files a Bug after a yes, using the Atlassian MCP
tools that `tsh-core` bundles; and reports written for people outside the team go
through `/tsh-core:writing-technical-documents`. Install it — it depends on nothing:

```shell
/plugin install tsh-core@tsh-agentic-collections
```

Without it, supply acceptance criteria directly instead of by issue key, and paste a
defect report into the tracker by hand.

`tsh-product-management` is optional. With it installed, `writing-test-cases` hands
its writes in a project knowledge base to `writing-project-knowledge`, which puts them
on a branch for the space's owner to review. Without it, the skill writes in the
working tree and leaves committing to you.

## Conventions this plugin holds to

- **A failing test is either a wrong test or a real bug**, and deciding which is the
  work. Nothing here weakens a check or loosens a goal to reach green: an application
  defect becomes `test.fixme` with a `BUG:` reason plus a reported bug.
- **One green run is not evidence.** A test is done after 3 consecutive passes with
  retries off; on e2e.com, 3 `--strict-cache` runs in which every agent step replays
  and no model is called.
- **The same runner-neutral rules in every runner**: criteria mapped to scenarios, a
  pinned language, honest bug reporting, credentials as handles, no mocks of the
  app's own API, no auth bypass, and 3 consecutive passes with retries off.
- **CI is deterministic.** It runs `--strict-cache` with retries off and no model,
  so a test never heals, retries or asks a model there. Tests use `expect`, never
  `agent.assert`, `agent.waitFor` or `agent.extract`, and fixes are re-recorded
  locally.
- **An explorer's finding is a lead, not a bug**, until a repro test or a manual
  reproduction confirms it.
- **Every accessibility finding names its WCAG success criterion**, so it can be
  prioritized and verified rather than argued about.
- **The project's existing test conventions outrank these defaults.** Every skill starts
  by establishing them, and a project's own defect template and severity scale outrank
  `reporting-defects`' defaults.
- **A test case says what it checks and at which level.** Every case cites its acceptance
  criterion and sits at the lowest level that shows the behaviour, so developers automate
  most of them and a tester runs only the manual ones; a criterion with no case says why.
- **A defect report holds only what was observed.** Expected is quoted from its
  criterion, Actual is copied, and nothing goes to Jira without a yes for that report.
- **Never bypass authentication.** Real sign-in with environment-supplied credentials
  is fine; seeding or faking session state is not.

## Scope

This plugin covers QA: does the software work, and can everyone use it. **Verifying that
implemented UI matches its design** is a separate concern and does not live here — that
work belongs with product engineering, alongside the implementation loop it feeds.

## Contributing

Add an agent as `agents/<agent-name>.md`, a skill as `skills/<skill-name>/SKILL.md`.
Start from [`templates/agent.md`](../../templates/agent.md) or
[`templates/SKILL.md`](../../templates/SKILL.md), and read
[`CLAUDE.md`](../../CLAUDE.md) for the conventions and the local test loop.
