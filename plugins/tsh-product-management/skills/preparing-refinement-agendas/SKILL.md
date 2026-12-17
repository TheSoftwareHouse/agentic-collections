---
name: preparing-refinement-agendas
description: "Prepares a refinement or client meeting on one topic as an agenda of decisions: what is already decided and must not be reopened, what the team settles before the meeting, and each decision the meeting has to make — with options and a recommendation, in plain words, in the order of the process. Reads the project's knowledge base, open questions and local backlog. Use before a refinement, a client call, or when a topic keeps coming back unresolved."
when_to_use: "Trigger on: 'prepare the refinement on X', 'what do we need to decide at Thursday's meeting about X', 'build an agenda for the client call on X', 'why does X keep coming back', getting a topic ready for a refinement session. Not for researching a thin task before scoping, and not for answering what the project already decided."
argument-hint: "[topic or epic]"
---

# Preparing refinement agendas

Input: **$ARGUMENTS**: the topic, and the epic or stories it covers when known.

A refinement fails in two ways: the room rediscovers something already decided, or it
finds out mid-session that the decision it needs cannot be made. This skill prevents
both. **The deliverable is an agenda of decisions, not a summary of the topic.**

## Rules

| Severity | Rule |
| --- | --- |
| MUST | Fix the scope in one sentence and show it before any work. |
| MUST | Every agenda item is a decision request by `${CLAUDE_PLUGIN_ROOT}/shared/asking-for-a-decision.md`: the six blocks, plain words for the people in the room, and a recommendation. Never a bare question. |
| MUST | Order the agenda by the process the topic follows — the steps a user or the business goes through — never by story number. |
| MUST | Route each open point to its decider: two sources the owner of a topic settles are a `todo/` finding; only what the client or the tech team must answer becomes a question card. |
| NEVER | Keep a second copy of a question card: the agenda cites its ID. |
| NEVER | Change a story, a document or a decision record. The meeting decides; this skill prepares. |

## Procedure

**Step 1 — Fix the scope.** One sentence, shown to the person before anything else:
"Membership freeze — who can freeze, for how long, what happens to billing, and how it
ends" is a scope; "freeze" is not. Name the stories in scope when the backlog has them.

**Step 2 — Gather.** Read only what the scope needs. Note the commit you read the
knowledge base at, `git -C "<KB>" log -1 --format=%h`, before the first file.

| Source | Where | What it gives |
| --- | --- | --- |
| The knowledge base | §1 and §2 of `${CLAUDE_PLUGIN_ROOT}/shared/locating-project-context.md`, then the reading rules of `/tsh-product-management:navigating-project-context`; a topic in two or more workspaces goes to the `project-context-librarian` agent | What binds, what is open, what contradicts |
| Open questions | The knowledge base's `questions/`, or the workshop folder's `open-questions.md` | Cards already asked on the topic, and their status |
| Findings | The knowledge base's `todo/` | Disagreements already waiting for an owner |
| The backlog | `extracted-tasks.md` or `jira-tasks.md` in the workshop folder | What the team would build if the meeting never happened |
| Earlier meetings | Cleaned transcripts in the workshop folders, with their "Against the knowledge base" sections | How the position moved, and when |

No knowledge base: say so once, and work from the rest. Never read a raw transcript
here; a meeting not yet cleaned goes through
`/tsh-product-management:processing-workshop-transcripts` first.

**Step 3 — Sort every finding into one bucket.**

| Bucket | Test | What happens to it |
| --- | --- | --- |
| **Decided** | A binding decision record or a live document settles it, and nothing contradicts it | Stated in the agenda as settled: not reopened |
| **Contested** | Two sources disagree | The team or the meeting picks a side, by Step 4 |
| **Unknown** | No source says anything | Someone specific answers it, by Step 4 |
| **Unsupported** | The backlog asserts it, but no source supports it | The most dangerous bucket: an assumption written as a requirement looks decided. Surface every one; the meeting confirms or drops it |

**Step 4 — Route each open point to its decider.**

- **Two sources the owner of a topic settles** — two documents that disagree, a
  document older than the code — is a `todo/` finding, never a question card. Cite
  the item when the list holds it; otherwise draft the row as
  `navigating-project-context` does and offer it to
  `/tsh-product-management:writing-project-knowledge`. The agenda lists these under
  **Before the meeting**, for the team to settle first.
- **What only the client or the tech team can answer** is a question card: the
  register's card when one exists, otherwise a new one through
  `/tsh-product-management:managing-open-questions`, offered to the person. The
  agenda item cites the card's ID; until the register gives one, it writes the
  question out and says it is not registered yet — never a "provisional" `Q-` number.

**Step 5 — Write each decision request** by the six blocks, for the people in the
room: a client representative reads it without having read anything else. Every item
carries a recommendation. Length follows the weight: a small choice is one line per
block. Then order the items by the process — the order a user goes through the
feature, or the business runs it — and put first what blocks the most stories.

**Step 6 — Check story readiness.** For each story in scope, flag one with no
acceptance criteria, or one waiting on open question cards: it needs work before the
session, not during it.

**Step 7 — Write and report.** Run the sync again with `--force` first (§2 of the
shared guide): the knowledge base may have moved while you read, and what the file
says about a branch or a pull request must be true when it is written. When it reports
`"pulled": true`, list what moved — `git -C "<KB>" diff --name-only <the commit from
Step 2>..HEAD` — re-read each file in scope that changed, and use the new commit;
otherwise the file names the Step 2 commit. Then write
`specifications/<workshop-name>/refinement-prep.md`, a local working file for one
meeting:

```markdown
# Refinement prep — <topic>

**Scope:** <the one-sentence scope>
**Stories in scope:** <stories, with tracker keys where they exist>
**Prepared:** <date> · **Sources current to:** <date of the newest source read>, knowledge base at <commit>

## Decided — do not reopen
## Before the meeting — the team settles
## Agenda — decisions for the meeting, in the order of the process
## Unsupported — asserted in the backlog, supported by no source
## Story readiness
```

Report the scope, the counts per bucket, the agenda items in order with the card each
cites, the todo items drafted or cited, and what the person still has to approve:
each new card and each todo row is written only through its own skill.
