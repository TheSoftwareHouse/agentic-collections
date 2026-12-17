---
name: detecting-scope-changes
description: "Compares a refinement on a fixed-scope project with the scope the client agreed, frozen at a tag of the project's `<project>-context` knowledge base, and adds every difference to the change-request register as a proposed row — category, proposed verdict, proposed size, source trail — for the business analyst, developers and project manager to decide. Use after a refinement or client meeting on a fixed-price or fixed-scope project, to catch work nobody priced."
when_to_use: "Trigger on: 'check the last refinement for change requests', 'did this meeting add anything beyond the agreed scope', 'what changed against the signed scope', 'log the CR candidates from today's call', adding to a project's change-request register. Not for cleaning up a transcript, and not for reviewing a backlog for gaps."
argument-hint: "[transcript path] [meeting date]"
---

# Detecting scope changes

Input: **$ARGUMENTS**: the refinement's transcript and, when its name does not carry
it, the meeting date.

On a fixed-scope project each refinement can add work nobody priced. This skill
compares the meeting with what was agreed and records every difference as a proposed
row. It decides nothing: the business analyst decides what is a change request,
developers confirm the size, and the project manager talks to the client.

## Rules

| Severity | Rule |
| --- | --- |
| MUST | Compare only with the scope frozen at the tag `docs/baseline/README.md` names, never with the live documents. No tag, no comparison. |
| MUST | Leave the comparison to the `scope-change-detector` agent, and never change its verdict, category or size yourself. |
| MUST | Append rows only. Every existing row stays byte for byte as it was. |
| NEVER | Fill the people's columns — BA decision, Dev size, Client status — or infer them from the meeting. |
| MUST | Apply only the rules listed under **Rules in force** in `docs/baseline/README.md`. A rule shown there as an example is off. |
| NEVER | Write in the knowledge base outside the shared write flow; create or move a tag; or tell the client anything. |

## Procedure

**Step 1 — Locate the knowledge base.** Read
`${CLAUDE_PLUGIN_ROOT}/shared/locating-project-context.md` and run its §1 and §2. Exit
1 is a stop here: say that comparing with an agreed scope needs the project's
knowledge base, because the frozen scope has to live where the whole team reads it,
and that `/tsh-product-management:initializing-project-context` creates one. Any other
exit: the guide's table.

**Step 2 — Read the agreed scope.** In `KB/docs/baseline/README.md`, section **Agreed
scope**: the last row of its table gives the **TAG** and the **PATHS**. When the
section says "Not frozen", or a knowledge base created before the section has none,
stop and say what freezing takes: the repository owner tags the commit that holds the
signed scope and pushes the tag, then adds the row through
`/tsh-product-management:writing-project-knowledge`. Show the commands —
`git -C "<KB>" tag <tag> <commit>` and `git -C "<KB>" push origin <tag>` — and never
run them. Also read the size limits and **Rules in force** there; the agent reads them
too.

**Step 3 — The meeting.** The transcript is the path the person gave. Without one, ask
which file; never pick another meeting. The meeting date comes from the person or the
file name; ask when neither gives it. A cleaned transcript or a note may come along,
only to find passages.

**Step 4 — The register.** `KB/docs/baseline/change-requests.md`, when it exists: take
its highest ID. When rows already carry this meeting date, ask — by
`${CLAUDE_PLUGIN_ROOT}/shared/asking-for-a-decision.md`, briefly — with AskUserQuestion,
header `Same date`: "The register already has rows from the `<date>` meeting. Is
`<transcript>` another meeting that day?" Options `Another meeting` / `Stop`. A second
run on the same meeting would add every row twice.

**Step 5 — Freeze the inputs.**

```shell
python3 ${CLAUDE_PLUGIN_ROOT}/shared/frozen_scope.py export "<KB>" <TAG> <PATHS...>
```

It copies the scope as it stood at the tag into a new folder, **DIR**, outside the
knowledge base, and changes nothing in it. Exit 1: the tag is not in this clone; say
so and stop. Exit 2: show the message and stop; a path the row lists may be wrong.

**Step 6 — Compare.** Delegate to the `scope-change-detector` agent:

```text
TRANSCRIPT: <absolute path>, meeting date <YYYY-MM-DD>. Supporting: <path or "none">.
SCOPE: <DIR>, frozen at tag <TAG> (commit <COMMIT>).
KB: <absolute path>.
REGISTER: <KB>/docs/baseline/change-requests.md, highest ID <CR-NNN | none yet>.
Return every difference as proposed rows, with the questions and the other sections.
```

**Step 7 — Check what came back.** Fourteen cells a row; IDs continuing from the
register's highest; **Questions** and the three people's columns empty; each verdict
starts with one of the agent's five prefixes; **Source** starts with the transcript's
file name. A row that fails goes back to the agent once, with the problem named. Never
fix a verdict, category or size yourself. No rows: report the other sections and stop;
there is nothing to write.

**Step 8 — Write, on a branch.** Show the rows in short — ID, title, category,
proposed verdict, proposed size — then §3 of the shared guide with the branch
`docs/change-requests-<date>`. Under W:

1. A missing register is copied from
   `${CLAUDE_PLUGIN_ROOT}/skills/detecting-scope-changes/templates/change-requests.md.tmpl`
   to `W/docs/baseline/change-requests.md`.
2. **Questions.** For each question the agent returned, a card it cited is that card's
   ID. Otherwise add a card to `W/questions/README.md` in this same change, by the
   register's own rules and the add steps 3–5 of
   `${CLAUDE_PLUGIN_ROOT}/skills/managing-open-questions/SKILL.md`: section Business
   or Tech as the agent marked it, **Blocks** the row's ID, **Raised** "refinement
   `<date>`". Put the IDs in the row's **Questions** cell.
3. Append the rows after the last line of the register's table.
4. **Prove nothing else moved**: `git -C "<W>" diff -U0 -- docs/baseline/change-requests.md`
   shows no removed line. A removed line: stop, say so, and do not commit.
5. `python3 scripts/check_repo.py` from W until clean.

Then the `Commit` question, message
`docs(baseline): change-request candidates from the <date> refinement`, the pre-push
hook check, and `Push`.

**Step 9 — Report.** Then delete DIR, which this skill made.

- The IDs added, the branch and where it stands.
- Counts by category and by proposed verdict; every L and XL; every row marked
  `Unclear`.
- The question cards added or cited.
- What the agent returned under **Already in the register**, **Settled by a
  decision**, **Clarifications without a row** and **Input problems**.
- The next step: the business analyst, developers and project manager fill their
  columns through a pull request.
