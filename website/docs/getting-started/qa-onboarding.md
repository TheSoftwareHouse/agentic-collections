---
title: QA onboarding
sidebar_label: QA onboarding
sidebar_position: 6
description: A start for testers and anyone new to the project who has never used these tools — what the testing tools are for, what to set up, a first run from zero to a test-case file, short recipes, how to read the results, and what to do when something goes wrong.
sources:
  - README.md
  - .claude-plugin/marketplace.json
  - plugins/tsh-product-testing/README.md
  - plugins/tsh-product-testing/skills/writing-test-cases/
  - plugins/tsh-product-testing/skills/reporting-defects/
  - plugins/tsh-product-testing/skills/writing-e2e-com-tests/SKILL.md
  - plugins/tsh-product-testing/skills/auditing-accessibility/SKILL.md
  - plugins/tsh-product-testing/agents/e2e-engineer.md
  - plugins/tsh-product-management/hooks/guard-jira-write.mjs
sources_hash: "eaf28504b7ed875c5d317b2620f0a581528fae2be80f86e32c8a0285cca172fe"
---

# QA onboarding

This page is for a tester, or anyone new to the team, who has not used these tools
before. You do not need to be a programmer.

A few words first:

- **Claude Code** is an AI assistant you talk to in a terminal (a text window where you type commands).
- A **plugin** is a package of extra abilities for Claude Code. This repository is a **marketplace**: a catalogue of plugins you can install.
- A **skill** is one ability inside a plugin, such as "write test cases". Claude uses it when your request matches it, or you call it by name with `/plugin-name:skill-name`.
- An **agent** is a helper Claude hands a whole task to, called with `@plugin-name:agent-name`.
- An **acceptance criterion** is one line of a story (a ticket describing a feature) that says what must be true when it is done.

## 1. The tools and when to use them

All of them are in the `tsh-product-testing` plugin.

| Tool | What it is for |
| :-- | :-- |
| `/tsh-product-testing:writing-test-cases` | Turns a story's acceptance criteria into test cases. Each case says which criterion it checks and at which **test level** it belongs: `unit`, `integration` or `e2e` (checked automatically by test code: developers write it, and a tester with the e2e skill can write e2e tests too) or `manual` (checked by a person). Use it when a story needs test cases, or to check existing cases against the story. |
| `/tsh-product-testing:reporting-defects` | Turns something that went wrong (a failed test case, wrong behaviour you saw) into a bug report a developer can act on. It first checks whether it really is a product bug, and creates the Bug in Jira only after you say yes. |
| `@tsh-product-testing:e2e-engineer` | Writes automated end-to-end tests with e2e.com (a runner whose steps say in plain words what to do in the app, recorded once and then replayed without a model), or in the project's existing runner such as Playwright, and fixes tests that fail only sometimes. A test counts as done after three passes in a row. |
| `/tsh-product-testing:auditing-accessibility` | Checks a page or flow against the WCAG 2.1 AA accessibility standard. Every finding names the rule it breaks. |

## 2. Before you start

Do this once per computer.

1. Check that your Claude Code version meets the [prerequisites](/docs/getting-started/prerequisites), then follow the [installation steps](/docs/getting-started/installation). They add the marketplace, install plugins and sign you in to Jira. You need two plugins:
   - `tsh-core`: connections to Jira and other tools, for everyone;
   - `tsh-product-testing`: the testing tools.
2. The Jira sign-in (step 4 there) is optional, but needed to read stories from Jira and to file bugs. It works with Atlassian Cloud only, and it can do nothing you could not do in Jira yourself.

You need no other access to start. For automated end-to-end tests the project needs e2e.com: in a project without an end-to-end suite, `e2e-engineer` proposes setting it up and waits for your yes. In a project whose suite runs on Playwright you also need the [Playwright CLI](/docs/integrations/playwright-cli) on your computer; if it is missing, `e2e-engineer` reports it and you install it.

## 3. First run: test cases for one story

You need nothing but Claude Code and `tsh-product-testing`. No Jira.

1. In a terminal, make an empty project folder with one story in it. Copy the whole block:
   ```shell
   mkdir qa-first-run
   cd qa-first-run
   mkdir -p docs/backlog
   cat > docs/backlog/sign-up.md <<'MD'
   ### Story 1.1: User can register a new account

   **Jira Key**: SHOP-124
   **Priority**: High

   **Acceptance Criteria**:
   (/) Registration form is accessible from the landing page
   (/) Duplicate email addresses are rejected with a clear error message
   (/) Passwords shorter than 8 characters are rejected with guidance
   MD
   ```
2. Start Claude Code in that folder:
   ```shell
   claude
   ```
3. Type this request:
   ```text
   Write the test cases for SHOP-124 (docs/backlog/sign-up.md)
   ```
4. Claude should load `writing-test-cases`; if it answers without it, type `/tsh-product-testing:writing-test-cases` before your request. Because the folder has no test cases yet, it first asks where to keep them and proposes a file in `docs/quality/`, such as `docs/quality/test-cases-sign-up.md`. Answer `yes`. It records your answer in `docs/quality/README.md`, so it asks only once per project. It writes the files but does not commit them: that, and a review by whoever owns the folder, stays with you.

A criterion it cannot test as written, for example what exactly "a clear error message" says, is not guessed: it becomes a question, written in the file as a `Not covered:` note.

What you get: a test-case file in `docs/quality/` with cases numbered `TC-001`, `TC-002` and so on, and a summary like this one. It is an illustrative summary; your cases and numbers will differ:

```text
Test cases — Sign-up: docs/quality/test-cases-sign-up.md
1 story, 3 criteria: 3 covered (2 in part), 0 Not covered, 3 questions raised
Pyramid: unit 2 · integration 5 (API 4, screen 1) · e2e 0 · manual 0 · 0 of them from a Source, not a criterion
Automation gaps (In code: gap): not checked: no code to read
Manual cases to run: none
```

Open the file. The `unit` and `integration` cases are rows of one table per story: each has a `Criterion` (such as `SHOP-124#2`, the second criterion of SHOP-124, counted from the top), a `Level`, a one-line `Check` and `In code`, what the code holds for it (`not checked` when Claude had no code to read). The `e2e` and `manual` cases are blocks with steps and a `Why this level` line explaining the choice.

## 4. Recipes

| I want to | Type | I will see |
| :-- | :-- | :-- |
| Write test cases for a story in Jira | `Write the test cases for PROJ-123` (with Jira signed in) | A test-case file and the summary above |
| Check existing cases against a story | `Check the test cases of PROJ-123 against its acceptance criteria` | Criteria with no case, cases pointing at a criterion that no longer exists or no longer matching it, proposed new cases. Nothing is written until you confirm |
| Report a failed case as a bug | `TC-004 failed on staging: I did X and saw Y. Write it up as a bug.` Add the error text or the response you saw | A report with steps, Expected quoted from the criterion, Actual as you saw it, and a severity. Once nothing is left to confirm and Jira is connected, the question `Create a Bug in PROJ with this report?` |
| File that bug in Jira | `yes`, after reading the report | The new Jira key and its link |
| Automate an end-to-end check | `@tsh-product-testing:e2e-engineer` and the story key or its criteria | e2e.com tests, or tests in the project's existing runner, and an `E2E Test Summary` |
| Check a page's accessibility | `Audit the sign-up page for accessibility` | Findings ordered by severity, each with its WCAG rule and a fix |

## 5. How to read the results

**Test cases.** In the summary:

- `covered` — the criterion has at least one case. `in part` means some of it still waits on a question.
- `Not covered` — no case, with the reason written in the file. Not an error, but read the reason.
- `Pyramid` — how many cases sit at each level. `integration` is split by part, such as `API` and `screen`, because different developers automate them. Many `manual` cases are normal when testing starts late; it is a picture to discuss with the developers, not a score.
- `Automation gaps` — cases for behaviour that is built and has no automated test yet. Take this list to the developers; the team decides what to build. In a folder with no code, as in this first run, the line says `not checked: no code to read`.
- `Not built yet` — cases for behaviour the code does not have yet. Not a gap: their tests come with the code.
- `Contradicted in the code` — cases where a test, or the code, expects the opposite of the criterion, with the place and what differs. The skill does not decide which side is right; take it to the story's owner and the developers.
- `Manual cases to run` — your own work, most important first.
- Below the summary, it may name gaps that no criterion settles, such as what happens when a service is down. It does not raise a question for each; you decide whether to ask.

The file never records whether a case passed. Results go in your tracker or release notes.

**Bug reports.** The last line tells you where the report ended up:

- a Jira key and link — filed;
- `not filed: <why>` — for example no Jira connection; copy the report from the chat;
- `draft: waiting on <what>` — the report needs something from you first, such as the response text or your choice of severity. Gaps are marked `[to confirm: …]`.

**End-to-end tests.** The `E2E Test Summary` lists each criterion and its test, and how many consecutive passes each test file had. A line starting `BUG:` means the app is broken, not the test.

**Where things are.** Test cases are files in your project (in `docs/quality/` unless your project keeps them elsewhere). Bug reports are in the chat or in Jira. If a tool fails to load, `/plugin` → **Errors** tab shows the reason.

## 6. Common problems

| Problem | What to do |
| :-- | :-- |
| `/plugin` is not recognised | Claude Code is too old. Update it as the [prerequisites](/docs/getting-started/prerequisites) say, and restart the terminal |
| `/tsh-product-testing:…` is not in the list | Run `/plugin marketplace update tsh-agentic-collections`, install again, then `/reload-plugins` |
| Claude answers without using the skill | Call it by name: `/tsh-product-testing:writing-test-cases` followed by your request |
| It cannot read the story from Jira | Run `/mcp` and sign in to `atlassian`. Until then, put the story in a file in the project, as in section 3 |
| It asks where to keep the cases every time | Check that `docs/quality/README.md` holds the line with your answer, and that you start Claude Code in the same project folder |
| The Bug was not created | Read the reason it gives. A write can be refused: the Jira guard from `tsh-product-management` reads a `jira-tasks.md`, `extracted-tasks.md` or `.gates.md` in the folder, outside `sessions/`, as a business-analysis session in progress, even when the file is only where the stories come from. The report is then given as text: paste it into Jira by hand, and for the next time ask the business analyst whether the session's files can be archived under `sessions/` |
| The project already has its own test-case format | The skill keeps your format and IDs, and asks before adding a field such as `Level` |
| `playwright-cli` is missing, in a Playwright suite | `e2e-engineer` reports it; install it as the [Playwright CLI](/docs/integrations/playwright-cli) page says |

## 7. Where to get help

- The plugin's own description: `plugins/tsh-product-testing/README.md` in this repository, and the [skill pages](/docs/plugins/tsh-product-testing/).
- Installation problems: [Troubleshooting](/docs/getting-started/troubleshooting).
