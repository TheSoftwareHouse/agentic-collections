---
title: Writing Test Cases
sidebar_label: writing-test-cases
sidebar_position: 4
description: Writes test cases from a story's acceptance criteria, each citing its criterion and placed at the lowest test level that shows the behaviour, then reports coverage per criterion, the test pyramid and the automation gaps for developers.
sources:
  - plugins/tsh-product-testing/skills/writing-test-cases/SKILL.md
  - plugins/tsh-product-testing/skills/writing-test-cases/references/
  - plugins/tsh-product-management/skills/writing-project-knowledge/SKILL.md
sources_hash: "8c911cd3dfbe513dd54e120ac4190f34255711afae48a079af65ae5f474a7b87"
---

# Writing Test Cases

**Plugin:** [`tsh-product-testing`](/docs/plugins/tsh-product-testing/)  
**Invoke:** `/tsh-product-testing:writing-test-cases` (Claude also loads it when the work matches its description)  
**Used by:** no agent preloads it and no skill delegates to it.

Writes test cases from a story's acceptance criteria into the project's knowledge base. Each case cites the criterion it checks, is positive, negative or boundary, and sits at the lowest test level that shows the behaviour, so developers automate most cases and a tester runs only the manual ones. The file outlives the release as the regression list. A project's own skills or rules for test cases come first, and the skill fills only what they leave out. A project's own format, location, case IDs and form of criterion reference outrank the skill's defaults, and every case still carries its criterion and level; when the format has no place for the level, or is synced to a test management tool, the skill asks before adding a field. Cases are written in the language the project's stories use.

## Test cases or test code

The skill writes the cases and decides their level. Writing the automated tests is [`writing-playwright-e2e-tests`](/docs/plugins/tsh-product-testing/skills/writing-playwright-e2e-tests) for `e2e`, and the project's own unit and integration test conventions below that. A case that fails when run goes to [`reporting-defects`](/docs/plugins/tsh-product-testing/skills/reporting-defects).

## Key Areas

| Area | Coverage |
| :-- | :-- |
| **Where cases live** | A location recorded in the quality space's README or in `CLAUDE.md` is used as it is. When the skill finds cases but no recorded location, it asks whether to add to that place or move them; when it finds neither, it asks where to keep them, proposing one file per feature or epic flat in `docs/quality/`. An answer is recorded in that README, so the question is asked once per project. In a project knowledge base, the skill is designed to hand every write to [`writing-project-knowledge`](/docs/plugins/tsh-product-management/skills/writing-project-knowledge) when it is installed, as one change on a separate branch reviewed by the space's owner (no eval has run this route yet); otherwise the skill writes in the working tree and leaves committing to the person |
| **Criterion address** | Criteria are numbered top to bottom as written: the third is `PROJ-123#3`, or `Story 1.1#3` before the story has a Jira key. A case no criterion asks for cites a `Source` instead |
| **Test level** | `unit`, `integration`, `e2e` or `manual`, chosen with a decision tree: the lowest level that shows the behaviour, with one sentence saying why. `manual` means not automated; every other level means automated at that level |
| **Case types** | A checklist per kind of criterion: validation, limits, refusals, state changes, roles, messages sent, lists and shown text, plus dependency failure and concurrency for `critical` and `high` stories when a source says what should happen; when none does, the gap is named once in the handover |
| **Quality of a case** | Three thresholds: reproducible, observable, decidable. A criterion that cannot meet them becomes a question for the story's owner, not a guess; one testable only in part gets cases for that part and a note for the rest |
| **Existing tests** | For a case above `manual`, the test that already covers it is recorded as `Automated by`, only after the skill has read it. A missing one is an automation gap |

## Non-negotiable rules

| Severity | Rule |
| :-- | :-- |
| MUST | Cite the source of every case: a criterion address, or a named document |
| MUST | Give every case the lowest level that shows its behaviour, with the reason |
| MUST | Give every criterion at least one case, or a `Not covered:` note with the reason and who covers it |
| MUST | Make every case reproducible, observable and decidable |
| MUST | Use the place where the project's cases already live; when there is none, ask before writing the first file, and keep using the answer |
| NEVER | Fill a gap in a criterion with a guess |
| NEVER | Record results in the case file |
| NEVER | Reuse or renumber a case number |
| NEVER | Write to Jira or any tracker; stories are only read |

## How it works

1. Find where the cases live, or agree it and record it. When the requested stories already have cases, review them instead of writing them again (below).
2. Read the stories from the knowledge base's backlog file, or from Jira through an Atlassian MCP server, read-only, and number each story's criteria.
3. Check each criterion against the three thresholds. One that fails becomes a question in the project's register of open questions, the one its docs name for the story, or, with no register, a `Not covered:` note holding the question in full.
4. Write the cases criterion by criterion, with the case-type checklist and the level from the decision tree.
5. Search the code repositories the session can read for tests that already cover a case, and record them.
6. Check coverage: every criterion has a case or a note, no case cites a criterion the story lacks, no case number repeats.

When the stories already have cases, or their criteria changed, the skill reviews them: it maps each case to the criteria it cites and reports the criteria with no case, the cases citing a criterion the story lacks, the cases whose criterion changed and whether each is affected, and the cases with no level; when the format has no place for a level, it asks whether to add one. It proposes the missing cases and edits, and writes only those the person confirms.

The skill ends with the file path, the coverage counts (criteria covered, covered in part and not covered, and questions raised), the number of cases per level, the automation gaps and the manual cases to run by priority. The automation gaps are for the tester to go through with the developers, and the team decides what enters its backlog. The pyramid is a picture for that conversation, not a norm: a project tested late has more manual cases.

## References

The skill loads these on demand:

| Reference | Loaded when |
| :-- | :-- |
| Test-case format | Before writing or editing any case. It holds the file's skeleton, every field, the three thresholds and a worked example |
| Choosing the test level | Before setting any case's level. It holds the decision tree, the levels table and where developer work ends |
| Case types | Before writing the cases of one criterion |

## Related skills

- [`writing-playwright-e2e-tests`](/docs/plugins/tsh-product-testing/skills/writing-playwright-e2e-tests): writes the Playwright tests for the `e2e` cases.
- [`reporting-defects`](/docs/plugins/tsh-product-testing/skills/reporting-defects): writes up a case that failed.
- [`writing-project-knowledge`](/docs/plugins/tsh-product-management/skills/writing-project-knowledge) in `tsh-product-management`: carries every write into a project knowledge base, when installed.

## Source

[`plugins/tsh-product-testing/skills/writing-test-cases/SKILL.md`](https://github.com/TheSoftwareHouse/agentic-collections/blob/main/plugins/tsh-product-testing/skills/writing-test-cases/SKILL.md)
