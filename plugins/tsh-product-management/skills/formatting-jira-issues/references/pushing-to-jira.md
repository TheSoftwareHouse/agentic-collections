# Pushing to Jira, verifying, and refreshing the baseline

Everything here belongs to the orchestrator running in the main conversation. A
subagent has no Atlassian tools and no write tools: it produces the formatted
content, a sync summary or a verification diff, and stops.

All Jira access goes through the Atlassian MCP server available in the session.
**Discover the exact tool names before the first push rather than assuming them** —
they vary by server version, and a name that never matches fails silently. Read
tools (fetch issue, search by JQL, list resources) are safe at any point; write
tools must not be called before Gate 2 is recorded.

## Step 8 — Push approval (Gate 2)

**Run the backlog check first**, on `jira-tasks.md` with the import snapshot when the
backlog came from Jira, as the orchestrator's `review-gates-and-ledger.md` describes:

```shell
python3 ${CLAUDE_PLUGIN_ROOT}/skills/orchestrating-business-analysis/scripts/check_backlog.py check \
  specifications/<workshop-name>/jira-tasks.md --snapshot specifications/<workshop-name>/.jira-snapshot.json
```

Ask nothing about the push while it reports a blocking finding; fix and run it again.
Name every advisory finding and every skipped check in the gate question. Exit 3 —
part of the backlog in a format not recognised — is neither a pass nor a block: ask the
person, as the orchestrator's `review-gates-and-ledger.md` says, and record the answer
under **Checks not run** in the ledger.

When the orchestrator runs the workflow, the reviewer's verdict comes next, before
the comparison: see its `review-gates-and-ledger.md`.

**Then compare with Jira**, so the push never overwrites an edit made there since the
import or the last push. With the Atlassian read tools, read every issue whose key is
in `jira-tasks.md`, and, when the snapshot names a scope, the issues of that scope.
Write what Jira returns to `specifications/<workshop-name>/.jira-current.json`, in the
snapshot's issue fields (key, type, status, updated, summary, parent, priority, labels,
description, acceptance criteria), with `missing` listing the keys Jira no longer
returns. Then:

```shell
python3 ${CLAUDE_PLUGIN_ROOT}/skills/formatting-jira-issues/scripts/compare_with_jira.py compare \
  specifications/<workshop-name>/jira-tasks.md specifications/<workshop-name>/.jira-current.json \
  --snapshot specifications/<workshop-name>/.jira-snapshot.json
```

Write its groups to `specifications/<workshop-name>/jira-drift.md`, one table per
group, and settle each before Gate 2. Exit 3 means it could not read `jira-tasks.md`
and compared nothing: never take that as "nothing changed in Jira". Say so, and ask the
person the same way as for the backlog check. Every question follows
`${CLAUDE_PLUGIN_ROOT}/shared/asking-for-a-decision.md`.

| Group | What happens |
| --- | --- |
| `changed_locally` | Pushed as usual. |
| `changed_in_jira` | Recommended: take Jira's version — that issue is imported again into `jira-tasks.md` by the import mapping, and the push leaves it alone. Then refresh its snapshot entry, so the next comparison does not see a conflict: write its record from `.jira-current.json` alone to a read-back file and run the script's `refresh` with it. The other options: keep local and overwrite Jira, or edit the file by hand first. |
| `conflicts` | Each one asked on its own, at most four per question, with what changed on each side. No option is a default overwrite. |
| `only_in_jira` | Import it into `jira-tasks.md`, or leave it out of this push untouched. |
| `only_local`, gone from Jira | Create it again, drop it from the file, or leave it out of this push. A task not created yet is a normal create. |
| `skipped_protected` | Never pushed. Each one with a local change is named in the report and at the gate in the script's words — "Skipped: in Jira it is now <status>; your local change will not be sent." — never left out silently. |

**No snapshot** — a backlog from an older session — and the script cannot tell who
changed what: everything is under `differs`. List the differences, then ask **one**
decision for all of them — take Jira's for all, take the local version for all, or go
through them one by one — with your recommendation. Ask one difference at a time only
when the user chooses that.

**After taking Jira's version of anything, run the backlog check again**: the text of
the story changed, and Gate 2 is not asked while it reports a blocking finding.

Then confirm with the user, **one question per `AskUserQuestion` call** — these are gate
decisions, not field-level clarifications:

- the target Jira project key,
- the target board or backlog,
- whether to create everything at once or in batches,
- any final adjustments.

This is the final gate. **Record the approval before calling any Jira write tool**,
in `specifications/<workshop-name>/.gates.md`:

```markdown
| 2 | jira-tasks.md | approved | 2026-08-19 14:32 — project ACME, batch push |
```

**The Status cell reads exactly `approved`**, with nothing else in it — no bold, no
emoji, no note; the date, the project and the scope go in the last cell. **The row
must name the project key** (`project ACME`) — the approval is scoped to it. A `PreToolUse` hook reads that row and denies Atlassian write calls while it
is unapproved **or while the write targets a project the row does not name**.
Ledgers archived under `sessions/` are invisible to the hook, so a previous
workshop's approval never carries over. If a write is blocked, do not work around
it: check the ledger, and if the gate genuinely has not been approved for this
project, go back and get approval.

## Step 9 — Create or update issues

Present a **sync summary** first and get explicit approval:

- **(a) CREATE** — tasks whose `Jira Key` is `—`: titles and count.
- **(b) UPDATE** — tasks with a key whose status is not protected: titles, keys, count.
- **(c) SKIPPED** — tasks with a key whose status is Done, Cancelled or PO APPROVE:
  titles, keys, statuses, count.

**Creating:**

1. Create all **epics** first, to obtain their Jira IDs.
2. After each epic is created, **immediately** write its returned key back into
   `jira-tasks.md` — do not batch the write-back until the end.
3. Create the **stories**, linked to their parent epics.
4. Write each story's key back immediately, the same way.
5. Add the links between stories (blocked-by, related-to).

**Updating:**

1. Check the task's status first. Done, Cancelled or PO APPROVE → skip it entirely;
   it was already counted under (c).
2. Update Summary, Description, Acceptance Criteria, Priority and Labels.
3. Do **not** change Issue Type or the parent link unless the user explicitly asks
   for re-linking.
4. If an update fails because the issue no longer exists, tell the user and offer to
   create a new one instead.

Report the final state: every key now in `jira-tasks.md`, and what was created,
updated and skipped with statuses.

## Step 10 — Post-push verification

Read the issues back from Jira and verify, per task: summary/title, parent epic
linkage for stories, acceptance criteria present, the relevant description
sections, and the current status. Surface any mismatch plainly — the push is not
"verified" until differences are resolved or the user explicitly accepts them.

Once verified, write what the read-back returned to `read-back.json`, in the same
fields, and refresh the snapshot, so the next comparison starts from the last state
both sides shared:

```shell
python3 ${CLAUDE_PLUGIN_ROOT}/skills/formatting-jira-issues/scripts/compare_with_jira.py refresh \
  specifications/<workshop-name>/jira-tasks.md specifications/<workshop-name>/.jira-snapshot.json read-back.json
```

It creates the snapshot when the backlog was never imported.

## Step 11 — Archive and refresh the baseline

Once verification succeeds:

- Archive the session artifacts under
  `specifications/projects/<project-name>/sessions/<YYYY-MM-DD>-<workshop-name>/`.
  Use the workshop name as the project key when no explicit project name exists.
  Archiving also **closes the gate**: the guard ignores everything under
  `sessions/`, so the ledger's approval and the task file's `🔒` markers stop
  affecting future workshops the moment they are archived. Do not postpone this
  step — a live approved ledger left behind holds Gate 2 open for the next
  session that pushes to the same project.
- Refresh `specifications/projects/<project-name>/task-baseline.md`, treating
  `Jira Key` as the primary identity: replace same-key entries with the latest
  synced content and status, add entries for newly pushed tasks, and leave Jira as
  the external source of truth.

If any creation or update fails at any point, tell the user immediately and ask how
to proceed.

## Per-change modification flow

When the user changes one task outside the main workflow ("add acceptance criteria
to Story 2.3", "change the priority of Epic 1"):

0. **Check the status.** Done, Cancelled or PO APPROVE → refuse and explain: *"This
   task has a protected status ([status]). Tasks with status Done, Cancelled, or PO
   APPROVE cannot be modified. If this status is incorrect, please update it in Jira
   first, then re-import."* Do not apply the change locally either. Stop.
1. **Update `jira-tasks.md` first.**
2. **Ask once** (`header: "Push now?"`), options `Push now` / `Keep local`.
3. **On "push now"** — first read that issue from Jira and compare it, as Step 8
   does, with only its key in `.jira-current.json`. A change made in Jira since the
   import or the last push, or a status that is now protected, is settled before the
   push, never overwritten. Then update that issue by its key. A single-task push still
   requires Gate 2 in `.gates.md`, naming the task's project key; if it is not
   there, record the user's explicit approval for this task before the call, in the
   same row shape: `| 2 | jira-tasks.md | approved | <date> — project ACME, single task ACME-12 |`. If the task has no key yet (`—`), say so and offer to create
   it.
4. **On "keep local"** — the change waits in `jira-tasks.md` for the next batch push.
