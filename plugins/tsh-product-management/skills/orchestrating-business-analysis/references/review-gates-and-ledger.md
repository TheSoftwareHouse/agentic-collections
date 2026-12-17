# Review gates and the gate ledger

Five gates stand between raw workshop material and a Jira backlog. No data reaches
Jira without explicit approval at all of them.

| Gate | After | The user is deciding |
| --- | --- | --- |
| **0** | The intent brief | Is this the right scope, with the right exclusions and candidate epics? |
| **1** | Task extraction | Is this the right epic and story breakdown? |
| **1.5** | Quality review | Which suggestions refine the list, and which are rejected? |
| **1.75** | The roadmap proposal | Are these waves, tracks and stable IDs right? |
| **2** | Jira formatting | Push this, to this project, now? |

## The ledger

A BA session is long and its context may be summarized, so gate state lives in a
file, never in the conversation. Create
`specifications/<workshop-name>/.gates.md` at the start of the session:

```markdown
# Gate Ledger — <workshop-name>

| Gate | Artifact | Status | Approved at |
|---|---|---|---|
| 0 | intent-brief.md | pending | — |
| 1 | extracted-tasks.md | pending | — |
| 1.5 | quality-review.md | pending | — |
| 1.75 | .roadmap-proposal.md | pending | — |
| 2 | jira-tasks.md | pending | — |
```

Rules:

- **Read the ledger. Never treat a gate as approved because it felt approved
  earlier in the conversation.**
- Write the approval **before** taking the action it unlocks.
- **The Gate 2 row must name the target project key** — `project ACME` — plus
  whether the approval covered a batch push or a single task. The key is
  machine-read: the hook matches every write's target project against the
  approved row, so a row without the key does not unlock that project's writes.
  The hook reads the Status cell: it must say `approved` and nothing else, and a
  pending row is not unlocked by the word anywhere else in it. Each Done or PO APPROVE
  task the push reopens ends the same row: `project ACME, reopen ACME-12, reopen ACME-13`.
  **Record `reopen <KEY>` only once that reopen is approved, and put no refusal in the
  row.** The hook reads the item, not the sentence around it: a refusal written before
  it, as in "PO said no — reopen ACME-12", approves the reopen.
- Record Roadmap Review in the `1.75` row **before** writing
  `specifications/projects/<project-name>/roadmap.md`. The draft at
  `.roadmap-proposal.md` may be written and revised freely; the project roadmap may
  not.

## Sources, and resuming a session

A session can resume days later, after new decisions have landed. So each gate
records what it relied on, in a table of its own **below** the gate table:

```markdown
## Sources

| Source | Last changed | Read | Gates |
|---|---|---|---|
| KB/docs/decisions/README.md | 2026-10-30 | 2026-11-01 | 0, 1 |
| KB/docs/product/refunds.md | 2026-10-12 | 2026-11-01 | 0 |
| specifications/refunds/cleaned-transcript.md | 2026-10-31 | 2026-11-01 | 0, 1 |
```

- **Source**: a path; `KB/` is the root of the project's knowledge base. **The first
  column is always a path, never a number**, for the reason the Rework rounds table
  gives.
- **Last changed**: the source's last commit in the knowledge base
  (`git -C "<KB>" log -1 --format=%cs -- <path>`), or the file's date for a local file.
- **Read**: the day the gate used it. A row read again later gets the new date.

Add the rows when you record a gate's approval, for every source that gate relied on:
the knowledge-base decisions index and documents, cleaned transcripts, the brief, the
designs.

**On a resume** — a ledger that already records an approved gate — check before
writing anything:

1. When the project has a knowledge base, locate and sync it by the reading rules of
   `/tsh-product-management:navigating-project-context`, then list what changed since
   the oldest **Read** date:
   `git -C "<KB>" log --since=<date> --format='%cs %h %s' -- docs/decisions/ <the KB sources in the table>`.
   A new record, or one whose status changed, is read; only a binding status binds.
2. List files in the workshop folders changed after that day — a new transcript,
   notes, a design export — with
   `find specifications -name '*.md' -newermt '<date> 23:59:59'`. Leave out the
   session's own outputs — the ledger, `intent-brief.md`, `extracted-tasks.md`,
   `quality-review.md`, `.roadmap-proposal.md`, `jira-tasks.md`: they are what the
   gates produced, not what they read.
3. **Nothing newer that changes the scope** — including a newer change to a document
   no gate relied on: say so in one line, with the date, and go straight on with the
   next step of the procedure in the same turn. Do not stop to ask whether to continue.
4. **Something newer**: name each item — what, when, which gate's sources it touches —
   before anything else. When it changes the scope of an approved artifact, stop and
   ask by `${CLAUDE_PLUGIN_ROOT}/shared/asking-for-a-decision.md` which gate to reopen.
   When it does not, say why and continue.

**After each gate**, offer a fresh session in plain text, with the line that resumes
it, for example: *"Gate 1 is recorded. A fresh session keeps this one short; resume it
with: Resume the refunds business analysis from
`specifications/refunds/.gates.md`."* The choice stays the user's.

## Session artifacts

In `specifications/<workshop-name>/`: `.gates.md` (ledger), `cleaned-transcript.md`,
`workshop-context-summary.md` (Explore Mode only), `intent-brief.md`,
`extracted-tasks.md`, `quality-review.md`, `.roadmap-proposal.md` (draft),
`jira-tasks.md`, `.jira-snapshot.json` (written at import, refreshed after each verified
push), and `.jira-current.json` with `jira-drift.md` from the last comparison with Jira.
Outliving the session, in
`specifications/projects/<project-name>/`: `roadmap.md`, `task-baseline.md` and
`domain-dictionary.md` — the dictionary keeps its own gate ledger,
`.dictionary-gates.md`, at that same project scope, not `.gates.md`.

## Never renumber the Jira gate

The `2` row is read by the `PreToolUse` hook this plugin ships, which denies
Atlassian write calls while it is unapproved. **The hook matches that row by
number.** A gate inserted at `2` would point the hook at the wrong row, and
approving something unrelated would silently unlock Jira writes. Roadmap Review is
numbered `1.75` for exactly this reason.

If a Jira write is blocked, do not look for a workaround. Check the ledger, and if
the gate genuinely has not been approved, go back and get approval.

## An approval is scoped, and archiving closes it

The hook reads only **live** ledgers — anything under a `sessions/` archive
directory is history and unlocks nothing. And an approval unlocks writes only for
the project key its row names: workshop one's `project ACME` approval does not
open pushes to `BETA`, however many approved rows the repository accumulates.

One residual the hook cannot close: two live workshops pushing to the **same**
project share gate state, because a tool call carries no signal of which workshop
it serves. The mitigation is the workflow's own final step — archive the session
right after post-push verification, which takes its ledger out of play.

## After Gate 1: the open questions go to the register

A project keeps its questions in one place: the knowledge base's `questions/` when it
has one, otherwise the workshop folder's `open-questions.md`, the local register of
`/tsh-product-management:managing-open-questions`. Never both, and never a list of the
backlog's own. Right after recording Gate 1, hand that skill every draft under
`## Open Questions for Stakeholders` in `extracted-tasks.md`, at once:

1. Each goes through its search of the sources first. One the sources answer gets no
   card; its answer goes into the story it blocks.
2. The rest are written by its rules for what earns a card, **in one change**: in a
   knowledge base one branch, each git step asked once for the whole batch, never a
   branch per question, and Gate 1.5's questions later go onto the same branch while it
   is not merged; a local register is edited in place.
3. In `extracted-tasks.md`, replace the draft table with the line of IDs, and cite
   each ID in the story it blocks.
4. Run the backlog check again with `--questions` naming the register — the copy in
   its write worktree while that branch is not merged: every ID resolves, and the
   backlog holds no question text of its own.

## After Gate 1.5: confirm the tasks, then propose the roadmap

Once accepted suggestions are applied, summarize what changed in
`extracted-tasks.md` — stories added, criteria added, stories modified — and offer
the complete updated list if the user wants it. Proceed only after they confirm.

Then route the confirmed tasks, accepted findings, project baseline and any
existing roadmap to `roadmap-planner`, and run **Roadmap Review** as a distinct
gate. Write the proposal to `.roadmap-proposal.md` and review it from the file: a
proposal is four tables across every epic in the project, so it neither fits in a
gate question nor survives compaction. Validate:

- project-scoped stable epic IDs issued or reused correctly;
- an explicit `Match` decision with evidence, or `Review required`, wherever an
  incoming epic supplied no ID;
- historical entries and delivery history retained, with no prior ID reassigned;
- one wave allocation per active epic, or a documented exception;
- matching stable IDs across the client-facing and internal views;
- a demonstrable client outcome for every wave, and no enabler-only wave;
- tracks safe under the declared dependency and shared-contract state;
- blockers and required shared contracts visible;
- an updated Change Log.

## The backlog check, before Gate 1 and Gate 2

A gate rests on checks a script decided, not on how sure the model sounds. Before
Gate 1 run it on `extracted-tasks.md`; before Gate 2 on `jira-tasks.md`, with the
import snapshot when the backlog came from Jira:

```shell
python3 ${CLAUDE_PLUGIN_ROOT}/skills/orchestrating-business-analysis/scripts/check_backlog.py check specifications/<workshop-name>/jira-tasks.md \
  --questions <the open-questions register> \
  --snapshot specifications/<workshop-name>/.jira-snapshot.json
```

`--questions` names the register `/tsh-product-management:managing-open-questions`
uses: the knowledge base's `questions/README.md` and any file it lists — in the write
worktree while its branch is not merged — or the workshop folder's `open-questions.md`. It prints a JSON report.

| Exit | Means | Do |
| --- | --- | --- |
| 0 | No blocking finding | Ask the gate. Put every advisory finding in the question's *problem* block, and name each check under `skipped`: a skipped check never counts as passed. |
| 1 | Blocking findings | Do not ask the gate. Fix each finding in the file — a fix that needs the user's decision is asked by `${CLAUDE_PLUGIN_ROOT}/shared/asking-for-a-decision.md` — and run the check again. A change to a protected task is never fixed by editing it further: restore it from the snapshot. |
| 2 | The script failed | Stop and show the error. Never ask the gate as if the check had passed. |
| 3 | No blocking finding, but part of the backlog is in a format not recognised: no story heading it can read, or question IDs in another form than Q-NNN | The check neither passed nor failed. Show each entry under `not_recognised`, then ask the person by `${CLAUDE_PLUGIN_ROOT}/shared/asking-for-a-decision.md`: bring the backlog to the recognised form and run the check again (recommended), or go on with that check not run. Record the answer in the ledger's **Checks not run** table before asking the gate, and name it in the gate question. |

Blocking: a story with no acceptance criteria; numbered criteria with a gap or a
repeat, or one criterion written twice; a question ID no register holds; a reference
to nothing (a missing file, a story or epic not in the backlog, a parent naming no
epic); a Jira field over 32,767 characters; a change to a task protected at import,
but for a new Changelog entry. Advisory: a vague word where a number belongs, a story with no error path, an
open marker with no question ID, a closed question still cited, a field close to the
limit. Whether a criterion carries one behaviour is the quality reviewer's call.

**The quality reviewer gets the JSON verbatim**, pasted into its prompt, never
summarised.

**Checks not run.** A person's answer to "format not recognised" lives in the ledger,
in a table of its own **below** the gate table, so a resumed session does not ask again
and nobody later reads the gate as fully checked:

```markdown
## Checks not run

| Check | File | Why | Decision | Date |
|---|---|---|---|---|
| unknown-question | extracted-tasks.md | OQ-3, OQ-4 are not Q-NNN IDs | go on: the questions move to the register at Gate 1 | 2026-12-08 |
```

The first column is always the check's name, never a number, for the reason the Rework
rounds table gives. A new run of the check that recognises the format again needs no
row; one that still does not asks again only when the entries changed.

## The verdict before Gate 2

After the backlog check passes, send `jira-tasks.md` to the `backlog-quality-reviewer`
agent in **verdict mode** — ask for the verdict as its last line only, never first as
well — with the check's JSON verbatim and the workshop sources
(cleaned transcripts, `intent-brief.md`, the binding decisions when the project has a
knowledge base). Route on its last line only:

| Last line | Do |
| --- | --- |
| `Verdict: READY FOR REFINEMENT` | Go on to the comparison with Jira, then Gate 2. The Gate 2 question shows the verdict. |
| `Verdict: REWORK REQUIRED — Story 1.2#2, …` | Fix each named story and criterion — for a frozen task, in its Changelog entry only, by the Protected Status Policy — add a round for each story in **Rework rounds**, run the backlog check again, then the verdict again. `#2` is the second criterion in that story's list. |
| Anything else, or no verdict line | Send it back once, naming the missing line. Never read a verdict into prose. |

**Show the verdict line verbatim**, on a line of its own, wherever you report it — to
the user, and in the Gate 2 question. Never paraphrase it, shorten it or translate
it: `Story 1.2#2` stays `Story 1.2#2`.

**Two rework rounds per story.** A story whose third verdict would still be REWORK
REQUIRED goes to the user instead, as a decision by
`${CLAUDE_PLUGIN_ROOT}/shared/asking-for-a-decision.md`: fix it by hand, push it with
the open findings named, or stop. A change the user asks for is not a round: record
it as `user-directed` in the Note, then send the story to the verdict again — a
verdict covers only the text it saw.

Count the rounds in the ledger, in a table of their own **below** the gate table:

```markdown
## Rework rounds

| Story | Rounds | Last verdict | Note |
|---|---|---|---|
| Story 1.2 | 1 | REWORK REQUIRED — Story 1.2#2 | — |
```

**The first column is always the story, never a number.** The Jira hook reads any
row of `.gates.md` that opens with `| 2 |` as the Gate 2 row; a counter there would
unlock Jira writes. For the same reason no new gate ever takes the number 2.

## Asking well

**Every gate question is a decision question**, so it follows
`${CLAUDE_PLUGIN_ROOT}/shared/asking-for-a-decision.md`: the six blocks as text before
the call — the decision, today, already decided, the problem, the options, your
recommendation — then one full-sentence `question`, the recommended option first with
"(Recommended)". At Gate 0 the recommendation is approving the brief or one named
revision, with the reason. A gate that points at a file keeps the blocks short: what
the file holds, and what in it is uncertain or needs the person's eye.

**Gate approvals and destructive confirmations: exactly one question per call.**
Gate 0, Gate 1, the Gate 1.5 disposition, Roadmap Review, Gate 2, "which Jira
project", "push now?" — each gets the user's full attention.

**Item-level clarifications: batch up to 4 independent questions per call.** Never
batch two questions about the same story; a later answer would invalidate the
earlier one.

- `header` is a chip of **max 12 characters** — `Story 1.2`, `Epic 2`, `Jira push`,
  `Priority`.
- The `question` text carries the full context and opens with the parent epic and
  story title: *"[Epic: User Auth > Story 1.2: User can log in] The transcript
  mentions SSO but the Figma shows email/password only. Which scope is correct?"*
- 2–4 options, `label` 1–5 words, the reasoning in `description`, the recommended
  one first. The user always gets a free-text "Other" — do not add one.
- **Order by impact**, so a user who stops answering after two has still answered
  the two that mattered.
- **Large review sets go to a file, not to popups.** Gate 1.5 with 20–40
  suggestions, Gate 1 with 15+ stories, an imported backlog of 50+ issues: write
  the full set to its markdown file and ask one disposition question against it.
- Exhaust the materials first. Never ask what the transcript, Figma, PDFs or
  codebase already answer.
