---
title: Reporting Defects
sidebar_label: reporting-defects
sidebar_position: 3
description: Writes up an observed failure as a defect report that quotes the acceptance criterion it breaks, holds only what was observed, carries a severity justified by impact, and is filed in Jira only after an explicit yes.
sources:
  - plugins/tsh-product-testing/skills/reporting-defects/SKILL.md
  - plugins/tsh-product-testing/skills/reporting-defects/references/
  - plugins/tsh-product-testing/skills/writing-test-cases/SKILL.md
  - plugins/tsh-product-management/hooks/guard-jira-write.mjs
sources_hash: "2003aa1aa1cc5b4a99ca8eee53cbd6c49e3e632c002e2684d4882fd8fabd0190"
---

# Reporting Defects

**Plugin:** [`tsh-product-testing`](/docs/plugins/tsh-product-testing/)  
**Invoke:** `/tsh-product-testing:reporting-defects` (Claude also loads it when the work matches its description)  
**Used by:** [`writing-test-cases`](/docs/plugins/tsh-product-testing/skills/writing-test-cases) names it as where a case that fails when run goes. No agent preloads it.

Writes up a defect someone observed, a test case that failed during manual execution or wrong behaviour seen on a test environment, as a report a developer who has never seen the problem can reproduce. Everything in the report comes from what the person observed. The project's own defect template, fields and severity scale outrank the skill's defaults; a partial list of fields or level names is added to the skill's template. The report is written in the language the project's tracker uses, and the skill talks to the person in theirs.

## Write up or fix

The skill writes the report and, after a yes, files it. Finding the cause and fixing it belongs to [`debugging-code`](/docs/plugins/tsh-product-engineering/skills/debugging-code) in `tsh-product-engineering`.

## Key Areas

| Area | Coverage |
| :-- | :-- |
| **Triage** | Before writing, the failure is sorted into one of five outcomes. Only a product defect becomes a report; a test case error goes to a fix of the case, an environment or test data problem to the team and a retry, and intended or unclear behaviour to the project's register of open questions. In a project knowledge base, a fix to a case goes through `writing-project-knowledge` and a question through `managing-open-questions` |
| **Expected and Actual** | Expected is quoted from its source: the acceptance criterion (`PROJ-123#4`), the test case, or a named document. When an entry under `h2. Changelog` at the end of the story's description changes the criterion, the entry is quoted instead; the issue's history in Jira is not such an entry. Actual holds only what was seen or pasted, copied rather than paraphrased |
| **Severity** | Critical, High, Medium or Low from a matrix by impact, argued in a one-sentence Impact line. When it sits between two levels, both are shown and the person chooses. Priority stays the team's decision |
| **Evidence** | Paths or links only, with tokens, passwords, cookies and personal data removed |
| **Regression test** | A suggestion of the lowest test level, unit, integration or e2e, that would have caught the defect |
| **Filing in Jira** | Through the Atlassian MCP server: the project and its Bug type read first, a duplicate search, then one create after an explicit yes for that report, and the issue read back. Never an edit, transition, comment or link on an existing issue |

## Non-negotiable rules

| Severity | Rule |
| :-- | :-- |
| MUST | Put in Actual only what the person saw or pasted; ask for the screenshot, the response or the log line when it is missing |
| MUST | Quote Expected from its source; with no source, it is a question, not a defect |
| MUST | Triage before writing |
| MUST | Set severity from impact with the matrix, and state the impact in one sentence |
| MUST | Remove secrets and personal data from evidence |
| NEVER | Change Expected to fit Actual, or soften Actual to fit Expected |
| NEVER | Write "reproduces always" after one try |
| NEVER | Write to Jira without an explicit yes for this one report; the only write is creating one new issue |
| NEVER | Work around a hook or permission that refuses a Jira write; say what refused it and hand over the report as text |

## How it works

1. Gather the observation: what was done, with which data, where, when and how often. Anything missing is asked for in one message, while the draft marks each gap `[to confirm: …]`. A cause the person suspects stays out of the report, as a lead for whoever looks for the cause.
2. Find Expected: the test case's criterion, quoted word for word from the story in the backlog file the project's docs name or in Jira, or the document that says what should happen. It asks for the wording only when neither holds the story.
3. Triage the failure into one of the five outcomes. Only a product defect continues; when the evidence does not separate two outcomes, the skill asks.
4. Set severity and impact from the matrix.
5. Write the report from the template, including where a regression test belongs.
6. Search the knowledge base for the same deviation already recorded, such as a known-discrepancy note on the test case, an open question or a to-do list, and, when an Atlassian MCP server is in the session, Jira. Show anything found and ask whether to file anyway.
7. With no Atlassian server, or while a gap is still to confirm, hand the report over as text. Otherwise show the whole report and ask whether to create a Bug in the project. On a yes, create one issue, read it back and give its key and link. On a no, or when a write is refused, hand the report over as text.

The skill ends with one line per report, its title, severity and Jira key, why it was not filed, or what the draft waits on, and lists separately what the triage sent elsewhere. The Jira write guard in `tsh-product-management` may refuse the create: it reads a `jira-tasks.md`, `extracted-tasks.md` or `.gates.md` in the working folder, outside `sessions/`, as a business-analysis session in progress, even when the file is only the backlog the stories come from. With no `.gates.md` beside the backlog there is no Gate 2 to wait for. The skill then quotes the refusal, names the ways out (file the Bug by hand, or the business analyst archives the session's files once no session is running) and hands the report over as text.

## References

The skill loads these on demand:

| Reference | Loaded when |
| :-- | :-- |
| Defect report template | Before writing any report, and before choosing a severity. It holds the sections, the severity matrix and a worked example |
| Filing in Jira | Before searching Jira for duplicates or calling any Jira tool |

## Related skills

- [`writing-test-cases`](/docs/plugins/tsh-product-testing/skills/writing-test-cases): writes the cases a failed run comes from, each with the criterion the report quotes.
- [`debugging-code`](/docs/plugins/tsh-product-engineering/skills/debugging-code): finds and fixes the cause of the defect in code.

## Source

[`plugins/tsh-product-testing/skills/reporting-defects/SKILL.md`](https://github.com/TheSoftwareHouse/agentic-collections/blob/main/plugins/tsh-product-testing/skills/reporting-defects/SKILL.md)
