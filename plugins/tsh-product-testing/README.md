# TSH Product Testing

Quality assurance: test cases written from acceptance criteria with a test level for
each, Playwright end-to-end tests proven stable by repeated headless runs, WCAG 2.1 AA accessibility audits that report the success criterion behind every finding,
and defect reports that quote the acceptance criterion they break and are filed in Jira only
after a yes.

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
| `writing-playwright-e2e-tests` | Mapping acceptance criteria to scenarios, Page Objects, user-visible locators, anti-flake rules, the bounded debug loop, CI readiness |
| `auditing-accessibility` | WCAG 2.1 AA audits — semantics, keyboard and focus, ARIA correctness, contrast, reflow, axe-core triage — and the same criteria when building |
| `reporting-defects` | Writing up a failed test case or wrong behaviour as a defect report — triage first, Expected quoted from its criterion, Actual copied, severity from impact — and filing it in Jira as a Bug only after an explicit yes |

Invoked as `/tsh-product-testing:<skill>`.

### Agents

| Agent | Use for |
| :-- | :-- |
| `e2e-engineer` | Delegated E2E test tasks, and diagnosing a flaky suite |

Invoked as `@tsh-product-testing:e2e-engineer`.

Release notes live in [`CHANGELOG.md`](CHANGELOG.md).

### MCP servers

Playwright API documentation comes from `context7`, which `tsh-core` bundles; this
plugin ships no `.mcp.json` of its own. For Playwright, query the library ID
`/microsoft/playwright.dev` directly rather than resolving it.

### Prerequisite: Playwright CLI

**Live-page exploration runs on the
[Playwright CLI](https://www.npmjs.com/package/@playwright/cli)** — its `snapshot` is
the accessibility tree `getByRole` resolves against, so it is how a locator gets
confirmed before it is committed to a test, and it executes a candidate locator
string against the live page. Have `playwright-cli` on the machine:
`npm install -g @playwright/cli@latest`, or a project-local install reached via
`npx playwright cli` — never `npx playwright-cli`, which fetches a deprecated
package (Node.js required either way). The workflow checks availability
before its first exploration and, when the CLI is missing, asks whether to install it
for you or wait while you do it yourself — a subagent, which cannot ask, reports the
missing prerequisite instead. Neither ever guesses locators blind. This matches `tsh-product-engineering`, whose UI evidence
runs on the same CLI — one browser tool across both plugins, and none of its output
spends MCP tool context.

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
  work. Nothing here weakens an assertion to reach green: an application defect becomes
  `test.fixme('BUG: …')` plus a reported bug.
- **One green run is not evidence.** A test is done after 3+ consecutive headless
  passes.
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
