---
name: writing-test-cases
description: "Writes test cases from a story's acceptance criteria into the project's knowledge base: each case cites the criterion it checks (PROJ-123#2), is positive, negative or boundary, and carries the lowest test level that shows the behaviour — unit, integration, e2e or manual — with the reason, so developers automate most of them and a tester runs only the manual ones. Ends with coverage per criterion, the test pyramid and the automation gaps for developers. Use when test cases or test coverage for stories are asked for, by a tester or anyone on the team. Writing the automated test code is writing-playwright-e2e-tests."
when_to_use: "Trigger on: 'write test cases for PROJ-123', 'which test cases does this story need', 'what should be tested and at which level', test scenarios from acceptance criteria, the test cases of a feature or an epic, checking that every acceptance criterion has a case, deciding which checks stay manual and which get automated, updating cases after a story's criteria changed. Writing Playwright or unit test code is a test-code skill; an implementation plan with tasks is creating-implementation-plans; a failed case to write up is reporting-defects."
---

# Writing Test Cases

A test-case file is done when every acceptance criterion of its stories has a case
or a note saying why not, every case says which criterion it checks and at which
level, and anyone can run a manual case and reach the same verdict. The file outlives
the release: it is the regression list.

## Applicability and Precedence

A project's own test-case format, location and levels outrank this skill's defaults:
look for them first (step 0). Its layout and its case IDs stay; every case still
carries its criterion and its level with the reason, added as fields or columns when
the format has none. Write cases in the language the project's stories use.

This skill writes the cases and decides their level. Writing the automated tests is
`writing-playwright-e2e-tests` for `e2e`, and the project's own unit and integration
test conventions below that. A case that fails when run goes to `reporting-defects`.

## Non-negotiable Rules

| Severity | Rule |
| --- | --- |
| MUST | Cite the source of every case: `Criterion: PROJ-123#2` (or `Story 1.1#2` before the story is in Jira), or `Source: <document, place>` for a case no criterion asks for. |
| MUST | Give every case the lowest level that shows its behaviour, and one sentence in `Why this level` naming the rule from [choosing-test-level.md](./references/choosing-test-level.md). |
| MUST | Give every criterion at least one case, or a `Not covered:` note with the reason and who covers it instead. |
| MUST | Make every case pass the three thresholds in [test-case-format.md](./references/test-case-format.md): reproducible, observable, decidable. |
| MUST | Ask where the cases live before writing the first file, and keep using the answer (step 0). |
| NEVER | Fill a gap in a criterion with your own guess. An ambiguous or untestable criterion is a question for whoever owns the story. |
| NEVER | Record results in the case file: no status, no "passed", no execution date. Results belong in the tracker or the release notes. |
| NEVER | Reuse or renumber a `TC-<nnn>`. A deleted case leaves its number unused. |
| NEVER | Write to Jira or any tracker. Stories are only read. |

## Reference Loading

| Reference | Load when | Covers |
| --- | --- | --- |
| [Test-case format](./references/test-case-format.md) | Before checking criteria for testability (step 2), and before writing or editing any case | The file's skeleton, every field and its values, the three thresholds, a worked example |
| [Choosing the test level](./references/choosing-test-level.md) | Before setting any case's `Level` | The decision tree, the levels table, where developer work ends and tester work begins |
| [Case types](./references/case-types.md) | Before writing the cases of one criterion | The checklist of cases each kind of criterion needs |

## Steps

```text
Test cases:
- [ ] 0. Location found or agreed
- [ ] 1. Stories read, criteria numbered
- [ ] 2. Criteria checked for testability; questions raised
- [ ] 3. Cases written, each with its level
- [ ] 4. Existing tests found -> Automated by
- [ ] 5. Coverage, pyramid and automation gaps checked
- [ ] 6. Handed over
```

0. **Find where cases live.** Read the knowledge base's `CLAUDE.md`, the
   `docs/quality/README.md` line that records the location, and look for test cases
   elsewhere (a `tests/` folder of written cases, another docs folder, a test
   management tool named in the docs); automated test code is not such a place. When
   cases already exist somewhere, stop, say what was found and ask whether to add to
   that place or move its cases to a new one: never start a second place beside the
   first. When nothing is recorded, ask where to keep them, proposing
   `docs/quality/test-cases/`, one file per feature or epic. Either way, record the
   answer as one line in `docs/quality/README.md` so the question is asked once per
   project.
1. **Read the stories** from the knowledge base's backlog file, or from Jira through
   an Atlassian MCP server, read-only. Number each story's criteria top to bottom,
   as written: the third is `PROJ-123#3`, or `Story 1.1#3` before the story has a key.
2. **Check each criterion against the three thresholds** before writing a case for
   it. One that fails is a question: raise it in the project's register of open
   questions (`/tsh-product-management:managing-open-questions`, if installed,
   following its rules for cards, with QA as who raised it); with no register, write
   the question in full in a `Not covered:` note. A criterion testable only in part
   gets cases for that part and a `Not covered:` note for the rest. In the handover,
   give the number of questions, and list them only when asked.
3. **Write the cases**, criterion by criterion, with the checklist in
   [case-types.md](./references/case-types.md) and the level from
   [choosing-test-level.md](./references/choosing-test-level.md). A case may cite
   several criteria when one check shows them all. Number new cases after the highest
   `TC-<nnn>` in the file.
4. **Find existing tests.** For every case above `manual`, search the code
   repositories the session can read for a test that checks the same behaviour, and
   write `Automated by: <path:line> — "<test name>"`. Write a path only after reading
   the test; when unsure, leave the field out.
5. **Check coverage.** Build the table criterion → cases, and count the cases per
   level. Fix every criterion with neither a case nor a `Not covered:` note, every
   case citing a criterion the story does not have, and every duplicated `TC-<nnn>`.
6. **Hand over** in the shape under Reporting.

**When a story's criteria change**, re-read the story and go through every case that
cites it: say for each whether the change affects it and why, propose the edit, and
let the person confirm before writing. Never conclude "nothing changed" silently.

## Reporting

```text
Test cases — <feature>: <file path>
<n> stories, <n> criteria: <n> covered (<n> in part), <n> Not covered, <n> questions raised
Pyramid: unit <n> · integration <n> · e2e <n> · manual <n>
Automation gaps (no "Automated by"): TC-…, TC-… -> to agree with the developers
Manual cases to run: TC-…, by priority
```

The automation gaps are for the tester to go through with the developers; the team
decides what enters its backlog. The pyramid is a picture for that conversation, not
a norm: a project tested late has more manual cases.
