---
title: Detecting Scope Changes
sidebar_label: Detecting Scope Changes
sidebar_position: 13
description: On a fixed-scope project, compares a refinement with the agreed scope frozen at a tag of the knowledge base and appends every difference to the change-request register as a proposed row, for people to decide.
sources:
  - plugins/tsh-product-management/skills/detecting-scope-changes/
  - plugins/tsh-product-management/agents/scope-change-detector.md
  - plugins/tsh-product-management/skills/processing-workshop-transcripts/SKILL.md
  - plugins/tsh-product-management/shared/frozen_scope.py
  - plugins/tsh-product-management/shared/locating-project-context.md
  - plugins/tsh-product-management/skills/initializing-project-context/templates/catalog/__SLUG__-context/docs/baseline/README.md.tmpl
sources_hash: "5ca8b765ceb7f2a6582c866a7fd4e35f2c80501f730a3f7c413e56aadd0d006f"
---

# Detecting Scope Changes

**Plugin:** [TSH Product Management](/docs/plugins/tsh-product-management/)  
**Invoke:** `/tsh-product-management:detecting-scope-changes` (also model-invocable: it routes on "check the last refinement for change requests", "did this meeting add anything beyond the agreed scope")  
**Used by:** [Processing Workshop Transcripts](/docs/plugins/tsh-product-management/skills/processing-workshop-transcripts) offers it when the knowledge base names a frozen scope. No agent loads it.

On a fixed-scope project each refinement can add work nobody priced. This skill compares the meeting with what was agreed and records every difference as a proposed row in the project's change-request register. It decides nothing: the business analyst decides what is a change request, developers confirm the size, and the project manager talks to the client.

## Where the data lives

| What                | Where                                                                                                                                                                                                                                                                                                     |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The agreed scope    | A git tag of the knowledge base, named in the **Agreed scope** table of `docs/baseline/README.md` with the files and folders it is made of. The last row is the scope in force. A new knowledge base says **Not frozen**, and then the skill compares nothing: it says how to freeze the scope and shows the tag commands for the repository owner, never running them |
| The register        | `docs/baseline/change-requests.md`, created from the skill's template on its first run. Fourteen columns: ID (`CR-001` and on), title, meeting, category, proposed verdict, agreed before, what's new, proposed size, source, questions, notes, and three for people — BA decision, Dev size, Client status. Rows are never deleted or rewritten |
| Sizes and rules     | `docs/baseline/README.md` gives default size limits (XS up to half a day, S up to 2 days, M 3–10, L 11–20, XL over 20), which a project may change, and a **Rules in force** list that is empty by default. A contract rule such as "XS is never a change request" is shown only as an example and is off until the repository owner lists it, so a default never hides a change the client should be asked to pay for |
| Questions a row raises | Cards in the knowledge base's `questions/` register, cited in the row by their IDs: [Managing Open Questions](/docs/plugins/tsh-product-management/skills/managing-open-questions) |

A project without a knowledge base gets no comparison: the frozen scope has to live where the whole team reads it.

## How it works

1. **Locate and sync the knowledge base** through the shared guide.
2. **Read the agreed scope**: the tag and paths from `docs/baseline/README.md`, and the size limits and rules in force.
3. **Take the meeting**: the transcript the person names, and the date. It never picks another meeting. When the register already has rows from that date, it asks whether this is another meeting that day, because a second run would add every row twice.
4. **Freeze the inputs** with `shared/frozen_scope.py export`, which copies the scope as it stood at the tag into a new folder outside the knowledge base, using only `rev-parse`, `ls-tree` and `cat-file`: no ref, index or working-tree change, and no network.
5. **Compare** in the [`scope-change-detector`](/docs/plugins/tsh-product-management/agents/scope-change-detector) agent, which returns the rows.
6. **Check the rows**: cell count, IDs continuing from the register's highest, empty people's columns, a known verdict prefix, a source starting with the transcript. A failing row goes back to the agent once; the skill never changes a verdict, category or size itself.
7. **Write on a branch** `docs/change-requests-<date>` through the shared write flow, each git step after its own yes: the register from the template when missing, a question card per new question, the rows appended, then `git diff` must show no removed line in the register, and `check_repo.py` must pass.
8. **Report** the IDs added, the counts by category and by verdict, every L, XL and `Unclear` row, the question cards, what was already in the register or settled by a decision, and the next step: people fill their columns through a pull request.

## Rules

| Severity | Rule                                                                                                                             |
| -------- | -------------------------------------------------------------------------------------------------------------------------------- |
| MUST     | Compare only with the scope frozen at the named tag; no tag, no comparison                                                       |
| MUST     | Leave the comparison to the agent and never change its verdict, category or size                                                 |
| MUST     | Append rows only; every existing row stays byte for byte                                                                         |
| NEVER    | Fill or infer the people's columns                                                                                               |
| MUST     | Apply only the rules listed under **Rules in force**                                                                             |
| NEVER    | Write outside the shared write flow, create or move a tag, or tell the client anything                                           |

## Related skills

- [Processing Workshop Transcripts](/docs/plugins/tsh-product-management/skills/processing-workshop-transcripts): cleans a transcript; this skill compares one with the agreed scope.
- [Reviewing Backlog Quality](/docs/plugins/tsh-product-management/skills/reviewing-backlog-quality): finds gaps inside an approved backlog, not differences from a signed scope.
- [Managing Open Questions](/docs/plugins/tsh-product-management/skills/managing-open-questions): the register the rows' questions go to.
- [Writing Project Knowledge](/docs/plugins/tsh-product-management/skills/writing-project-knowledge): how the repository owner records the frozen scope's row.

## Source

- [`SKILL.md`](https://github.com/TheSoftwareHouse/agentic-collections/blob/main/plugins/tsh-product-management/skills/detecting-scope-changes/SKILL.md)
- [`scope-change-detector.md`](https://github.com/TheSoftwareHouse/agentic-collections/blob/main/plugins/tsh-product-management/agents/scope-change-detector.md)
- [`frozen_scope.py`](https://github.com/TheSoftwareHouse/agentic-collections/blob/main/plugins/tsh-product-management/shared/frozen_scope.py)
