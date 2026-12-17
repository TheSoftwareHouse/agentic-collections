# Changelog

All notable changes to `tsh-product-testing` are documented here, following
[Keep a Changelog 1.1.0](https://keepachangelog.com/en/1.1.0/) and
[Semantic Versioning 2.0.0](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2026-12-17

**Breaking: E2E tests move from Playwright to [e2e.com](https://e2e.com/docs).**
`/tsh-product-testing:writing-playwright-e2e-tests` is gone, and `e2e-engineer` now
writes e2e.com tests. A repository whose suite already runs on Playwright, Cypress,
Maestro or Detox keeps it: the new skill writes tests in the existing runner and never
migrates a suite unasked. Verifying UI against Figma stays on the Playwright CLI in
`tsh-product-engineering`.

### Added

- **`writing-e2e-com-tests`** — TSH's standard for e2e.com tests on web, iOS and
  Android. It holds only TSH's rules and points the agent at e2e.com's own skill
  (`npx e2e guide`, shipped in the `e2e` package) for the framework, so it does not
  go stale with each e2e.com release. The rules are TSH decisions that skill leaves
  open, and traps agents fall into: UI only through `agent.act`
  (a locator guard on the same control stops healing), every run-unique value as a
  `unique()` param with no value reused in another, exact checks with `expect` and
  no `agent.assert`, `agent.waitFor` or `agent.extract`, test data in fixtures
  through the app's API, and a done gate of 3 consecutive `--strict-cache` runs with no
  model: keys blanked and Claude Code signed out, so a step that would call a model
  fails the gate instead of passing on the developer's login, and `report.json` must
  show every agent step replayed. A new suite starts from `e2e init` with every answer
  named: no paid gateway, and no copy of e2e.com's skill in the project, where it
  would compete with this one; the target is set before the first run, so it never
  drives a developer's running server. e2e's telemetry is off for Claude's runs and CI
  (each developer runs `npx e2e telemetry disable` once), and agent steps run on the
  developer's Claude Code login. CI runs the same way,
  with retries off and no model credentials in the job: a test never heals or retries
  itself there, and a step that does not replay fails the job until someone
  re-records it locally on their Claude Code login. A Linux container with no
  credentials confirmed this on `e2e` 0.26.1. For a suite on another runner the skill
  keeps that runner and applies its runner-neutral rules, plus a Playwright reference on
  a Playwright suite. References cover the replay traps and a database per run
  through `services`, the done gate and CI with a Bitbucket Pipelines step, and
  what mobile targets need beyond e2e.com's docs, including Expo development builds
  on Android. On mobile, replay without a model needs an app made ready for it, which
  the mobile reference describes; mobile is not proven yet.
  The CI rules make the clearest difference. In a behavioural eval of a CI-job
  request in a project set up by `e2e init`, with e2e.com's skill files on disk, the
  workflow written without this plugin took a model key from secrets and ran without
  `--strict-cache` and `--retries 0` in 3 of 3 runs; with it, none did
  (claude-sonnet-5-5, Claude Code 2.1.340, 2026-12-10). Eval runs load no project
  skills, so that compares the plugin with Claude alone, not with e2e.com's skill
  loaded. The test-writing rules add less there: without this plugin the agent still wrote replayable steps in 2 of 3
  runs.
- **`exploring-apps-with-e2e-com`** — TSH's rules on top of e2e.com's explore and
  bug-bash guides: a safe environment with outbound messages and payments stubbed,
  one explorer of 6 steps unless the user asks for more, a separate `explorer` agent
  configured in full, and triage that calls a finding a bug only after a repro test
  or a manual reproduction confirms it. Repro tests carry the `bugbash` tag and are
  run once before reporting, so each reported bug still fails.

### Changed

- **Written test cases feed `writing-e2e-com-tests`.** What 0.4.0 added to
  `writing-playwright-e2e-tests` moves to the new skill and to `e2e-engineer`: a
  story's written `e2e` cases are the scenarios, one test per case with its ID in the
  test name, and the criteria are mapped only for a story with none.
  `writing-test-cases` hands its `e2e` blocks to `writing-e2e-com-tests`.
- **`e2e-engineer` writes e2e.com tests.** It walks the flow in the `e2e mcp`
  session, follows the new skill's rules, and reports the strict-cache run's
  `Cache` line. It needs the Playwright CLI only in an existing Playwright suite.

### Removed

- **`writing-playwright-e2e-tests`.** Invoking
  `/tsh-product-testing:writing-playwright-e2e-tests` now fails. A request for
  Playwright tests loads `writing-e2e-com-tests` instead, which writes the test in the
  existing Playwright suite under its runner-neutral rules (criteria mapping, the
  pinned language, bug reporting, credentials, no mocks of the app's own API, no auth
  bypass, 3 consecutive passes with retries off) and loads its Playwright reference:
  locator priority, a `playwright-cli` locator check, Page Objects, waiting,
  parallel-safe data, failure triage and the done checklist. A new project gets
  e2e.com, never Playwright.

## [0.4.0] - 2026-12-09

### Added

- **`writing-test-cases`: test cases from acceptance criteria, each with a level.**
  Every case cites the criterion it checks (`PROJ-123#2`), is positive, negative or
  boundary, and sits at the lowest level that shows the behaviour (unit, integration,
  e2e or manual). So developers automate most of them and a tester runs only the
  manual ones. Unit and integration cases are one table row each, a `GIVEN … WHEN …
  THEN` check with what the code holds for it (tested, a gap, not built, contradicted);
  only e2e and manual cases are blocks with steps and the reason for their level. The skill asks once per project where the cases
  live, turns an untestable criterion into a question instead of a guess, fills in the
  automated test that already covers a case only after reading it, and ends with the
  coverage per criterion, the test pyramid and the automation gaps to agree with the
  developers. An integration case names the part it tests (API, screen or another),
  so the pyramid counts each apart; a case with no existing test is listed as an
  automation gap, as not built yet, or as contradicted in the code, and the skill
  never decides which side of a contradiction is right. A rule from outside the
  story gets a case only when the story cites it or the quality space's README lists
  it. When a story already has cases, in this format or the project's own, it
  reviews them against the criteria instead of writing them again. In a project
  knowledge base it is designed to hand its writes to `writing-project-knowledge`
  from `tsh-product-management` when that is installed, so the change lands on a
  branch for the space's owner to review; no eval has run this route yet.
- **A story's `h2. Changelog` is read with its criteria.** An entry under
  `h2. Changelog` at the end of a story's description, the way a finished story takes
  a change in `tsh-product-management`, overrides the criterion it changes: the cases
  test it and a defect report quotes it as Expected. A question raised for an
  untestable criterion goes to the project's register through `managing-open-questions`
  once the backlog has passed Gate 1, and stays a `Not covered:` note before that.
- **Written test cases feed the automated tests.** `writing-playwright-e2e-tests`
  and `e2e-engineer` take a story's written `e2e` cases as their scenarios, one test
  per case with its ID in the test name, and map the criteria themselves only for a
  story with none. `writing-test-cases` names who takes each part of its file: the
  `gap` and `not built` rows are the tests a developer automates; it looks for a
  case's ID in test names first.
- **`reporting-defects`: a defect report a developer can act on.** Describe what you
  saw (a failed test case, or wrong behaviour on a test environment) and the skill
  sorts out first whether it is a product defect at all, or a wrong test case, an
  environment or data problem, or an open question. A defect then gets exact steps,
  Expected quoted word for word from the acceptance criterion it breaks, found in the
  backlog file the project's docs name or in Jira, not only its address, Actual copied rather than paraphrased, evidence with secrets removed, and a severity justified by its impact.
  Nothing the person did not observe goes in, and a report not filed is given whole
  in the reply.
- **Filing in Jira after a yes.** With the Atlassian MCP server from `tsh-core`, the
  skill searches for duplicates and, only after an explicit yes for that report,
  creates one Bug and reads it back. It never edits, transitions, comments on or links
  an existing issue, and when a hook refuses the write it hands the report over as
  text. The Jira write guard from `tsh-product-management` refuses it while a
  `jira-tasks.md`, `extracted-tasks.md` or `.gates.md` lies in the working folder or
  up to six folders below it, outside `sessions/`, unless an approved Gate 2 row names
  the project; this holds even when the file is only where the stories come from, and
  with no `.gates.md` there is no Gate 2 to wait for. The skill says so and offers the
  report to file by hand.

## [0.3.2] - 2026-11-04

### Fixed

- **The local Playwright CLI command is now the documented one.** The README and the
  exploration preflight wrote the project-local form as `npx playwright-cli`, which
  fetches a deprecated npm package. Use `npx playwright cli` — the `playwright`
  package's `cli` subcommand, as the Playwright CLI README documents and as
  `tsh-product-engineering` already does.
- **The description no longer promises tests that "do not flake".** `e2e-engineer`
  proves stability with three or more consecutive headless passes and reports a test
  it could not stabilise as `FLAKY`; the plugin, README and marketplace descriptions
  now say that instead.

## [0.3.1] - 2026-10-30

### Removed

- **The bundled `context7` server — it moved to `tsh-core`.** This plugin no longer bundles its own copy;
  `tsh-core`, which every plugin may assume is installed, now ships the one shared
  definition. The skills still look documentation up with `context7` as before. If
  you have not installed `tsh-core`, install it to keep the server.

## [0.3.0] - 2026-10-28

### Changed

- **Live-page exploration moved from the bundled Playwright MCP server to the
  [Playwright CLI](https://www.npmjs.com/package/@playwright/cli)** — locator
  confirmation before a test is written, and page-state inspection inside the debug
  loop. The view is the same accessibility tree `getByRole` resolves against, so
  nothing about the standard changes; what improves is that the CLI executes a
  candidate locator string (`playwright-cli click "getByRole(…)"`) against the live
  page before it enters a test, its output stays out of MCP tool context, and both
  TSH plugins now drive the one browser tool — `tsh-product-engineering` made the
  same move in its 0.7.0. The mechanics live in a new `writing-playwright-e2e-tests`
  reference, `playwright-cli-exploration.md`, and the README now names the CLI as a
  prerequisite with the install command. The workflow checks availability
  (`playwright-cli --version`, `npx` fallback) before its first exploration — the
  same preflight `tsh-product-engineering` runs — and, when the CLI is missing,
  asks the user whether to install it for them or wait; a subagent, which cannot
  ask, reports the missing prerequisite. Neither guesses locators blind, and
  nothing installs without the user choosing it.
- **The language version under test is a pinned input.** A multilingual app renders
  different accessible names per locale, so `getByRole` locators written against the
  wrong language test nothing users get. The skill now requires pinning the language
  before any locator is read off a snapshot — from the plan, the Playwright config
  or existing tests, and by asking the user when nothing settles it — and
  exploration confirms the rendered language matches before any locator is
  confirmed. Imported from the wrong-language capture lesson in
  `tsh-product-engineering`'s benchmark rounds.
- **Locator confirmation is a MUST, not a procedure step, and the report proves
  it.** A pilot run showed the failure mode: with good sources at hand (translation
  files, component code) the model rationalized skipping live exploration entirely
  and derived locators from source — which happened to work, and would not have next
  time. Confirming locators against the running app now sits in the non-negotiable
  rules table (self-scoped: a test that drives no browser has no locators, so pure
  API scenarios are exempt), and the output contract carries two audit fields —
  `Locators confirmed against the running app` and `Language pinned by` — so a
  skipped confirmation is visible in the report instead of buried in a transcript.
  A second pilot closed three letter-of-the-rule dodges the first hardening left
  open: confirmation must use the CLI's own commands after loading the exploration
  reference (an improvised browser script skips the preflight and leaves scratch
  files in the repository), a silent language choice disclosed in the report does
  not count as asking, and the two audit fields are verbatim contract lines that
  prose cannot replace.

### Removed

- **The Playwright MCP server from `.mcp.json`** — with exploration on the CLI it has
  no consumer left; `context7` stays. No invocation handle breaks: plugin-MCP tool
  names were never safe to reference in `tools:` lists or hook matchers (the
  surviving namespace depends on plugin load order), so nothing configured can depend
  on them. A repository that used the bundled server for its own purposes should
  declare `@playwright/mcp` in its own project `.mcp.json`.
## [0.2.1] - 2026-10-02

### Fixed

- **`auditing-accessibility` no longer competes with the frontend stack's
  `ensuring-accessibility`.** Its description and trigger list claimed "implementing
  an accessible widget, form or dialog" and "building an accessible modal, menu,
  tabs, combobox or form" — the exact triggers of the implementation skill in
  `tsh-stack-frontend`, which already pointed back here. Both now route one way:
  auditing an existing page is this plugin, building the component is the stack.
- `e2e-engineer` preloaded `auditing-accessibility` (about 130 lines on every E2E
  delegation) and never used it; the preload is gone. The locator rule that a
  missing accessible name is a finding stays in `writing-playwright-e2e-tests`.
- README claimed the bundled Playwright MCP "mirrors the Playwright server in
  `tsh-product-engineering`"; that plugin dropped its server in 0.7.0 for the
  Playwright CLI. The README now explains why the two plugins use different tools.

## [0.2.0] - 2026-08-22

First content release. Ports the QA collection from `copilot-collections`,
restructured for Claude Code.

### Added

- **`writing-playwright-e2e-tests`** — acceptance-criteria-to-scenario mapping, Page
  Object conventions, locator priority, anti-flake rules, the bounded debug loop with
  explicit iteration limits, and the CI-readiness gate. References cover locators, test
  data and mocking, plus debugging and flake diagnosis.
- **`auditing-accessibility`** — WCAG 2.1 AA audit procedure with four references:
  semantics and structure, keyboard and focus, ARIA patterns, and contrast, reflow and
  RTL.
- **`e2e-engineer` agent** — writes, debugs and de-flakes tests from a plan task or
  acceptance criteria; never modifies application code.
- **`.mcp.json`** with the Playwright MCP and `context7`.

### Changed from the copilot-collections originals

- **`internal-prompts/tsh-implement-e2e` is folded into the skill's procedure and
  output contract** rather than shipping as a separate routing entry.
- **`tsh-ensuring-accessibility` was reframed as an audit** and split into `SKILL.md`
  plus four references, per this marketplace's progressive-disclosure rule. It still
  carries the implementation patterns — the criteria are the same whether you are
  building or checking — and gained the live-region ordering trap, the DOM-order cause
  of broken tab order, the 1.4.4-versus-1.4.10 distinction, and the note that 44×44
  touch targets are best practice rather than an AA requirement.
- **E2E standards were moved from the agent body into the skill.** Locator priority,
  synchronization, test data isolation and naming were rules embedded in the agent
  definition; they belong where any caller can reach them.
- **The `playwright-cli` skill was not adopted.** This plugin uses the Playwright MCP,
  matching `tsh-product-engineering`. The CLI skill in `copilot-collections` exists to
  produce file artifacts for design verification, which is out of scope here.
- **The human-approval-record precondition was dropped**, as in
  `tsh-platform-engineering`: it validated a field set TSH's plan format here does not
  carry, so it could only fail closed. The narrower boundary replacing it is that the
  agent never modifies application code.
- **Cross-plugin file dependencies were severed.** `tsh-task-analysing` and
  `tsh-technical-context-discovering` references are replaced by an inline
  test-convention discovery section in the skill and the agent's own first step.
  Name-based references to `tsh-core`, which is assumed installed, replace the parts
  a core capability already covers: `e2e-engineer` fetches acceptance criteria from a
  Jira key using `tsh-core`'s Atlassian MCP tools, and an accessibility report written
  for people outside the team goes through `/tsh-core:writing-technical-documents`.
- **Handoffs to `tsh-software-engineer` and `tsh-ui-engineer` were dropped** — a plugin
  agent cannot rely on an agent from another plugin being installed. A discovered
  defect is reported to the caller, which routes the fix.
- **VS Code-specific frontmatter was translated**: `vscode/askQuestions` becomes
  `AskUserQuestion`, the model list becomes a single `model`, and the
  `sequential-thinking` MCP mandate is dropped in favour of extended thinking.
- **Explicit authentication-safety boundaries were added** to the agent, matching the
  rules `feature-verifier` already carries in `tsh-product-engineering`.

### Out of scope, deliberately

Design-implementation verification — `tsh-ui-verifying`, `tsh-ui-reviewer`,
`tsh-ui-capture-worker`, `/tsh-review-ui` — is a separate area whose outcome is design
fidelity rather than software quality. It belongs with product engineering and was not
migrated here. `tsh-reviewing-frontend` (frontend code review) and
`tsh-task-quality-reviewing` (ticket and acceptance-criteria quality) are likewise not
QA and route elsewhere.
