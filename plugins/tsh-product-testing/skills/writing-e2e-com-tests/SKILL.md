---
name: writing-e2e-com-tests
description: "TSH's standard for end-to-end tests in any runner: e2e.com (`e2e` 0.26+, `*.e2e.ts`), the default for a new suite on web, iOS and Android, or the runner a suite already uses (Playwright, Cypress, Maestro, Detox). Covers criteria mapped to scenarios and 3 consecutive passes with retries off; on Playwright also locator priority, Page Objects and a playwright-cli locator check; on e2e.com also `agent.act` steps that replay from the committed cache, `unique()` data and a `--strict-cache` CI with no model. Use when writing, fixing or making CI-ready E2E tests, Playwright tests in an existing suite included."
when_to_use: "Trigger on: E2E or end-to-end tests for a feature or acceptance criteria, adding tests to an existing Playwright, Cypress, Maestro or Detox suite (the skill keeps that runner), Page Objects or a Playwright locator, a failing or flaky e2e test, `agent.act`, `agent.assert`, `.e2e/cache` or `--strict-cache` questions, a step that never replays or keeps calling the model, judging whether E2E tests will replay or stay stable, adding e2e to a web or React Native app, a CI job or pipeline that runs the e2e suite (GitHub Actions, GitLab CI, Bitbucket Pipelines), a plan task whose Definition of Done includes E2E coverage. Exploratory testing and bug bashes are exploring-apps-with-e2e-com; reviewing a pull request is reviewing-code."
---

# Writing e2e.com Tests

This skill holds only what TSH decided and the mistakes agents make with
e2e.com. e2e.com's own skill carries the framework: config, locators, the
`agent.*` API, the replay cache, the CLI, mobile setup. The rules below aim at a
suite that replays with no model, checked by a CI that has none.

## Version Baseline

Checked against `e2e` 0.26.1, the latest stable release on 2026-12-07. Read the
installed version from the lockfile; below 0.26, stop and tell the user these rules
were not checked against it. https://e2e.com/docs also describes unreleased features,
marked "from `e2e` 0.27.0".

## e2e.com's Own Skill Comes First

Before writing or fixing a test, read e2e.com's skill for the installed version with
`npx e2e guide`, or `npx e2e guide <topic>` for one reference (`setup`,
`writing-tests`, `agent`, `running`, `debugging`, `mcp`, `explore`, `bug-bash`). It is
the source for API detail; where it allows what the rules below forbid, such as
`agent.assert` or a model key in CI, these rules win. A project copy in
`.claude/skills/e2e/` or `.agents/skills/e2e/` competes with this skill for every e2e
request: follow these rules anyway, and remove it, with its line in `CLAUDE.md` and
`AGENTS.md`, only with the user's agreement.
Use `context7` with the library ID `/e2e-inc/e2e` only when the guide does not
answer, and check the feature exists in the installed version.

## Applicability and Precedence

**The project's existing E2E runner and conventions outrank this skill.** First find
what the repository uses: `e2e.config.ts` and `*.e2e.ts`, or another runner's config
(`playwright.config.*`, `cypress.config.*`, `.maestro/`, `.detoxrc*`).

- **The suite uses e2e.com.** Follow its config, fixtures and layout; apply the rules
  below where it is silent.
- **The suite uses another runner.** Write the test in that runner. Never migrate a
  suite or add e2e.com beside it unasked. The runner-neutral rules still apply:
  criteria mapping, the pinned language, bug reporting, credentials, no mocks of the
  app's own API, no auth bypass, and 3 consecutive passes with retries off. On
  Playwright, also load [playwright-suites.md](./references/playwright-suites.md).
- **There is no E2E suite.** e2e.com is the TSH default. Get the user's agreement
  before `npx e2e init`, which writes `e2e.config.ts`, an example test, `package.json`
  entries, `.mcp.json` and `.gitignore` paths. With `--yes` it picks the Vercel AI
  Gateway and installs e2e.com's skill with a line in `CLAUDE.md` and `AGENTS.md`, so
  name every answer:
  `E2E_TELEMETRY_DISABLED=1 npx e2e init --yes --engine web --gateway none
  --skills none --mcp .mcp.json` (`--engine mobile` or `web,mobile` as needed).
  `init` points `app.url` at `localhost:3000`, on Next.js at the dev script's port
  with `reuseExisting: true`, so a first run drives whatever answers there, a
  developer's dev server and its database included. Before anything runs, decide the
  app under test, by URL or by a start command of its own, and fix it before the
  first recording: the URL is part of the cache key. Then remove `.e2e/cache/` from
  `.gitignore` and run agent steps on the developer's Claude Code login ("Use your
  coding agent" in e2e.com's docs): `npm install -D @e2e-dev/acp
  @agentclientprotocol/claude-agent-acp` and, in the config,
  `agents: { default: { executor: claudeCode({ model: 'sonnet' }) } }`.
  From `e2e` 0.27.0, `--gateway claude-code` writes this.

When a `*.plan.md` exists, its Technical Context section is the primary source.

## Non-negotiable Rules

| Severity | Rule |
| --- | --- |
| MUST | Map every acceptance criterion to a scenario before writing a test, and name any criterion you cannot cover. |
| MUST | Pin the language and time zone, the same locally and in CI: `web({ locale, timezoneId })` on web, plus the cookie or storage entry when the app reads its language from one (`initScripts` in `web()`, or `browser.setCookies` in a fixture); `AppleLanguages` and `AppleLocale` in `app.launchArguments` on iOS, the device language set before the run on Android. Steps and locators read on-screen text. When nothing says which language, ask. |
| MUST | Drive UI interactions with `agent.act`. Use `screen` actions only for mechanics under test (a keyboard shortcut, an empty submit) and for sign-in setup. |
| NEVER | Put a `screen` action or `locator.waitFor()` on a control that the next `agent.act` uses. On a rename it fails first, and the step can no longer be re-recorded without a code edit. |
| MUST | Pass every run-unique value as a `unique()` param of the step that types or shows it. Never the same value in two params or inside another param: the step is then never recorded. |
| MUST | Check with `expect` on locators, including any wording the requirement fixes, and end every test with a check. A step that no check follows is never recorded. |
| NEVER | Use `agent.assert`, `agent.waitFor` or `agent.extract` in a test. Each calls a model on every run, and CI has none. |
| MUST | Make the environment deterministic: data from fixtures through the app's API, nothing that depends on the date or time of day (mock data included), no simulated event on a timer, a dialog that shows only sometimes switched off or on for good, and the device in the state CI starts from. A recorded step cannot branch on it. |
| MUST | Keep CI deterministic: `--strict-cache --retries 0`, no model credentials in the job, model variables blanked in the command. A step that does not replay fails the job. Never fix that by giving CI a key. |
| MUST | Treat a test as done only after 3 consecutive passes with retries off. On e2e.com these are 3 `--strict-cache` runs with no model available, each replaying every `agent.act`: `report.json` shows every step's `cache.mode` as `self-finalized`. |
| MUST | After a red strict run, read the trace before re-recording. Re-record only a UI change the branch made on purpose; anything else is a bug. |
| MUST | Commit `.e2e/cache/` after reading its diff: typed values are stored verbatim, and a deleted entry means a local run evicted it. |
| MUST | Keep e2e's telemetry off: it is on by default, and `e2e.config.ts` has no key for it. Set `E2E_TELEMETRY_DISABLED=1` under `env` in `.claude/settings.json`, in the `e2e` server's `env` in `.mcp.json`, and in the CI job's `env`. These cover Claude's runs and CI only, so tell each developer to run `npx e2e telemetry disable` once on their machine. |
| MUST | Pass passwords and keys only through `credentials` or `secrets` handles, with their values in `E2E_USER_*` or `E2E_SECRET_*` variables: the agent's process gets every other variable. Never write or print them. |
| MUST | When a test fails because the **application** is broken, report the bug and call `test.fixme('BUG: <what is wrong>')` at the top of the test body; a bug-bash repro test carries the `bugbash` tag instead, so it still runs and fails. Never reword a goal or weaken a check to reach green. |
| NEVER | Mock the application's own API. Mock only third-party services, such as payments, maps or SMS. |
| NEVER | Bypass, seed or inject authentication state. A session that a `test.setup` saved after a real sign-in is fine. |

## Reference Loading

| Reference | Load when | Covers |
| --- | --- | --- |
| [Replayable agent steps](./references/replayable-agent-steps.md) | Writing or reviewing any test that uses `agent.act` | The traps agents fall into, with code: locator guards, `unique()` collisions, steps that never record, what replaces `agent.assert`, a deterministic environment, a database per run through `services` |
| [Done gate and CI](./references/verification-and-ci.md) | A test is new, red or flaky, or the suite goes to CI | Iteration limits, the gate script and its proof, triage after a red run, the CI job (GitHub Actions, GitLab, a Bitbucket Pipelines step), the cache in git, cost |
| [Existing Playwright suites](./references/playwright-suites.md) | The suite already runs on Playwright | Locator priority, a `playwright-cli` locator check, Page Objects, waiting, parallel-safe data, what to do when a test fails, the done checklist |
| [Mobile targets](./references/mobile-targets.md) | The target is iOS or Android | What mobile needs beyond e2e.com's docs: an app ready for replay, why mobile recordings miss and the fix for each, Expo development builds |

## Procedure

1. **Establish context.** Runner config, existing tests and fixtures, the test script,
   the installed `e2e` version, and e2e.com's skill (`npx e2e guide`).
2. **Map criteria to scenarios** in this table. When the project's written test cases
   (`writing-test-cases`) hold `e2e` cases for the story, those are the rows: one test
   per case, its ID in the test name.

   | Acceptance criterion | Scenario type | Test name |
   | :-- | :-- | :-- |
   | *from the plan, ticket or prompt* | Happy / Error / Edge | `<behavior> when <condition>` |

3. **Walk the flow in the running app**, in the `e2e mcp` session or by running one
   test. Confirm the names on screen and the language.
4. **Write the tests**: one behavior per test, arrange, act, then every check. Load
   [replayable-agent-steps.md](./references/replayable-agent-steps.md) first.
5. **Run and iterate** one test at a time under the limits in
   [verification-and-ci.md](./references/verification-and-ci.md).
6. **Pass the done gate** in that reference.
7. **Make it CI-ready and report**: cache diff read, no `.only`, the CI job as that
   reference describes, then the summary below.

## Output

```markdown
## E2E Test Summary

### Coverage
| Criterion | Test | Status |
|---|---|---|

Coverage: X/Y
Runner: <e2e x.y.z | other runner and why>
Language pinned by: <config | prompt | existing tests | user answer>
Strict-cache run: <Cache line of the last gate run, e.g. "Cache 9 replayed", no AI line, every cache.mode self-finalized | not run: reason>

### Results
| File | Pass | Fail | Flaky | Consecutive passes (--retries 0) |
|---|---|---|---|---|

### Issues
- BUG: <description> → `test.fixme`, needs an application fix
- FLAKY: <description> → what was tried, what is still suspected
- NOT REPLAYED: <step> → reason from `report.json` `cache` (no-entry, target-not-found, unconfirmed, …)
- BLOCKED: <a testability or environment problem only an app or setup change can fix>

### Files
```

`Runner`, `Language pinned by` and `Strict-cache run` are contract fields: fill them
with real values. The reply is always this summary, even when the request asks for
something else, such as what is left to verify: answer that under it, never instead
of it. A suite with a named bug and a step that still misses the cache is a
better outcome than a green run that hides both.

## Related skills in this plugin

- [Writing test cases](../writing-test-cases/SKILL.md) — a story's written `e2e` cases,
  which become the scenarios here
- [Exploring apps with e2e.com](../exploring-apps-with-e2e-com/SKILL.md) — exploration
  and bug bashes, whose confirmed findings become tests written here
- [Auditing accessibility](../auditing-accessibility/SKILL.md) — agent steps and role
  locators read the same accessibility tree an audit examines
