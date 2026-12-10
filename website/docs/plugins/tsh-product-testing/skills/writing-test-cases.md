---
title: Writing Test Cases
sidebar_label: writing-test-cases
sidebar_position: 4
description: Writes test cases from a story's acceptance criteria, each citing its criterion and placed at the lowest test level that shows the behaviour, then reports coverage per criterion, the test pyramid and the automation gaps for developers.
sources:
  - plugins/tsh-product-testing/skills/writing-test-cases/SKILL.md
  - plugins/tsh-product-testing/skills/writing-test-cases/references/
  - plugins/tsh-product-management/skills/writing-project-knowledge/SKILL.md
  - plugins/tsh-product-testing/skills/writing-playwright-e2e-tests/SKILL.md
  - plugins/tsh-product-testing/agents/e2e-engineer.md
sources_hash: "c9ae11aa6d313d75fde588423b9bb059690c6eab330b87aeb90c3b2a9c6282fa"
---

# Writing Test Cases

**Plugin:** [`tsh-product-testing`](/docs/plugins/tsh-product-testing/)  
**Invoke:** `/tsh-product-testing:writing-test-cases` (Claude also loads it when the work matches its description)  
**Used by:** [`writing-playwright-e2e-tests`](/docs/plugins/tsh-product-testing/skills/writing-playwright-e2e-tests) and `e2e-engineer` name it as where their scenarios come from when its `e2e` cases exist. No agent preloads it and no skill delegates to it.

Writes test cases from a story's acceptance criteria into the project's knowledge base. Each case cites the criterion it checks, is positive, negative or boundary, and sits at the lowest test level that shows the behaviour, so developers automate most cases and a tester runs only the manual ones. The file outlives the release as the regression list. A project's own skills or rules for test cases come first, and the skill fills only what they leave out. A project's own format, location, case IDs and form of criterion reference outrank the skill's defaults, and every case still carries its criterion and level; when the format has no place for the level, or is synced to a test management tool, the skill asks before adding a field. Cases are written in the language the project's stories use.

## Test cases or test code

The skill writes the cases and decides their level, and the file is the input for the tests. A developer automates each `gap` row, and each `not built` row with its code, from the row's check, with the case's ID in the test name; a plan for the story's work takes those rows as the tests of its tasks. [`writing-playwright-e2e-tests`](/docs/plugins/tsh-product-testing/skills/writing-playwright-e2e-tests) and `e2e-engineer` take the `e2e` cases as their scenarios, a tester runs the `manual` ones, and a case that fails when run goes to [`reporting-defects`](/docs/plugins/tsh-product-testing/skills/reporting-defects).

## Key Areas

| Area | Coverage |
| :-- | :-- |
| **Where cases live** | A location recorded in the quality space's README or in `CLAUDE.md` is used as it is. When the skill finds cases but no recorded location, it asks whether to add to that place or move them; when it finds neither, it asks where to keep them, proposing one file per feature or epic flat in `docs/quality/`. Written cases count as quality documents, not test code, so a space rule that keeps the tests themselves in the code repositories does not exclude them; when the space rules out written cases too, the skill asks where they go. An answer is recorded in that README, so the question is asked once per project. In a project knowledge base, the skill is designed to hand every write to [`writing-project-knowledge`](/docs/plugins/tsh-product-management/skills/writing-project-knowledge) when it is installed, as one change on a separate branch reviewed by the space's owner (no eval has run this route yet); otherwise the skill writes in the working tree and leaves committing to the person |
| **Criterion address** | Criteria are numbered top to bottom as written: the third is `PROJ-123#3`, or `Story 1.1#3` before the story has a Jira key. A case no criterion asks for cites a `Source` instead |
| **Test level** | `unit`, `integration`, `e2e` or `manual`, chosen with a decision tree: the lowest level that shows the behaviour. `manual` means not automated; every other level means automated at that level. An `integration` case names the part it tests, such as `integration (API)` or `integration (screen)`, so the pyramid counts each apart |
| **Case types** | A checklist per kind of criterion: validation, limits, refusals, state changes, roles, messages sent, lists and shown text, plus dependency failure and concurrency for `critical` and `high` stories when a source says what should happen; when none does, the gap is named once in the handover. Cases come from the story's criteria and what the story cites: a rule the project applies to every story, such as accessibility, gets a case only when the story cites it or the quality space's README lists it |
| **File format** | One section per story. Its `unit` and `integration` cases are rows of one table: criterion, type, level, a `GIVEN … WHEN … THEN` check and what the code holds for it. Each `e2e` and `manual` case is a block with preconditions, at most eight steps and one sentence on why it sits at that level. The file's first line says when the stories and the code were read |
| **Quality of a case** | Three thresholds: reproducible, observable, decidable. A criterion that cannot meet them becomes a question for the story's owner, not a guess; one testable only in part gets cases for that part and a note for the rest |
| **Existing tests** | Every case at a level other than `manual` records what the code holds for it: `tested`, with the test the skill has read; a `gap` when the behaviour is built and untested; `not built` when the code does not exist; or `contradicted` when a test or the code expects the opposite of the criterion, with the place. The skill never decides which side of a contradiction is right |

## Non-negotiable rules

| Severity | Rule |
| :-- | :-- |
| MUST | Cite the source of every case: a criterion address, or a named document |
| MUST | Give every case the lowest level that shows its behaviour; an `e2e` or `manual` case says why |
| MUST | Give every criterion at least one case, or a `Not covered:` note with the reason and who covers it |
| MUST | Make every case reproducible, observable and decidable |
| MUST | Use the place where the project's cases already live; when there is none, ask before writing the first file, and keep using the answer |
| NEVER | Fill a gap in a criterion with a guess |
| NEVER | Record results in the case file |
| NEVER | Reuse or renumber a case number |
| NEVER | Write to Jira or any tracker; stories are only read |

## How it works

1. Find where the cases live, or agree it and record it. When the requested stories already have cases, review them instead of writing them again (below).
2. Read the stories from the backlog file the person names or the project's docs record, such as the `extracted-tasks.md` or `jira-tasks.md` a business-analysis session left under `specifications/`, or from Jira through an Atlassian MCP server, read-only, and number each story's criteria. An entry under `h2. Changelog` at the end of a story's description overrides the criterion it changes; the issue's history in Jira does not.
3. Check each criterion against the three thresholds. One that fails becomes a question in the project's register of open questions, the one its docs name for the story, raised through `managing-open-questions` from `tsh-product-management` when it is installed. Before the backlog passes Gate 1, or with no register, it is a `Not covered:` note holding the question in full. In a project knowledge base that skill keeps the register on a branch of its own; without it, the questions join the change that writes the case file.
4. Write the cases criterion by criterion, with the case-type checklist and the level from the decision tree.
5. Search the code repositories the session can read for tests that already cover a case, and mark each case tested, a gap, not built or contradicted in the code.
6. Check coverage: every criterion has a case or a note, no case cites a criterion the story lacks, no case number repeats.

When the stories already have cases, or their criteria changed, the skill reviews them: it maps each case to the criteria it cites and, keeping no copy of a criterion's text, compares what each case checks with what the criterion at its address says now. It reports the criteria with no case, the cases citing a criterion the story lacks, the cases that no longer match the criterion at their address (its text changed, or a criterion added or removed above it moved the numbers) with what differs, and the cases with no level, and reads the code again for what each case's code holds; when the format has no place for a level, it asks whether to add one. It proposes the missing cases and edits, the new code values and the header's date among them, and writes only those the person confirms.

The skill ends with the file path, the coverage counts (criteria covered, covered in part and not covered, and questions raised), the number of cases per level with `integration` split by part, such as API and screen, and the number of cases that cite a `Source` instead of a criterion, the automation gaps, the cases not built yet, the cases contradicted in the code with the `path:line` and what differs, and the manual cases to run by priority. With no code repository to read, it says the search was not possible instead. The automation gaps are for the tester to go through with the developers, and the team decides what enters its backlog; a contradiction goes to the story's owner and the developers. The pyramid is a picture for that conversation, not a norm: a project tested late has more manual cases.

## References

The skill loads these on demand:

| Reference | Loaded when |
| :-- | :-- |
| Test-case format | Before writing or editing any case. It holds the file's skeleton, every field, the three thresholds and a worked example |
| Choosing the test level | Before setting any case's level. It holds the decision tree, the levels table, where developer work ends and how a case with no existing test is sorted |
| Case types | Before writing the cases of one criterion. It also says when a rule from outside the story gets a case |

## Related skills

- [`writing-playwright-e2e-tests`](/docs/plugins/tsh-product-testing/skills/writing-playwright-e2e-tests): writes the Playwright tests for the `e2e` cases.
- [`reporting-defects`](/docs/plugins/tsh-product-testing/skills/reporting-defects): writes up a case that failed.
- [`writing-project-knowledge`](/docs/plugins/tsh-product-management/skills/writing-project-knowledge) in `tsh-product-management`: carries every write into a project knowledge base, when installed.

## Source

[`plugins/tsh-product-testing/skills/writing-test-cases/SKILL.md`](https://github.com/TheSoftwareHouse/agentic-collections/blob/main/plugins/tsh-product-testing/skills/writing-test-cases/SKILL.md)
