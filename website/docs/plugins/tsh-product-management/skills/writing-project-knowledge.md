---
title: Writing Project Knowledge
sidebar_label: Writing Project Knowledge
sidebar_position: 22
description: Adds or updates a document in a project's knowledge base on its own branch, in the owning workspace, with the index updated and the reviewing owner named.
sources:
  - plugins/tsh-product-management/skills/writing-project-knowledge/
  - plugins/tsh-product-management/skills/initializing-project-context/templates/catalog/__SLUG__-context/conventions/
  - plugins/tsh-product-management/shared/locating-project-context.md
  - plugins/tsh-product-management/shared/before-creating-a-list.md
  - plugins/tsh-product-management/shared/locate_project_context.py
  - plugins/tsh-product-management/shared/sync_project_context.py
  - plugins/tsh-product-management/shared/write_worktree.py
  - plugins/tsh-product-management/hooks/guard-project-context-write.mjs
  - plugins/tsh-product-testing/skills/writing-test-cases/SKILL.md
sources_hash: "f512b07f2dda0b18087af840899bdd5ce41fd4af25e10fe34b611f258f1f5230"
---

# Writing Project Knowledge

**Plugin:** [TSH Product Management](/docs/plugins/tsh-product-management/)  
**Invoke:** `/tsh-product-management:writing-project-knowledge` (also model-invocable: it routes on "write this down", "document this", "update the doc on X" in a project with a `*-context` repository)  
**Used by:** [Navigating Project Context](/docs/plugins/tsh-product-management/skills/navigating-project-context) names it as the only route for changing the knowledge base from work in a code repository, and [Writing Test Cases](/docs/plugins/tsh-product-testing/skills/writing-test-cases) in `tsh-product-testing` hands its writes in a knowledge base to it. No agent loads it.

Writes into the project's knowledge base under the rules of the workspace that owns the topic. The failure it prevents is a second document saying something different: knowledge added beside the existing document instead of into it.

## When it applies

- Recording a requirement, constraint, integration detail or process change.
- Correcting a document that no longer matches reality.
- A workshop or call that produced knowledge worth keeping.
- Adding a finding, such as two documents that disagree, to the knowledge base's `todo/` list.

## What it covers

| Area                  | Coverage                                                                                                                                                                                                                                                                                    |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Isolated write**    | Every change is made in a separate worktree on a new branch `docs/<topic>`, beside the person's clone. The person's clone is never edited, whatever branch it is on, except for a knowledge base with no remote yet (see The branch flow). In a knowledge base with `.tsh-worktree-only` at its root, every new one, a plugin hook denies an agent's edit in the clone, and the skill moves the edit into the worktree                                                   |
| **Owning workspace**  | Reads `docs/README.md`, picks the one workspace whose scope covers the topic, then reads that workspace's `CLAUDE.md` for its owner and rules. When two fit, it chooses the one that owns the outcome and says which it rejected                                                            |
| **Update, don't add** | Reads the workspace `README.md` and the documents it names first. Updating a document in place beats adding another; a file is created only when nothing covers the topic                                                                                                                   |
| **State of today**    | Present tense, current state, no history; history lives in version control. A document the change makes wrong is fixed in the same change, or retired by the knowledge base's `conventions/deprecation.md`: deleted by default, kept only for a reason that file lists, under a `DEPRECATED` banner naming the successor and the reason. Sources are cited by `conventions/citations.md`. A knowledge base without those files gets the same rules as the skill's built-in default                                                                          |
| **Disagreements**     | Another document is fixed only when what the person said settles which one is right. Two live documents that disagree with nothing in the change to settle it stay as they are: the change adds a `todo/` item for the owner who decides instead |
| **Todo items**        | A row drafted by Navigating Project Context, one the person describes, or one from a disagreement goes to `todo/README.md` (or the file it lists for that area), on a branch `docs/todo-<topic>`. The owning workspace's `CLAUDE.md` is read only for the owner who decides, and no index entry is needed, because the list is its own index. The row is checked against the list first, so a finding already there is cited rather than added twice, then appended with the next ID and status `open`. A knowledge base created before `todo/` existed gets it from the scaffold's template, but only after a search for a list it already keeps under another name, such as a `findings.md` or an "Open issues" heading: one found is shown and the person decides whether it becomes the list; its `scripts/check_links.py` is left as it is. An item becomes `taken` or `rejected` only when the person reports the owner's decision |
| **Index**             | The entry in the workspace `README.md` is added or adjusted in the same change; a document nothing links to will not be found                                                                                                                                                               |
| **Checks** | `scripts/check_repo.py` runs from the worktree until clean — in a knowledge base created before it existed, `check_links.py` and `check_tables.py`. Before the `Push` question the skill checks whether the knowledge base's pre-push hook is on in this clone (`git config --get core.hooksPath`); when it is off, it shows the person the command that turns it on and never runs it |
| **Review**            | The report names the workspace, the files, the branch, and the owner from that workspace's `CLAUDE.md` who reviews it. The change reaches everyone only after the pull request is merged                                                                                                    |
| **Decisions**         | Never recorded here. A choice with alternatives goes to [Managing Decision Records](/docs/plugins/tsh-core/skills/managing-decision-records) with the worktree's `docs/decisions/` as the archive, never a code repository's own folder. This skill never sets or changes a record's status |

The default deprecation banner, placed under the document's title, for a knowledge base without its own convention:

```markdown
> **DEPRECATED (YYYY-MM-DD).** <Why this no longer describes the current state.>
> Current state: [<successor>](path). Retained because: <the reason>.
```

## How it works

1. **Locate the knowledge base and open a branch.** Resolve and sync KB through the shared guide, propose the branch with `write_worktree.py start`, and create it only after the person answers `Create`. The worktree is called W; everything is read and written under W.
2. **Find the owning workspace** in `W/docs/README.md`, then read its `CLAUDE.md`. Its rules outrank this skill.
3. **Look for the document that already exists.**
4. **Write it**, in kebab-case filenames, linking only to files that exist in the repository. Fix or banner anything the change contradicts; a disagreement the change does not settle becomes a `todo/` item.
5. **Update the index** in the workspace `README.md`.
6. **Verify, then commit and push only on a yes**: `check_repo.py` (both checkers in an older knowledge base), then the `Commit` question, the pre-push hook check, and the `Push` question.

The skill never invents a fact to fill a gap: it writes what is known and names the gap as a gap.

## The branch flow

Shared by [Adding a Project-Context Workspace](/docs/plugins/tsh-product-management/skills/adding-project-context-workspace) and [Repairing Project-Context Links](/docs/plugins/tsh-product-management/skills/repairing-project-context-links). Each git step runs only after its own yes; one yes never covers another step. Every question names where the change lands and whether it stays on this machine.

| Step            | Script call                                 | Question and effect                                                                                                                                                                                                   |
| --------------- | ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Propose         | `write_worktree.py start <KB> docs/<topic>` | Changes nothing; prints the proposed worktree, branch, base, base commit and remote                                                                                                                                   |
| Create          | `start <KB> <branch> --yes --at <sha>`      | `Create` / `Cancel`. Creates the worktree at the confirmed commit. The person's own copy stays untouched; nothing is sent                                                                                             |
| Write and check | none                                        | In W, as the skill says                                                                                                                                                                                               |
| Commit          | `commit <W> --message <text> --yes`         | `Commit` / `Change something` / `Cancel`. Commits in W; stays on this machine                                                                                                                                         |
| Push            | `push <W> --yes`                            | `Push` / `Keep local`. Sends the branch for review; the base branch changes only when someone merges the pull request. On Bitbucket and GitHub the push output carries the pull-request link, and the person opens it. Before asking, when the knowledge base ships `.githooks/pre-push` and `core.hooksPath` is not set, the skill shows the command that turns the hook on and never runs it |

The worktree is placed at `<KB parent>/<KB name>-worktrees/<branch>`, with each `/` in the branch name replaced by `-` (for example `...-worktrees/docs-payments`). `push` refuses the default branch, a detached HEAD and uncommitted changes, and never forces. On `Cancel` or `Keep local` the skill stops and says where the work is; the worktree and branch stay on this machine and are never deleted by the skill.

- **No remote yet.** For a knowledge base that exists only on this machine (a lead starting alone) there is nothing to branch from. Only if KB has no uncommitted changes, the skill asks `Write` and, on yes, writes directly in KB and commits there. The change exists only on this machine until the project gets its URL.
- **A further change to an earlier worktree.** Before writing there, the skill runs `write_worktree.py status <W>`. A branch never pushed takes the change; a pushed one never does, and the change gets a new branch from Propose — the skill does not try to tell whether its pull request was merged. The exception is a branch the person names to add to, such as a fix a reviewer asked for: one never pushed simply takes the change; one still on the remote takes it only after the skill asks `Still open` and gets that answer, committing with `--append`. If someone else pushed to that branch meanwhile, the push fails and the change is offered on a new branch. If it is gone from the remote, the skill says so and proposes a new branch; the old worktree may hold the only copy of commits not on the remote, so the pull request is checked before it is deleted.
- **Refusals.** `start` exiting 1 means the remote could not be asked (offline, no access): the skill stops and never falls back to writing in KB. A name that is taken gets `docs/<topic>-2` proposed. `commit` refuses a pushed branch without `--append`, and a named branch no longer on the remote, leaving the edit in the worktree, and the change gets a new branch; `push` refuses a branch deleted from the remote rather than bring it back. Any other `commit` or `push` failure shows the message and stops; it never retries differently, forces, or runs git by hand.

## A decision and the documents it changes

Asked to record a decision, change a record's status or replace a record, the skill makes one change that carries both the record and every document the decision makes wrong.

1. **Find what it changes** before proposing the branch: a search of `docs/` for the topic and any record it replaces, through the [`project-context-librarian`](/docs/plugins/tsh-product-management/agents/project-context-librarian) when the topic spans workspaces. The documents are named in the `Create` question, and still named if the flow stops before it.
2. **The record** goes through [Managing Decision Records](/docs/plugins/tsh-core/skills/managing-decision-records), which owns the format, numbering, statuses and index.
3. **Does it bind?** By the binding statuses the knowledge base's `CLAUDE.md` declares, `Accepted` by default. A record that does not bind, such as `Proposed`, changes no document.
4. **Bring each document in line** in the same change; a replaced record's documents follow the successor. Under a binding status the project added, such as `Assumed`, each changed passage cites the record with its status, and the options the decision chose between stay until the record is `Accepted`. Once it is, that material is retired by the knowledge base's deprecation convention. A document that cannot be brought in line yet gets a `todo/` item for its workspace's owner.
5. **Report** the record, the documents changed, the todo items, and the owner of every workspace touched, each of whom reviews the pull request.

## Rules

| Severity | Rule                                                                                                                                                                                                             |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| MUST     | Read the target workspace's `CLAUDE.md` before writing                                                                                                                                                           |
| NEVER    | Add a document that contradicts a live one                                                                                                                                                                       |
| MUST     | Bring every document a binding record changes in line in the same change, or leave a `todo/` item for each one it cannot; a record that does not bind changes no document |
| NEVER    | Write a decision record itself, rather than through Managing Decision Records, or set or change a record's status                                                                                                                                                            |
| MUST     | Update the workspace `README.md` index in the same change; leave the checks passing; name the reviewing owner                                                                                                 |
| NEVER    | Create the branch, commit or push without that step's own yes; write in the person's clone (except for a knowledge base with no remote yet); push to the default branch; open, merge or approve the pull request |
| NEVER    | Invent a fact to fill a gap                                                                                                                                                                                      |
| NEVER    | Change the clone's git config: a pre-push hook that is off gets its command shown, never run |
| NEVER    | Settle a disagreement nobody decided by fixing one side; delete a todo row, reuse its ID, or add a second item for a finding already listed                                                                       |

## Related skills

- [Navigating Project Context](/docs/plugins/tsh-product-management/skills/navigating-project-context): reads the knowledge base; this skill writes to it.
- [Adding a Project-Context Workspace](/docs/plugins/tsh-product-management/skills/adding-project-context-workspace): when the topic needs a workspace that does not exist yet.
- [Repairing Project-Context Links](/docs/plugins/tsh-product-management/skills/repairing-project-context-links): when the checkers report violations.
- [Managing Decision Records](/docs/plugins/tsh-core/skills/managing-decision-records): where a decision goes.

## Source

- [`SKILL.md`](https://github.com/TheSoftwareHouse/agentic-collections/blob/main/plugins/tsh-product-management/skills/writing-project-knowledge/SKILL.md)
- Shared: [`locating-project-context.md`](https://github.com/TheSoftwareHouse/agentic-collections/blob/main/plugins/tsh-product-management/shared/locating-project-context.md), [`locate_project_context.py`](https://github.com/TheSoftwareHouse/agentic-collections/blob/main/plugins/tsh-product-management/shared/locate_project_context.py), [`sync_project_context.py`](https://github.com/TheSoftwareHouse/agentic-collections/blob/main/plugins/tsh-product-management/shared/sync_project_context.py), [`write_worktree.py`](https://github.com/TheSoftwareHouse/agentic-collections/blob/main/plugins/tsh-product-management/shared/write_worktree.py)
