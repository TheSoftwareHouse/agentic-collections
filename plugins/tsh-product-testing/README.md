# TSH Product Testing

Quality assurance: [e2e.com](https://e2e.com/docs) end-to-end tests for web, iOS and
Android, each done only after 3 consecutive strict-cache runs with no model; exploratory
testing whose findings are reproduced before they are called bugs; and WCAG 2.1 AA
accessibility audits that report the success criterion behind every finding.

## Install

```shell
/plugin marketplace add TheSoftwareHouse/agentic-collections
/plugin install tsh-product-testing@tsh-agentic-collections
```

## What's in it

### Skills

| Skill | Use for |
| :-- | :-- |
| `writing-e2e-com-tests` | TSH's standard for E2E tests in any runner, with e2e.com the default for a new suite. On e2e.com, the rules on top of its own skill: acceptance criteria to scenarios, agent steps that replay from the committed cache, checks with `expect`, a done gate of 3 strict runs with no model, CI with no model credentials, mobile targets |
| `exploring-apps-with-e2e-com` | TSH's rules for `e2e explore` and bug bashes: a safe environment, a small announced scope, and triage that reports as a bug only what a repro test or a manual reproduction confirms |
| `auditing-accessibility` | WCAG 2.1 AA audits — semantics, keyboard and focus, ARIA correctness, contrast, reflow, axe-core triage — and the same criteria when building |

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

`e2e-engineer` reads acceptance criteria from a Jira issue key using the Atlassian MCP
tools that `tsh-core` bundles, and reports written for people outside the team go
through `/tsh-core:writing-technical-documents`. Install it — it depends on nothing:

```shell
/plugin install tsh-core@tsh-agentic-collections
```

Without it, supply acceptance criteria directly instead of by issue key.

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
- **The project's existing test conventions outrank these defaults.** The E2E skills start
  by establishing them.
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
