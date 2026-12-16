---
name: navigating-project-context
description: "Reads a project's knowledge base — the `<project>-context` repository: scope, accepted decisions, vocabulary, who owns what — before work that depends on it, wherever the clone sits, and cites the file, its last change and its owner behind every project fact. Use when a task in a repository of such a project needs project facts: what was decided, what a term means, who owns an area, where a document lives."
when_to_use: "Trigger on: questions about the project's scope, requirements, decisions or terminology in a repository whose CLAUDE.md carries a `tsh:project-context` block or whose settings declare a `*-context` marketplace; starting a feature, review or plan there; 'what did we decide about', 'who owns', 'what does <term> mean here'; code and documentation disagreeing; a context-repository URL given to read from anywhere."
argument-hint: "[question] [context repository URL, when there is no code repository]"
---

# Navigating project context

Never answer a project question from memory. Read the corpus, cite the document.

Input: **$ARGUMENTS** — a question, optionally with the context repository's URL.

## Procedure

**Step 1 — Locate and sync the knowledge base.** Read
`${CLAUDE_PLUGIN_ROOT}/shared/locating-project-context.md` and follow it: locate
(with `--url` when `$ARGUMENTS` carries a git URL), then sync. Stop if nothing
resolves. Keep the sync's `warnings` for Step 4.

**Step 2 — Decide who reads, before you open a document.** Take the binding rules and
the context map from `KB/CLAUDE.md` (item 1 below). A question one named source answers
— what a term means (the glossary), who owns an area (the area map), what one decision
record says — you read yourself, and no count follows. For any other question, list the
files that mention the topic, by name only, never their lines:

```shell
grep -rliE '<terms>' "<KB>/docs" "<KB>/todo" "<KB>/questions" <each other folder the context map names>
```

with the topic's terms in English and in the question's language. Count the
workspaces they sit in: each folder under `docs/` is one, except `docs/decisions/`, and
so is each other folder the context map names. **Two or more, and the librarian reads
them** — see below — without your opening them first, whatever the question's length or
wording: "how many days does a customer have
for a refund?" spans two workspaces as surely as "everything we know about refunds"
does. One workspace or none: read it yourself, only what the task needs, in this
order. The corpus is large by design and the area map exists so you do not read all
of it.

1. `KB/CLAUDE.md` — the binding rules of the corpus. Find its section **How this
   knowledge base is read** and take three things from it: the **context map** (topic
   → where it lives), the **binding decision statuses**, and the **order** that says
   which source wins when two disagree. Whatever the section does not declare — or the
   whole section, in a knowledge base created before it existed — takes the default:
   - context map: the area map, the decisions index and the glossary, as below;
   - binding statuses: `Accepted` only;
   - order: a decision record with a binding status, then a document of the workspace
     that owns the topic, then any other document under `docs/`.
2. The context map's entry for the topic, when it has one. Otherwise
   `KB/docs/README.md` — the area map: which workspace owns the topic, and who owns it.
3. `KB/docs/decisions/README.md` — what was decided, for the whole project in one
   index. Filter to the binding statuses first, then narrow by the `Scope` column to
   the layer the task touches. This is the only archive; do not look for records in a
   code repository, and do not write one there.
4. The owning workspace's `README.md` and `CLAUDE.md`, then what they point at.
5. `KB/docs/glossary.md` when a term is in question.

**Send a wide lookup to the librarian.** When the count shows the topic in two or more
workspaces — or the area map or the decisions index shows it there — delegate the
reading to the `project-context-librarian` agent, however few or short the documents
are, and instead of reading them here in one batch. So does a question that would mean reading
more than a few documents: "everything we know about X", "is anything still open on
X", "do the documents agree on X". Give it KB's absolute path and the question; it
applies the same reading rules and returns what binds, what is open, what contradicts
and what is missing, each with its path and status. Answer from its report, and read a
file yourself only to check a line you are about to rely on.

**Step 3 — Date every source you will cite.** The librarian has no git, so this step is
always yours. One command per file:

```shell
git -C "<KB>" log -1 --format='%cs %an' -- "<path relative to KB>"
```

No output means the file is not committed yet — say "uncommitted" instead of a date.
The owner is the one named in the owning workspace's `CLAUDE.md`.

**Step 4 — Answer.** First the sync's warnings, one line each. Then the answer, with
every project fact followed by its source — a decision record with its status:

```text
(docs/decisions/0004-payments.md · Accepted · changed 2026-09-12 · owner: Jane Doe)
```

A record whose status binds is a constraint, stated as one, whatever its status is
called; say what a status other than `Accepted` means when the answer relies on it.

When two sources disagree, follow the order from Step 2 and say so: both sources, which
one the answer follows, and the owner who decides. A source older than the code it
describes, or than a later document on the same topic, is a finding too: say so, and
name the owner who decides.

**Step 5 — Put each finding on the todo list.** Every contradiction in the answer — one
you found or one the librarian reported — and every out-of-date source is a finding for
`KB/todo/`. A record that does not bind, such as a `Proposed` one, differing from a live
document is no contradiction: it is open, answered under what is still open, and gets
no todo item. Read `KB/todo/README.md` and any file it lists. An item whose evidence names
the same sources on the same point is the same finding: cite its ID and status instead
of proposing another, and a `rejected` one with its reason. Only for a finding no item
holds, or a `taken` one whose sources disagree again, draft a row with the next ID — one
above the highest in any file under `KB/todo/`, in the prefix the list already uses, or
`F-001` when it is empty or missing:

```markdown
| F-004 | Refund window: 30 days in product, 14 in the test plan | [refunds.md](../docs/product/refunds.md), [refund-test-plan.md](../docs/quality/refund-test-plan.md) | The product owner confirms the window; the other document follows | Jane Doe | open |
```

Show the row and offer to add it with `/tsh-product-management:writing-project-knowledge`,
which writes it on a branch like any other change. Never write it from here, and never
fix either source to make the contradiction go away.

## Rules

| Severity | Rule |
| --- | --- |
| MUST | Show every sync warning at the top of the answer. An answer read from a branch, from uncommitted changes or from an out-of-date copy must say so before anything else. |
| MUST | Cite file, last-change date and owner for every project fact. |
| MUST | Treat as constraints only records with a binding status — `Accepted`, plus any status `KB/CLAUDE.md` declares binding — and cite each with its status. Read a `Superseded` record with its successor. |
| MUST | Check for a `DEPRECATED` banner under a title before citing the document. |
| MUST | Use the glossary's canonical terms in identifiers, tickets and documents you write. |
| NEVER | Edit anything under KB as a side effect of work in a code repository. Use `/tsh-product-management:writing-project-knowledge`, which writes on its own branch and routes the change to the owner. |
| NEVER | Run git in KB beyond the two scripts and `git log` above. Side effects allowed here: a fast-forward of a clean default branch (sync), a clone and a registry entry after the person chose a folder, a `settings.local.json` entry after they said yes. |
| MUST | When knowledge and code disagree, report both sources and name the workspace owner who decides. Do not silently pick one. |
| MUST | End every finding in the todo list: the existing item, cited by ID, or a drafted row offered to `writing-project-knowledge` (Step 5). Never a second item for the same finding. |
