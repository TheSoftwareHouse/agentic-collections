---
title: Writing e2e.com Tests
sidebar_label: writing-e2e-com-tests
sidebar_position: 2
description: TSH's standard for end-to-end tests in any runner, with e2e.com the default for a new suite on web, iOS and Android, from mapping acceptance criteria to scenarios to agent steps that replay from the committed cache and a strict-cache done gate with no model.
sources:
  - plugins/tsh-product-testing/skills/writing-e2e-com-tests/SKILL.md
  - plugins/tsh-product-testing/skills/writing-e2e-com-tests/references/
sources_hash: "3dcb0239b87d92b628f2bea3e356c7f9945940c63e4d1e01a74812db5d54888e"
---

# Writing e2e.com Tests

**Plugin:** [`tsh-product-testing`](/docs/plugins/tsh-product-testing/)  
**Invoke:** `/tsh-product-testing:writing-e2e-com-tests` (Claude also loads it when the work matches its description)  
**Used by:** [`e2e-engineer`](/docs/plugins/tsh-product-testing/agents/e2e-engineer), which lists it in its `skills` frontmatter

TSH's standard for end-to-end tests in any runner: Playwright, Cypress, Maestro, Detox, or [e2e.com](https://e2e.com/docs) (the `e2e` runner, `*.e2e.ts`), the default for a new suite on web, iOS and Android. On e2e.com it sits on top of e2e.com's own skill: acceptance criteria mapped to scenarios, UI driven by `agent.act` steps that replay from the committed cache, exact checks with `expect`, run-unique data through `unique()`, a `--strict-cache` CI with no model, and honest bug reporting. The skill holds only what TSH decided and the mistakes agents make with e2e.com; the framework itself comes from e2e.com's skill.

## e2e.com's own skill comes first

Before writing or fixing a test, the skill reads e2e.com's skill for the installed version: `npx e2e guide` prints its entry page and `npx e2e guide <topic>` one part of it (`setup`, `writing-tests`, `agent`, `running`, `debugging`, `mcp`, `explore`, `bug-bash`). It ships in the `e2e` package, so there is nothing extra to install. Where it allows something TSH's rules forbid, such as `agent.assert` or a model key in CI, TSH's rules win. A project copy in `.claude/skills/e2e/` or `.agents/skills/e2e/` competes with this skill for every e2e request: the skill follows its own rules anyway and removes the copy, with its lines in `CLAUDE.md` and `AGENTS.md`, only with the user's agreement. `context7` with the library ID `/e2e-inc/e2e` is the fallback.

## Applicability and precedence

The project's existing E2E runner and conventions outrank this skill. The skill first finds what the repository uses (`e2e.config.ts` and `*.e2e.ts`, or another runner's config such as `playwright.config.*`, `cypress.config.*`, `.maestro/` or `.detoxrc*`):

- **The suite uses e2e.com.** Follow its config, fixtures and layout; apply the rules where it is silent.
- **The suite uses another runner.** Write the test in that runner. The skill never migrates a suite or adds e2e.com beside it unasked. The runner-neutral rules still apply: criteria mapping, the pinned language, bug reporting, credentials, no mocks of the app's own API, no auth bypass, and 3 consecutive passes with retries off. On Playwright the skill also loads its Playwright reference.
- **There is no E2E suite.** e2e.com is the TSH default. The skill gets the user's agreement before `npx e2e init`, which writes the config, an example test and `package.json` entries and edits `.gitignore` and `.mcp.json`. It names every answer (`--yes --engine web --gateway none --skills none --mcp .mcp.json`), because `--yes` alone picks the Vercel AI Gateway and copies e2e.com's skill into the project, with a line in `CLAUDE.md` and `AGENTS.md`. `init` points the app at `localhost:3000`, or on Next.js at the dev script's port while reusing a server already running there, so a first run would drive a developer's dev server and its database. Before anything runs, the skill decides the app under test, by URL or by a start command of its own, and fixes it before the first recording, because the URL is part of the cache key. It then un-ignores `.e2e/cache/` and runs agent steps on the developer's Claude Code login: `@e2e-dev/acp` with `@agentclientprotocol/claude-agent-acp`, and `claudeCode({ model: 'sonnet' })` as the default agent's executor.

When a `*.plan.md` exists, its Technical Context is the primary source.

## Non-negotiable rules

| Severity | Rule |
| :-- | :-- |
| MUST | Map every acceptance criterion to a scenario before writing a test, and name any criterion that cannot be covered |
| MUST | Pin the language and time zone, the same locally and in CI: `web({ locale, timezoneId })` on web, plus the cookie or storage entry when the app reads its language from one, `AppleLanguages` and `AppleLocale` launch arguments on iOS, the device language on Android. When nothing says which language, ask |
| MUST | Drive UI interactions with `agent.act`. `screen` actions are for mechanics under test and sign-in setup |
| NEVER | Put a `screen` action or `locator.waitFor()` on a control that the next `agent.act` uses: on a rename it fails first, and the step can no longer be re-recorded without a code edit |
| MUST | Pass every run-unique value as a `unique()` param of the step that types or shows it, never the same value in two params or inside another param |
| MUST | Check with `expect` on locators, including any wording the requirement fixes, and end every test with a check |
| NEVER | Use `agent.assert`, `agent.waitFor` or `agent.extract` in a test: each calls a model on every run, and CI has none |
| MUST | Make the environment deterministic: data from fixtures through the app's API, nothing that depends on the date or time of day (mock data included), no simulated event on a timer, a dialog that shows only sometimes switched off or on for good, and the device in the state CI starts from |
| MUST | Keep CI deterministic: `--strict-cache --retries 0`, no model credentials in the job, model variables blanked in the command. A step that does not replay fails the job; never fix that by giving CI a key |
| MUST | Treat a test as done only after 3 consecutive passes with retries off. On e2e.com these are 3 `--strict-cache` runs with no model available, in which `report.json` shows every agent step replayed (`self-finalized`) |
| MUST | After a red strict run, read the trace before re-recording. Re-record only a UI change the branch made on purpose; anything else is a bug |
| MUST | Commit `.e2e/cache/` after reading its diff: typed values are stored verbatim, and a deleted entry means a local run evicted it |
| MUST | Keep e2e's telemetry off, because it is on by default and `e2e.config.ts` has no key for it: `E2E_TELEMETRY_DISABLED=1` under `env` in `.claude/settings.json`, in the `e2e` server's `env` in `.mcp.json`, and in the CI job's `env`. These cover Claude's runs and CI only, so each developer also runs `npx e2e telemetry disable` once |
| MUST | Pass passwords and keys only through `credentials` or `secrets` handles, with their values in `E2E_USER_*` or `E2E_SECRET_*` variables, because the agent's process gets every other variable |
| MUST | When a test fails because the application is broken, report the bug and call `test.fixme('BUG: …')` at the top of the test body; a bug-bash repro test carries the `bugbash` tag instead, so it still runs and fails. Never reword a goal or weaken a check to reach green |
| NEVER | Mock the application's own API. Only third-party services, such as payments, maps or SMS |
| NEVER | Bypass, seed or inject authentication state. A session that a `test.setup` saved after a real sign-in is fine |

## How it works

1. Establish context: the runner config, existing tests and fixtures, the test script, the installed `e2e` version, and e2e.com's skill.
2. Map criteria to scenarios in a table of acceptance criterion, scenario type (Happy, Error or Edge) and test name. When the project's written test cases hold `e2e` cases for the story, those are the rows: one test per case, its ID in the test name.
3. Walk the flow in the running app, in the `e2e mcp` session or by running one test.
4. Write the tests: one behavior per test, arrange, act, then every check.
5. Run and iterate one test at a time, within 5 iterations per test and 15 per suite.
6. Pass the done gate: when the target sets `app.command`, stop the dev server first (a URL-only target keeps it running), then run 3 strict runs with no model, keys blanked and Claude Code signed out through an empty `CLAUDE_CONFIG_DIR`. `E2E_CACHE_DIR` stays unset, so the committed cache is read. On `e2e` 0.26.x a never-recorded step still runs live under `--strict-cache` if a login can answer it; signed out it fails, as in CI. From 0.27.0 `--strict-cache` alone fails it with `REPLAY_MISSING`. After each run, `report.json` must show every agent step replayed with no model call.
7. Make it CI-ready and report.

### Version baseline

Checked against `e2e` 0.26.1, the latest stable release on 2026-12-07. The skill reads the installed version from the lockfile and stops below 0.26. The online docs can describe features marked "from `e2e` 0.27.0".

### Output

The report is an `E2E Test Summary` with a coverage table and results per file, followed by issues (`BUG`, `FLAKY`, `NOT REPLAYED` and `BLOCKED`) and files. `Runner`, `Language pinned by` and `Strict-cache run` are contract fields that must carry real values. The reply is always this summary; a question in the request, such as what is left to verify, is answered under it, not instead of it.

## References

| Reference | Loaded when |
| :-- | :-- |
| Replayable agent steps | Writing or reviewing any test that uses `agent.act`: the traps agents fall into, from locator guards to steps that never record, and a database per run through `services` |
| Done gate and CI | A test is new, red or flaky, or the suite goes to CI: the gate, triage, and the CI job, including a Bitbucket Pipelines step |
| Existing Playwright suites | The suite already runs on Playwright: locator priority, a `playwright-cli` locator check, Page Objects, waiting, parallel-safe data, what to do when a test fails, the done checklist |
| Mobile targets | The target is iOS or Android: an app ready for replay, why mobile recordings miss and the fix for each, Expo development builds |

## Related skills

- [`writing-test-cases`](/docs/plugins/tsh-product-testing/skills/writing-test-cases): a story's written `e2e` cases, which become the scenarios here.
- [`exploring-apps-with-e2e-com`](/docs/plugins/tsh-product-testing/skills/exploring-apps-with-e2e-com): goal-driven exploration and bug bashes, whose confirmed findings become tests written here.
- [`auditing-accessibility`](/docs/plugins/tsh-product-testing/skills/auditing-accessibility): agent steps and role locators read the same accessibility tree an audit examines.

## Source

[`plugins/tsh-product-testing/skills/writing-e2e-com-tests/SKILL.md`](https://github.com/TheSoftwareHouse/agentic-collections/blob/main/plugins/tsh-product-testing/skills/writing-e2e-com-tests/SKILL.md)
