---
title: Formatting Jira Issues
sidebar_label: formatting-jira-issues
sidebar_position: 10
description: Formats an approved epic and story list into Jira-ready issues against a benchmark template, manages the Gate 2 push, and imports an existing Jira backlog into the same local format.
sources:
  - plugins/tsh-product-management/skills/formatting-jira-issues/
  - plugins/tsh-product-management/skills/analyze-materials/SKILL.md
  - plugins/tsh-product-management/skills/orchestrating-business-analysis/SKILL.md
  - plugins/tsh-product-management/skills/orchestrating-business-analysis/scripts/check_backlog.py
  - plugins/tsh-product-management/shared/asking-for-a-decision.md
sources_hash: "bbb2763be03bc64e47ffaac458cb62d7ee20ca3b8955ec1978bf156bf7d3b046"
---

# Formatting Jira Issues

**Plugin:** `tsh-product-management`  
**Invoke:** `/tsh-product-management:formatting-jira-issues`. Claude also loads it when a request matches its description. It can be started directly, without the orchestrator.  
**Used by:** [`orchestrating-business-analysis`](/docs/plugins/tsh-product-management/skills/orchestrating-business-analysis) (step 10 and Import Mode), [`analyze-materials`](/docs/plugins/tsh-product-management/skills/analyze-materials) (Jira keys or a project key start in Import Mode) and the [`jira-formatter`](/docs/plugins/tsh-product-management/agents/jira-formatter) agent, which preloads it.

Applies one consistent template to every task, preserves source traceability, validates completeness, and manages the review gate between a local markdown file and real Jira issues. It does not extract or invent scope, estimate, or decide roadmap waves, and no roadmap content reaches Jira. The project's own Jira conventions (naming, labels, priority scheme, issue types) outrank its defaults.

## Key Areas

| Area | Coverage |
| :-- | :-- |
| **Benchmark template** | Epic and story field sets, description formats in Jira markdown, and acceptance criteria as `(/)` checklist items. Epic summaries follow `<Domain Area>: <Business Capability>` and story summaries follow `<User/Actor> can <action>` |
| **Priority mapping** | Critical to Highest, High to High, Medium to Medium, Low to Low |
| **Sizing** | A Small, Medium or Large suggestion marked as guidance for refinement, not an estimate |
| **Jira Key and Status** | Every epic and story carries a `Jira Key`, the real key or `—` when never pushed. A task that already has a key is updated, never recreated. Each returned key is written back into `jira-tasks.md` immediately after the issue is created |
| **Writing rules** | The rules of `extracting-epics-and-stories` hold in Jira markup too: roles not people, a source as a document and its place, grouped criteria under `h4.` lines counted straight through, nested lists with `**`, references at the end of a criterion |
| **Protected tasks** | Done, Cancelled and PO APPROVE tasks are preserved exactly as imported, marked `🔒` in their `###` heading, and skipped by every formatting and validation step. The Jira write guard parses that heading marker. A change to a Done, PO APPROVE or in-progress task goes only as a new `h3.` entry under `h2. Changelog` at the end of its description: the push appends it and adds a comment, and for Done or PO APPROVE moves the issue back to To Do, which the Gate 2 row must list as an item of its own, `reopen <KEY>`, at its end. A Cancelled task takes no change |
| **Gate 2** | Approval is recorded in `.gates.md` before the first Jira write call, naming the target project key. A `PreToolUse` hook enforces it. Before it, the orchestrator's backlog check runs on `jira-tasks.md`, and nothing about the push is asked while it reports a blocking finding. Then it reads the issues again and `scripts/compare_with_jira.py` compares them with the snapshot: changed locally, changed in Jira, changed on both sides, present on one side only. A change made in Jira is settled before the push — taking Jira's version is recommended — each conflict is asked on its own, and a task whose Jira status is now protected is named with its local change, never dropped silently. Such a task still reads as To Do in `jira-tasks.md` and the snapshot, which is all the backlog check and the Jira write guard read, so the script's `protect` command writes Jira's status and the `🔒` into both before the gate: the check then blocks an edited body and the guard asks for `reopen <KEY>`. Without a snapshot the differences get one decision for all. A `jira-tasks.md` the script cannot read is never compared: it reports "format not recognised" and the person is asked, never told that nothing changed in Jira. The backlog check runs again after taking Jira's version, and the snapshot is refreshed after every verified push |
| **Sync summary** | Created, updated and skipped tasks, with counts, are presented and approved before pushing |
| **Import Mode** | Fetches a project key, specific epic keys or a JQL query with the Atlassian read tools and writes `jira-tasks.md` with keys populated. Import is read-only and Gate 2 does not apply until local changes are pushed back. It also writes `.jira-snapshot.json`: every imported issue as Jira returned it — status, last update, summary, description, criteria — and its block as first written locally, so the backlog check can refuse a changed protected task |
| **Canonical terms** | Issue titles and descriptions use the project's canonical terms when a domain dictionary exists. The `UI label` column never replaces the identifier in a title |
| **Execution context** | Jira mutation and file writing belong to the orchestrator. As the `jira-formatter` subagent the skill has no write or Atlassian tools and returns formatted content, the completeness table, the sync summary or the verification diff |

## How it works

1. Load the benchmark template, `extracted-tasks.md` and the domain dictionary if one exists.
2. Format each epic: summary, description (business overview, business value, success criteria), acceptance criteria, labels drawn from the epic's domain and the mapped priority.
3. Format each story: summary, a description with context, Source Context, the user story statement, numbered requirements and technical notes only where the extraction carried them, plus acceptance criteria, sizing guidance, labels, parent epic and priority.
4. Validate completeness against the template and produce a completeness table.
5. Flag uncertain fields and ask, batching up to 4 independent field questions per `AskUserQuestion` call, each about a different task.
6. Run the formatting review from the file with one question (`Approve as-is`, `I'll edit the file`, `Walk me through the changes` or `Rework — I'll explain`).
7. Save `specifications/<workshop-name>/jira-tasks.md`.
8. Push, verify and refresh, following the `pushing-to-jira.md` reference: Gate 2, the sync summary, creation and update order, post-push verification, and archive and baseline refresh.

Content destined for Jira uses Jira markdown (`h2.`, `*bold*`, `_italic_`, `* item`, `{noformat}`). The local markdown file stays standard markdown.

## Pushing to Jira

The reference covers steps 8 to 11, all orchestrator-only:

- **Step 8, push approval:** the target project key, board or backlog, and whether to create everything at once or in batches, each asked as its own question.
- **Step 9, create or update:** epics first, then stories linked to them, then links between stories. Updates check status first and do not change issue type or parent link unless asked.
- **Step 10, verification:** issues are read back and checked per task for summary, parent linkage, acceptance criteria, description sections and status.
- **Step 11, archive and baseline:** session artifacts are archived under `specifications/projects/<project-name>/sessions/<YYYY-MM-DD>-<workshop-name>/`, which also closes the gate, and `task-baseline.md` is refreshed with `Jira Key` as the primary identity.

A single change outside the main workflow is refused for a Cancelled task; for a Done, PO APPROVE or in-progress task it is written as a Changelog entry that names the criterion it changes by number (`#4`, or the next free number for a rule it adds), and the user is told what the push will do. Otherwise it updates `jira-tasks.md` first and asks once whether to push it now. That push still needs an approved Gate 2 row naming the task's project key.

## Related skills

- [`extracting-epics-and-stories`](/docs/plugins/tsh-product-management/skills/extracting-epics-and-stories) supplies the task list this skill formats.
- [`reviewing-backlog-quality`](/docs/plugins/tsh-product-management/skills/reviewing-backlog-quality) runs before formatting and applies equally to an imported backlog.

## Source

[`plugins/tsh-product-management/skills/formatting-jira-issues/SKILL.md`](https://github.com/TheSoftwareHouse/agentic-collections/blob/main/plugins/tsh-product-management/skills/formatting-jira-issues/SKILL.md)
