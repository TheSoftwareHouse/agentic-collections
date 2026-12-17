# Protected Status Policy

This file is the **single source of truth** for the protected statuses and for how a
finished task changes. Every skill and worker in this workflow references it rather
than keeping its own copy. When delegating to a worker whose task touches existing
tasks, paste the policy block below into the delegation prompt verbatim — a worker
starts with an empty context and cannot read this file unless you tell it to.

## The statuses

| Status | The body | A change |
| --- | --- | --- |
| **Done**, **PO APPROVE** | Frozen | Goes in as a **Changelog entry** at the end of the description. The push moves the issue back to To Do, with a comment saying what changed and why. |
| **In progress** — any status the team works in after To Do and before Done, such as In Progress, Code Review or Testing | Frozen | Goes in as a **Changelog entry**. The status stays as it is, and the user is told that the issue is being built or tested now. |
| **Cancelled** | Frozen | **Refused.** |
| To Do, Backlog, or not in Jira yet | Editable | Edited in place, as usual. |

Done, PO APPROVE and Cancelled are the **protected** statuses: their tasks carry the
`🔒` marker, and the Jira write guard refuses any write to them, with the one
exception below.

## The Changelog entry

In `jira-tasks.md` the entry lives inside the task's **Description** fence, as its
last section, in Jira's markup; the rest of the description, the criteria and every
other field stay byte for byte as they were:

```text
h2. Changelog

h3. 2026-12-01 — <what changed, in one line>
<What changes, for which criterion, and why: which role asked, at which meeting or in which message — a role, never a person.>
```

**Name the criterion by its number.** The criteria list is frozen, so the number in
the entry is the only address QA and the reviewer can cite. A change to an existing
criterion names it by its place in the story's list, counting from 1: `#4`. A rule
the entry adds takes the next number after the last one in use — the list's, or an
earlier entry's — and the entry states it: with eight criteria, `#9`. Never write
"a new criterion" without its number.

A later change adds an `h3.` entry below the earlier ones; an entry is never edited
or removed. The backlog check allows exactly this change on a Done or PO APPROVE
task and blocks any other. The Jira write guard checks only that a reopen is approved,
not what the edit sends: the frozen body rests on the backlog check before Gate 2. Of
a transition it reads one thing: a destination named as Done, Cancelled or PO APPROVE
is refused, since that is not a reopen. For a task in progress the freeze is this policy's rule
alone: neither the backlog check nor the comparison with Jira tells a body edit of
an in-progress task from any other change, so the skills keep to it themselves.

Both the check and the guard read the status `jira-tasks.md` and the import snapshot
hold, not the one Jira has now. A task finished in Jira after the import is protected
only once the comparison's `protect` has marked it in both, which
`formatting-jira-issues` runs before Gate 2.

## The rules

1. **No edits to a frozen body.** A Done, PO APPROVE or in-progress task is never
   edited in `jira-tasks.md` or `extracted-tasks.md` outside its Changelog section. It
   is never folded into another story, and no story is folded into it.
2. **Done and PO APPROVE reopen through the Changelog.** The push appends the entry to
   the issue's description, moves the issue to To Do and adds a comment: what changed
   and why, in plain words. The Gate 2 row must list each one as an item of its own,
   `reopen <KEY>`, as the row's last items: `project ACME, reopen ACME-451, reopen
   ACME-452`. Nothing follows them: a note after a reopen voids it, so a refusal can
   never trail an approval. Any other wording approves nothing, and a reopen allows only an edit, a transition
   or a new comment — never an edit of an existing one — in a row approved for the
   task's own project. The Jira write guard refuses the write otherwise, and any
   operation not named as on the bundled Atlassian server.
3. **In progress takes an entry, not a reopen.** The push appends the entry and adds
   the comment; the status stays. Tell the user before the push which issues are being
   built or tested, so the team hears about the change.
4. **Cancelled is refused**, with this wording:

   > This task is Cancelled. A cancelled task takes no change. If it should come
   > back, reopen it in Jira first, then re-import.

5. **A frozen body takes no quality-review suggestion; a new Changelog entry is
   reviewed.** Analysis passes exclude Done, PO APPROVE and Cancelled tasks and never
   propose a change to the body of a task in progress; any such suggestion is dropped
   before presentation. A finding that matters is told to the user, who may ask for a
   Changelog entry. The entry itself is new text: the verdict before the push judges
   it, and a blocking finding is fixed in the entry.
6. **Formatting and push list them.** The sync summary lists every reopen, every
   in-progress entry, and every task skipped with its status, so the user sees what
   happens to each.
7. **Import includes them, read-only.** Protected tasks are imported so the user sees
   the whole backlog, marked with `🔒` in their `###` heading.
8. **Baseline continuity.** A baseline entry reflecting a protected task is read-only
   too, and is not rewritten locally unless Jira itself changes through a valid import
   or push cycle.

## Paste-ready block for delegation prompts

```text
Protected Status Policy — tasks with Jira status Done, PO APPROVE or Cancelled are
protected, and tasks in progress (after To Do, before Done) have a frozen body too.
Leave the body of every such task out of your analysis: never target it with a
suggestion, never propose an edit to it, never fold a story into it or it into another,
and list any you encountered with their status under "Protected Tasks Excluded". A
change to a Done, PO APPROVE or in-progress task goes only as a Changelog entry, which
the user asks for; a Cancelled task takes none. A new Changelog entry is the one part
of such a task you judge, and only when your task is the verdict. If you generated a
suggestion against a frozen body, drop it before returning.
```
