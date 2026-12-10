---
name: writing-project-knowledge
description: "Adds or updates a document in a project's knowledge base — the `<project>-context` repository — picking the owning workspace, applying the state-of-today rule, updating the workspace index, and naming the owner who reviews it. Use when something learned or changed on such a project should be written down."
when_to_use: "Trigger on: 'write this down', 'document this', 'update the doc on X' in a project with a `*-context` repository; recording a requirement, constraint, integration detail or process change; correcting a document that no longer matches reality; a workshop or call that produced knowledge worth keeping; adding a finding, such as two documents that disagree, to the knowledge base's `todo/` list; recording a decision, or a decision's new status, in such a knowledge base together with the documents it changes."
---

# Writing project knowledge

Writes into the knowledge base, under the rules of the workspace that owns the topic.
The failure this prevents is a second document saying something different: knowledge
added beside the existing document instead of into it.

## Procedure

**Step 1 — Locate the knowledge base and open a branch for the change.** Read
`${CLAUDE_PLUGIN_ROOT}/shared/locating-project-context.md`, resolve and sync **KB**,
then follow its §3 steps 1–2: propose the branch `docs/<topic>` with
`python3 ${CLAUDE_PLUGIN_ROOT}/shared/write_worktree.py start "<KB>" docs/<topic>` and
create it only after the person answers `Create`. Call the worktree **W**. Read and
write under W: it holds the approved version the change is reviewed against, and **the
person's clone is never edited**, whatever branch it is on.

**Step 2 — Find the owning workspace.** Read `W/docs/README.md`. Pick the one
workspace whose scope covers the topic, then read its `CLAUDE.md` — it carries the
owner and the rules specific to that space. When two workspaces both fit, choose the
one that owns the **outcome**, and say which you rejected.

**Step 3 — Look for the document that already exists.** Read the workspace's
`README.md` and the documents it names. Updating one in place beats adding another,
every time. Only create a file when nothing there covers the topic.

**Step 4 — Write it.** Present tense, current state, no history — history lives in
version control. If the change makes an existing document wrong, fix that document in
the same change, or retire it by `W/conventions/deprecation.md`: deleted by default,
kept only for a reason that file lists, with its banner. A knowledge base without that
file takes the default — delete, and keep only material the client supplied or a
document cited outside the repository, under this banner:

```markdown
> **DEPRECATED (YYYY-MM-DD).** <Why this no longer describes the current state.>
> Current state: [<successor>](path). Retained because: <the reason>.
```

Cite sources by `W/conventions/citations.md`; without it, link only files of the
repository, never into `todo/`, and cite anything outside it as text. Filenames are
kebab-case. Link only to files that exist in the repository.

**A disagreement this change does not settle goes to `todo/`.** Fix another document
only when what the person told you settles which one is right. When two live documents
disagree and nothing in this change says which holds, change neither: add an item to
the todo list in this same change (below), and name the owner who decides.

**Adding a todo item** — a row `navigating-project-context` drafted, one the person
describes, or one from the paragraph above. Propose the branch as `docs/todo-<topic>`
in Step 1. The target is `W/todo/README.md`, or the file it lists for that area. Use
Step 2 only to find the owner who decides, for the **Decides** column; Steps 3 and 5 do
not apply, because the list is its own index. Read the list's rules first.
An item whose evidence names the same sources on the same point is the same finding:
cite it, add nothing. Otherwise append the row with the next ID, one above the highest
in any file under `W/todo/`, and status `open`. Evidence links point into `docs/`,
never the other way round. A knowledge base without `todo/` gets it, after the check in
`${CLAUDE_PLUGIN_ROOT}/shared/before-creating-a-list.md`, from
`${CLAUDE_PLUGIN_ROOT}/skills/initializing-project-context/templates/catalog/__SLUG__-context/todo/README.md.tmpl`,
copied as `todo/README.md`; its `scripts/check_links.py` stays as it is. Set an item `taken` or `rejected` only when the person
reports the owner's decision, with the date and where it went or why.

**Step 5 — Update the index.** Add or adjust the entry in the workspace's `README.md`
in this same change. A document nothing links to will not be found.

**Step 6 — Verify, then commit and push only on a yes.** From W, run
`python3 scripts/check_repo.py` until clean — in a knowledge base created before it
existed, `python3 scripts/check_links.py && python3 scripts/check_tables.py`. Then
§3 steps 4–5 of the shared guide: show the change, ask `Commit`, and on yes run
`python3 ${CLAUDE_PLUGIN_ROOT}/shared/write_worktree.py commit "<W>" --message
"docs(<workspace>): <what changed>" --yes`; then check whether the pre-push hook is on,
and when it is off give the person the command without running it (step 5); then ask
`Push`, and on yes run
`python3 ${CLAUDE_PLUGIN_ROOT}/shared/write_worktree.py push "<W>" --yes`.

Report: which workspace, which files changed, the branch and where it lives, the owner
from that workspace's `CLAUDE.md` who reviews it, and the next step for the person —
open the pull request from the link the push printed. The change reaches everyone only
after that review is merged.

## A decision and the documents it changes

A choice with alternatives is a decision record, and a record that binds makes every
document saying otherwise wrong. When the person asks to record a decision, to change
a record's status, or to replace a record, the change carries both.

1. **Find what it changes, before Step 1 proposes the branch.** In KB, search `docs/`
   for the topic and for any record it replaces; a topic in two or more workspaces goes
   to the `project-context-librarian` agent. Name the documents in the `Create`
   question, so the person sees the whole change. If the flow stops before `Create`,
   still name them.
2. **The record**, under W, through `/tsh-core:managing-decision-records` with
   `W/docs/decisions/` as the archive. That skill owns the format, the numbering, the
   statuses and the index; never set a status yourself.
3. **Does it bind?** By the binding statuses of `W/CLAUDE.md`, "How this knowledge base
   is read" — `Accepted` only when it declares none. A record that does not bind, such
   as `Proposed`, changes no document: say so and stop here.
4. **Bring each document in line**, in this same change, by Step 4's rules. A replaced
   record's documents follow its successor.
   - **A binding status the project added**, such as `Assumed`: each changed passage
     cites the record with its status, by `W/conventions/citations.md`. The material
     the decision chose between — options, alternatives, comparisons — stays as it is
     until the record is `Accepted`: a decision not yet confirmed may be reversed.
   - **`Accepted`**, including a record that becomes `Accepted`: that material is
     retired by `W/conventions/deprecation.md`, and passages citing the record's
     earlier status are updated.
   - **A document you cannot bring in line now** — information is missing, or its
     owner has to decide how — gets a `todo/` item in this same change, with that
     workspace's owner under **Decides**.
5. **Report** the record, each document changed, each todo item, and the owner of
   every workspace the change touches: each one reviews the pull request.

## Rules

| Severity | Rule |
| --- | --- |
| MUST | Read the target workspace's `CLAUDE.md` before writing a document there. Its rules outrank this skill. For a todo item, read it for the owner who decides. |
| NEVER | Add a document that contradicts a live one. Update the live one, or retire it by the knowledge base's deprecation convention — deleted by default. |
| NEVER | Write a decision record yourself. A choice with alternatives is a decision record: invoke `/tsh-core:managing-decision-records` with **`W/docs/decisions/`** as the archive — never a code repository's own folder. This skill carries the record's consequences into the documents, as above. |
| NEVER | Set or change a decision record's status. |
| MUST | A record that ends with a binding status brings every document it changes in line in the same change, or leaves a `todo/` item for each one it cannot. A record that does not bind changes no document. |
| MUST | Update the workspace `README.md` index in the same change as a document. A todo item needs no index entry. |
| MUST | Leave the checks passing, and name the owner who reviews the change. |
| NEVER | Change the clone's git config. A pre-push hook that is off gets its command shown, never run. |
| NEVER | Create the branch, commit or push without that step's own yes; write in the person's clone (the one exception — a knowledge base with no remote yet — is in `locating-project-context.md`, and so is what to do when this plugin's guard denies such an edit); push to the default branch; or open, merge or approve the pull request. |
| NEVER | Invent a fact to fill a gap. Write what is known and name the gap as a gap. |
| NEVER | Settle a disagreement nobody decided by fixing one side. It is a todo item for the owner who decides. |
| NEVER | Delete a todo row, reuse its ID, or add a second item for a finding the list already holds. |
