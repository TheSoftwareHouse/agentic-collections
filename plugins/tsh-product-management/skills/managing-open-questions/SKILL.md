---
name: managing-open-questions
description: "Keeps a project's one register of open questions for the client or the tech team: adds a question only after checking that the project's sources cannot answer it, records the answer that comes back, closes the card once the answer is in the backlog or the documents, and lists what is still open. The register lives in the `<project>-context` knowledge base, or in the workshop folder until the project has one. Use when something must be asked before work can go on, when a registered question gets its answer, or before a meeting with the client."
when_to_use: "Trigger on: 'add this to the open questions', 'we need to ask the client whether…', 'the client answered Q-007', 'close Q-004', 'what is still open with the client', 'what do we have to ask at Thursday's meeting', 'did we already ask about X'; questions from discovery, a transcript or a backlog review that the material cannot answer."
argument-hint: "[add <question> | answer <ID> <answer> | close <ID> | list [filter]]"
---

# Managing open questions

Input: **$ARGUMENTS**. The four modes are add, answer, close and list. With no mode,
infer it from the request; never guess between adding a card and answering one — ask.

A register fails in two ways, and this skill exists to prevent both. It fills with
questions someone could have answered by reading, so nobody takes it seriously. Or an
answer arrives and never reaches the story it blocked. **A card is written only after
the sources are exhausted, and closed only once the work carries the answer.**

## Rules

| Severity | Rule |
| --- | --- |
| MUST | One register per project, and a question lives only there: the knowledge base's `questions/` when the project has one, otherwise the workshop folder's local register. Never in both, and never as a list of a backlog's own — a backlog cites the ID. A local register moves into the knowledge base with its IDs unchanged. Never start a second one. |
| MUST | Search the knowledge base and the workshop material before adding a card, and record what they settle under *Already checked*. A question the sources answer gets no card. |
| MUST | One question per card, and a card only for a question the sources do not settle. A technical fact and the business choice it forces are two cards, the fact first. The one exception: a backlog question from a workshop that blocks one story of its epic, or none, is a point on that epic's one collective card, `Open points — Epic <n>`, and the point names the story it blocks. A question that blocks two or more stories, a change-request row, a document or an agenda decision has a card of its own. |
| MUST | Read the register's own rules — its `README.md`, or the local file's header — before writing; they outrank this skill. |
| NEVER | Delete a closed row, reuse an ID, or add a card for a question the register already holds, open or closed. |
| NEVER | Close a card before the answer is where the work reads it: a story, a document, a decision record. Closing rewrites every citation of its ID under `docs/` in the same change. |
| NEVER | Invent an answer, an owner, or who said something. A gap stays a gap. |
| NEVER | Write in a knowledge base outside the shared write flow: a branch in a worktree, and its own yes for each git step. |
| NEVER | Send a question to the client. The person asks; this skill records. |

## Reference Loading

| Reference | Load when | Covers |
| --- | --- | --- |
| `${CLAUDE_PLUGIN_ROOT}/shared/asking-for-a-decision.md` | Before any question that asks the user to decide something | The six blocks every decision question carries, in order, and how to word and ask it |
| [Moving a local register](./references/moving-a-local-register.md) | A knowledge base exists and a register also sits in a workshop folder | The offer, why the IDs stay, and what happens to the local file |

## Step 1 — Find the register

Read `${CLAUDE_PLUGIN_ROOT}/shared/locating-project-context.md` and run its §1 and §2.

- **Exit 0 — a knowledge base.** The register is `KB/questions/README.md` and any file
  it lists. A knowledge base without `questions/` gets it in the first change that
  writes, after the check in `${CLAUDE_PLUGIN_ROOT}/shared/before-creating-a-list.md`,
  copied from
  `${CLAUDE_PLUGIN_ROOT}/skills/initializing-project-context/templates/catalog/__SLUG__-context/questions/README.md.tmpl`
  as `questions/README.md`. Then look for a local register,
  `specifications/*/open-questions.md`, from the session's folder: when one holds a
  card or a closed row, load the reference above before anything else.
- **Exit 1 — no knowledge base.** Here this is not a stop. The register is
  `specifications/<workshop-name>/open-questions.md`. Look for an existing
  `specifications/*/open-questions.md` first and use it, whatever workshop it sits
  in; with several, ask which one is the register. With none, run the same check,
  then copy the template above into the current workshop's folder, with one line under
  its title, said once in the answer:
  `> Local register: on this machine only, until the project has a knowledge base.`
- **Any other exit** — follow the shared guide's table; it says when to ask and when
  to stop.

Every change to a knowledge-base register goes through §3 of the shared guide. Work
out the whole change from KB first — each card, row and count, and when closing every
citation you will rewrite — and show it. Then propose the branch
`docs/questions-<topic>`, and after `Create` make exactly that change under its
worktree **W**. Several cards added or changed in one run are one change. A local
register is edited in place.

**A register branch not merged yet comes first.** Every change touches
`questions/README.md`, so a second branch cut from the default branch conflicts with the
first, and numbers its IDs without the first one's. Before proposing a branch, look for
a `docs-questions-*` worktree under `<KB parent>/<KB name>-worktrees/` and run `status`
on it. With several, take the newest whose `status` says `PUSHED=no` or `ON_ORIGIN=yes`.
`PUSHED=no`: write under that W. Otherwise propose adding to it by the shared
guide's *A branch the person names to add to* — Gate 1.5's questions go onto Gate 1's
branch. Only on `New branch` or `ON_ORIGIN=no` start a new one; while the old pull
request is open, say that the two will conflict in `questions/README.md`.

## Step 2 — Do what the mode asks

### Add

1. **Restate the question in one sentence** and show it. "Is the freeze fee one flat
   amount or a price per day?" is a question; "freeze pricing" is not.
2. **Look for the answer, and stop as soon as it is found.** The register itself,
   open and closed: a match is cited by ID, never added again, and a closed row is the
   answer. Then the knowledge base, read by the rules of
   `/tsh-product-management:navigating-project-context` (binding decisions first, a
   wide topic through the `project-context-librarian` agent). Then the workshop
   material in `specifications/<workshop-name>/`: the cleaned transcript, the research
   report, the extracted backlog. For a technical question, the code when a repository
   is at hand. **Found:** no card. Say where the answer is, and offer to write it where
   the work reads it: `/tsh-product-management:writing-project-knowledge` for a
   document, the backlog for a story.
3. **Fill the card** from the register's template: the section by who can answer; who
   answers, by name only when the person gives it; what it blocks; *Already checked*
   with what step 2 settled and where it stopped; for a choice, two or three options
   that genuinely differ and a recommendation. **A backlog question that blocks one
   story of its epic, or none,** is the next point on its epic's collective card instead,
   naming that story, created by the template the first time; the story cites the card's
   ID.
4. **Name the section owner** when the register says `not named yet`: ask the person,
   and write the answer into **Owners** in the same change.
5. **Write**: the next ID, one above the highest in every file of the register, open
   or closed, in a local register not moved yet and on a register branch not merged
   yet, so that its IDs never collide; the card under its section; its row in the table under **Open**,
   status `open`; and the recounted line above the table.

**Several questions at once**, such as the backlog's at Gate 1: steps 1 to 4 for each,
then one change for all, never a branch per question; report each ID.

### Answer

1. **Find the card** by its ID; without one, match by content and show the match first.
   On a collective card, find the point; it takes its answer in place and the card
   stays open while any point has none.
2. **Check that the answer answers the question.** A partial answer goes into
   *Answer* as it came, the status stays `asked`, and you say what is still missing.
3. **Check it against what binds.** An answer that contradicts a decision record with a
   binding status, or a live document, is still recorded as it came; say so, name both
   sources and the owner who decides. The record changes only through
   `/tsh-core:managing-decision-records`, the document through `writing-project-knowledge`.
4. **Write** *Answer* — what came back, who said it, when and where — set the status
   to `answered` in the card and its row.
5. **Hand over.** Say what *Blocks* names, and that the card closes once that work
   carries the answer. When the person says it already does, close in the same change.

### Close

1. **Confirm where the answer went** — for a collective card, every point's. The
   person names it: a story and criterion, a
   tracker key, a document, a decision record. When it is a file you can read — a
   local backlog file, a document in the knowledge base — read it, and check the
   answer is there and nothing still waits on this ID. Anything missing: stop and say
   what. A tracker issue you cannot read is taken on the person's word.
2. **Rewrite its citations in `docs/`.** Search the knowledge base's `docs/` for the
   ID. Each document that cites it now cites what carries the answer — the story, the
   document or the decision record from step 1 — in place of the ID, in this same
   change; the document's text says what was decided, not that a question is open. A
   decision record is the exception: it changes only through
   `/tsh-core:managing-decision-records`, so name it instead, and leave the ID in its
   history. Name every other file outside `docs/` that cites the ID; the closed row
   keeps such a citation meaningful. A local register has no `docs/`: name the files
   in its workshop folder that cite the ID.
3. **Move it to Closed**, in the same change: delete the card and its row under
   **Open**; add the row under **Closed** — ID, the question in short, the answer in
   short, where it went, today's date; recount the line under **Open**; when a section
   is left empty, put back `No open questions.`

### List

Read only: no branch, no change. One line per open card: ID, question, section, status,
who answers, what it blocks. Filter by what the person asks — a section, a status, an
epic or story in *Blocks*. "Did we already ask about X" searches the closed rows too,
and quotes the answer. Before a meeting, group the open cards by who answers.

## Step 3 — Report

Which register, and whether it is local. What changed: each ID with its new status,
and for a closed card each citation rewritten and each file that still cites it. For
a knowledge base, the branch and where the work stands after §3 — committed, pushed,
or kept on this machine. What was answered from the sources without a card, with where.
