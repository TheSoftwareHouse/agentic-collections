---
name: writing-test-cases
description: "Writes test cases from a story's acceptance criteria into the project's knowledge base: each case cites the criterion it checks (PROJ-123#2), is positive, negative or boundary, and carries the lowest test level that shows the behaviour — unit, integration, e2e or manual — so developers automate most of them and a tester runs only the manual ones. Ends with coverage per criterion, the test pyramid and the automation gaps for developers. Use when test cases or test coverage for stories are asked for, by a tester or anyone on the team. Writing the automated test code is writing-playwright-e2e-tests."
when_to_use: "Trigger on: 'write test cases for PROJ-123', 'which test cases does this story need', 'what should be tested and at which level', test scenarios from acceptance criteria, the test cases of a feature or an epic, checking that every acceptance criterion has a case, deciding which checks stay manual and which get automated, updating cases after a story's criteria changed. Writing Playwright or unit test code is a test-code skill; an implementation plan with tasks is creating-implementation-plans; a failed case to write up is reporting-defects."
---

# Writing Test Cases

A test-case file is done when every acceptance criterion of its stories has a case
or a note saying why not, every case says which criterion it checks and at which
level, and anyone can run a manual case and reach the same verdict. The file outlives
the release: it is the regression list.

## Applicability and Precedence

A project's own skills or rules for test cases, named in its `CLAUDE.md`, come
first: follow them, and use this skill only for what they leave out. A project's own
test-case format, location, case IDs and form of criterion reference outrank this
skill's defaults (step 0). Every case still carries its criterion and its level;
when the format has no place for the level, or is synced to a test management tool,
ask before adding a field. Write cases in the language the project's stories use,
and talk to the person in theirs.

The file is the input for the tests: a developer automates each `gap` row, and each
`not built` row with its code, from its `Check`, with the case's ID in the test name;
`writing-playwright-e2e-tests` takes the `e2e` blocks as its scenarios; a tester runs
the `manual` ones. A case that fails when run goes to `reporting-defects`.

## Non-negotiable Rules

| Severity | Rule |
| --- | --- |
| MUST | Cite the source of every case: its criterion, in the project's form or by default `Criterion: PROJ-123#2` (`Story 1.1#2` before the story is in Jira), or `Source: <document, place>` for a case no criterion asks for. |
| MUST | Give every case the lowest level that shows its behaviour ([choosing-test-level.md](./references/choosing-test-level.md)); an `e2e` or `manual` case also says why in `Why this level`. |
| MUST | Give every criterion at least one case, or a `Not covered:` note with the reason and who covers it instead. |
| MUST | Make every case pass the three thresholds in [test-case-format.md](./references/test-case-format.md): reproducible, observable, decidable. |
| MUST | Use the place where the project's cases already live; when there is none, ask before writing the first file, and keep using the answer (step 0). |
| NEVER | Fill a gap in a criterion with your own guess. An ambiguous or untestable criterion is a question for whoever owns the story. |
| NEVER | Record results in the case file: no status, no "passed", no execution date. Results belong in the tracker or the release notes. |
| NEVER | Reuse or renumber a case ID (`TC-<nnn>` by default). A deleted case leaves its number unused. |
| NEVER | Write to Jira or any tracker. Stories are only read. |

## Reference Loading

| Reference | Load when | Covers |
| --- | --- | --- |
| [Test-case format](./references/test-case-format.md) | Before checking criteria for testability (step 2), and before writing, editing or proposing any case | The file's skeleton: a table row per `unit` and `integration` case, a block per `e2e` and `manual` case, the `In code` values, the three thresholds, a worked example |
| [Choosing the test level](./references/choosing-test-level.md) | Before setting or proposing any case's `Level` | The decision tree, the levels table, where developer work ends and tester work begins, how a case with no existing test is sorted |
| [Case types](./references/case-types.md) | Before writing the cases of one criterion | The checklist of cases each kind of criterion needs, and when a rule from outside the story gets a case |

## Steps

```text
Test cases:
- [ ] 0. Location found or agreed
- [ ] 1. Stories read, criteria numbered
- [ ] 2. Criteria checked for testability; questions raised
- [ ] 3. Cases written, each with its level
- [ ] 4. Existing tests found -> In code
- [ ] 5. Coverage, pyramid and automation gaps checked
- [ ] 6. Handed over
```

0. **Find where cases live.** Read the knowledge base's `CLAUDE.md` and the README
   of its quality or QA space (`docs/quality/README.md` by default), and look for
   written test cases (a docs folder, a `tests/` folder of written cases, a test
   management tool named in the docs); automated test code is not such a place.
   Written cases are quality documents, not test code: a space rule that keeps "the
   tests themselves" in the code repositories is about test code. When the space
   rules out written cases too, ask where they go.
   - **Location recorded** in that README or in `CLAUDE.md`: use it and its format.
   - **Cases found, location not recorded:** stop, say what was found, and ask whether
     to add to that place or move its cases to a new one.
   - **Nothing recorded and no cases:** ask where to keep them, proposing one file per
     feature or epic flat in the quality space, such as
     `docs/quality/test-cases-sign-up.md`.

   Record an answer as one line in that README, so the question is asked once per
   project. Never start a second place beside the first. When the requested stories
   already have cases, go to **Review existing cases** below instead of writing them
   again.

   **Every write goes one way.** In a project knowledge base (a `<project>-context`
   repository), hand the case file and the README line to
   `/tsh-product-management:writing-project-knowledge` as one change if it is
   installed: it works on a separate branch, asks before each step and names the
   space's owner, who reviews the change. Without it, or in any other repository,
   write in the working tree, name the owner from the space's `CLAUDE.md` when it has
   one, and leave committing to the person.
1. **Read the stories** from the backlog file the person names or the project's docs
   record, such as the `extracted-tasks.md` or `jira-tasks.md` a business-analysis
   session left under `specifications/`, or from Jira through an Atlassian MCP
   server, read-only. Number each story's criteria top to bottom, as written: the
   third is `PROJ-123#3`, or `Story 1.1#3` before the story has a key; a lettered
   part, `PROJ-123#1c`, is an address inside criterion 1, which counts once. A
   criterion marked as replaced no longer counts; one replaced in part counts for the
   part still in force. A `Changelog` entry that changes a criterion overrides it.
2. **Check each criterion against the three thresholds** before writing a case for
   it. One that fails is a question: raise it in the project's register of open
   questions, the one its docs name for the story, following that register's rules
   and with QA as who raised it; with no register, write the question in full in a
   `Not covered:` note. A criterion testable only in part gets cases for that part
   and a `Not covered:` note for the rest. In the handover, give the number of
   questions, and list them only when asked.
3. **Write the cases**, criterion by criterion, with the checklist in
   [case-types.md](./references/case-types.md) and the level from
   [choosing-test-level.md](./references/choosing-test-level.md): a `unit` or
   `integration` case is a table row, an `e2e` or `manual` case a block with steps.
   A case may cite several criteria when one check shows them all. A rule from
   outside the story gets a case only as case-types.md allows. Number each new case
   after the highest ID used in its series, in every file listing the project's IDs.
4. **Find existing tests.** For every case at a level other than `manual`, search
   the code the session can read, its ID in test names first, for a test of the same
   behaviour, and give the case its `In code` value (choosing-test-level.md):
   `tested` with the test's `path:line` and name, `gap`, `not built` or
   `contradicted`. Write `tested` only after reading the test; when unsure, `gap`.
5. **Check coverage.** Build the table criterion → cases (show it only when asked:
   the file's rows already carry it), and count the cases per level. Fix every criterion with neither a case nor a `Not covered:` note, every
   case citing a criterion the story does not have, and every duplicated case ID.
6. **Hand over** in the shape under Reporting.

**Review existing cases** when the stories already have cases, or their criteria
changed. Read the stories and their cases, and map each case to the criteria it cites.
No copy of a criterion's text is kept, so compare what each case checks with what
the criterion at its address says now. Report the criteria with no case, the cases
citing a criterion the story does not have, the cases that no longer match the
criterion at their address (its text changed, or a criterion added or removed above
it moved the numbers) with what differs, and the cases with no level. Read the code
again and update each `In code` value and the date in the file's header. When the
format has no place for a level, say so and ask whether to add one, and leave the
pyramid and the automation gaps out until it has. Propose the missing cases and the
edits; write only the ones the person confirms. Never conclude "nothing changed"
silently.

## Reporting

```text
Test cases — <feature>: <file path>
<n> stories, <n> criteria: <n> covered (<n> in part), <n> Not covered, <n> questions raised
Pyramid: unit <n> · integration <n> (API <n>, screen <n>, <other part> <n>) · e2e <n> · manual <n> · <n> of them from a Source, not a criterion
Automation gaps (In code: gap): TC-…, TC-… -> to agree with the developers
Not built yet: TC-…, TC-… -> their tests come with the code
Contradicted in the code: TC-… (<path:line>, what differs) -> for the story's owner and the developers
Manual cases to run: TC-…, by priority
```

The automation gaps are for the tester to go through with the developers; the team
decides what enters its backlog, and a plan for the story's work takes the `gap` and
`not built` rows as the tests of its tasks. The pyramid is a picture for that
conversation, not a norm: a project tested late has more manual cases.
