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

**Step 2 — Read only what the task needs**, in this order. The corpus is large by
design and the area map exists so you do not read all of it.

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

**Send a wide lookup to the librarian.** When the question spans more than one
workspace, or would mean reading more than a few documents — "everything we know
about X", "is anything still open on X", "do the documents agree on X" — delegate the
reading to the `project-context-librarian` agent instead of doing it here. Give it
KB's absolute path and the question; it applies the same reading rules and returns
what binds, what is open, what contradicts and what is missing, each with its path and
status. Answer from its report, and read a file yourself only to check a line you are
about to rely on. A question one or two files answer — a term, an owner, one record —
you read yourself.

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
