---
name: reporting-defects
description: "Writes up an observed defect — a case that failed when run by hand, or wrong behaviour seen on staging or another shared environment — as a report a developer can act on: steps, the expected behaviour quoted from its acceptance criterion, what was seen, and a severity from its impact. Files it in Jira as a Bug only after an explicit yes. Use when a bug needs writing up or filing. Finding and fixing the cause in code is tsh-product-engineering's debugging-code."
when_to_use: "Trigger on: 'this test case failed', 'write up this bug', 'file this in Jira as a bug', a failed check on staging, a response or screenshot that differs from what the story says, choosing a bug's severity. Fixing the bug or tracing its cause in code is debugging-code; automating a check for it is the developers' work."
---

# Reporting Defects

A report is done when a developer who has never seen the problem can reproduce it,
knows what should have happened and why, and knows how much it matters. Everything
in it comes from what the person observed. A report that guesses sends a developer
after the guess.

## Applicability and Precedence

The project's own defect template, fields and severity scale outrank this skill's
defaults: look for them in the knowledge base (`docs/quality/` when the project has
one) and in the tracker's Bug issue type before writing. A partial list of fields or
level names still counts: keep this template and add their fields, and use their
names for the levels. Write the report in the language the project's tracker uses
(when it cannot be read, the language of the project's documents), and talk to the
person in theirs.

This skill writes the report and, after a yes, files it. It does not find the cause
or fix it: that is `debugging-code` in `tsh-product-engineering`, if installed.

## Non-negotiable Rules

| Severity | Rule |
| --- | --- |
| MUST | Put in **Actual** only what the person saw or pasted: the message text, the status code and response body, the screen state, copied rather than paraphrased. When it is missing, ask for the screenshot, the response or the log line. |
| MUST | Quote **Expected** from its source in its own words, in quotation marks: the acceptance criterion (`PROJ-123#4, "…"`), the test case, or a named document. An address alone is not a quote. With no source, it is a question, not a defect. |
| MUST | Triage before writing. Only a product defect becomes a report; the other four outcomes go where they belong (step 3). |
| MUST | Set severity from impact with the matrix in [the template](./references/defect-report-template.md), and state the impact in one sentence. |
| MUST | Remove secrets and personal data from evidence: tokens, passwords, cookies, e-mail addresses and names of real users. |
| NEVER | Change **Expected** to fit **Actual**, or soften **Actual** to fit **Expected**. |
| NEVER | Write "reproduces always" after one try. Record what is known: `always`, `<n> of <m> tries` or `once`. |
| NEVER | Write to Jira without an explicit yes for this one report. The only write is creating one new issue: never edit, transition, comment on or link an existing issue. |
| NEVER | Work around a hook or permission that refuses a Jira write. Say what refused it and hand over the report as text. |

## Reference Loading

| Reference | Load when | Covers |
| --- | --- | --- |
| [Defect report template](./references/defect-report-template.md) | Before writing any report, and before choosing a severity | The report's sections, what goes in each, the severity matrix, a worked example |
| [Filing in Jira](./references/filing-in-jira.md) | Before searching Jira for duplicates or calling any Jira tool | Finding the project and the Bug type, the duplicate search, the one create, reading it back, what to do when a write is refused |

## Steps

```text
Defect report:
- [ ] 1. Observation gathered
- [ ] 2. Expected found and quoted
- [ ] 3. Triaged: product defect?
- [ ] 4. Severity and impact set
- [ ] 5. Report written
- [ ] 6. Duplicates checked (if Jira is reachable)
- [ ] 7. Filed after a yes, or handed over as text
```

1. **Gather the observation** from `$ARGUMENTS` and the conversation: what was done,
   with which data, where (environment, build or commit, browser or device), when,
   and how often it happened. If nothing was described, ask what was seen before
   doing anything else. Ask for everything missing in one message, not one question
   at a time; meanwhile draft the report with each gap marked `[to confirm: …]`. A
   cause the person suspects stays out of the report: tell them it is a lead for
   whoever looks for the cause.
2. **Find Expected.** When the failure comes from a test case, take its `Criterion`
   and the case's expected result. Find the story where the project keeps it: the
   backlog file its `CLAUDE.md` or docs name, such as a `jira-tasks.md` or
   `extracted-tasks.md` under `specifications/`, or Jira through an Atlassian MCP
   server, read-only. Copy the criterion's words into **Expected** in quotation marks
   after its address; ask for them only when none of these holds the story. When an
   entry under `h2. Changelog`, the last section of the story's description, changes
   that criterion, quote the entry instead; the issue's history in Jira is not one.
   Otherwise find the criterion or document that says what should happen, and copy
   its words the same way.
3. **Triage.** Decide which of these the failure is, and say why:

   | Outcome | Where it goes |
   | --- | --- |
   | **Product defect**: the product does not do what its source says | This report |
   | **Test case error**: the case's steps or expected result are wrong | A fix to the test case, not a bug |
   | **Environment**: the environment was down, misconfigured or on the wrong build | A note to the team; retry when fixed |
   | **Test data**: the data was missing, stale or set up wrongly | A fix to the data; retry |
   | **Intended or unclear behaviour**: the product does what someone decided, or no source settles it | A question for the project's register of open questions, not a bug |

   Only a product defect continues. When the evidence does not separate two
   outcomes, say so and ask; do not file on a guess. In a project knowledge base, a
   fix to a case goes through `writing-project-knowledge` and a question through
   `managing-open-questions`, as `writing-test-cases` step 0 says.
4. **Severity and impact.** Read the matrix in
   [defect-report-template.md](./references/defect-report-template.md) and pick the
   level its impact sentence supports. When it sits between two levels, show both
   with the reason and let the person choose.
5. **Write the report** from the template, with "Where a regression test belongs":
   the lowest test level (`unit`, `integration`, `e2e`) that would have caught it, as
   a suggestion for the developer.
6. **Check duplicates.** Search the knowledge base for the same deviation already
   recorded: a known-discrepancy note on the test case, an open question, a to-do list.
   When an Atlassian MCP server is in the session, also read
   [filing-in-jira.md](./references/filing-in-jira.md) and run its duplicate search.
   Show anything found and ask whether to file anyway, add to it by hand, or stop.
7. **File or hand over.** With no Atlassian server, or while a `[to confirm: …]` or
   the severity choice remains, hand the report over as text without asking to file it. Otherwise show
   the whole report, then ask: "Create a Bug in `<PROJECT>` with this report?" On a
   yes, follow [filing-in-jira.md](./references/filing-in-jira.md): one create, then
   read the issue back and give its key and link. On a no, or when the write is
   refused, hand the report over as text to paste.

## Reporting

A report not filed is given whole in the reply, not as a summary of it. End with
one line per report: its title, the severity, and the Jira key with its link, "not
filed: <why>", or "draft: waiting on <what>". List separately what step 3 sent
elsewhere, so nothing the person observed is lost.
