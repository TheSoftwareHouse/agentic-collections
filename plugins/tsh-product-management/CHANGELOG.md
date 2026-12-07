# Changelog

All notable changes to `tsh-product-management` are documented here. The format
follows [Keep a Changelog 1.1.0](https://keepachangelog.com/en/1.1.0/) and the
versions are the `version` field in
[`.claude-plugin/plugin.json`](.claude-plugin/plugin.json).

**One deliberate deviation: there is no `[Unreleased]` section.** The marketplace
serves plugins straight from `main`, so merging *is* releasing — an entry parked
under `[Unreleased]` would be false the moment it was pushed.

Teammates receive these updates by running `/plugin update` — a change to this file
alone reaches nobody.

## [0.7.0] - 2026-12-03

### Added

- **A knowledge base can say how it is read.** Its `CLAUDE.md` may carry a section,
  "How this knowledge base is read", with three things: a context map from topic to
  where it lives, the decision statuses that bind, and which source wins when two
  disagree. `navigating-project-context` reads it before anything else. A project that
  builds on decisions before they can be confirmed can now declare a status such as
  `Assumed` binding: those records are treated as constraints and cited with their
  status. A knowledge base without the section is read exactly as before — only
  `Accepted` binds.
- **The `project-context-librarian` agent reads a knowledge base for one topic** and
  returns what binds, what is still open, where sources contradict each other and what
  is not covered, each with its file and status. It is read-only: no write tools, no
  shell. `navigating-project-context` sends it every lookup whose topic sits in two
  or more workspaces, however short the documents, so the reading stays out of the
  conversation, and dates every source it reports.
- **A knowledge base keeps a todo list of findings.** A new knowledge base gets
  `todo/README.md`: one list of what nobody has decided yet — two documents that
  disagree, a document older than the code — each with its evidence, the owner who
  decides and a status (`open`, `taken` with where it went, `rejected` with why). A row
  is never deleted and an ID never reused; a project whose list grows can split it by
  role or workspace. When `navigating-project-context` or the librarian finds a
  contradiction, the answer cites the item that already holds it, or drafts the next
  one and offers it to `writing-project-knowledge`. A proposal that does not bind is
  reported as still open, never as a contradiction, so it adds nothing to the list. That skill writes the row on a
  branch like any other change, and records a disagreement it cannot settle there
  instead of fixing one side. An existing knowledge base gets `todo/README.md` the
  first time an item is written; its `scripts/check_links.py` is left alone, so until
  the repository owner copies the new checker from a freshly scaffolded knowledge
  base, nothing stops a link from `docs/` into `todo/` there and reviewers check it by
  hand.
- **One command runs every check, and a pre-push hook runs it before a push.** A new
  knowledge base gets `scripts/check_repo.py`, which runs the link, table, decision and
  plugin checks and fails if any fails, and `.githooks/pre-push`, which runs it on every
  branch push and refuses a push that changes or deletes the default branch. The first
  push of a new knowledge base to an empty remote still goes through.
  `initializing-project-context` turns the hook on (`core.hooksPath .githooks`) in the
  clone it creates; everyone else runs that one command, which `README.md`, `GUIDE.md`
  and the closing report give. Before a push, the knowledge-base skills check whether
  the hook is on and, when it is off, show the command without running it.
- **A link to a heading that does not exist fails.** `check_links.py` now checks
  `#section` and `file.md#section` against the target file's headings and explicit
  anchors, in GitHub's and Bitbucket's form; a link inside code, fenced or in backticks,
  is not checked. `repairing-project-context-links` knows how
  to repair one.
- **An agent edits a knowledge base only in a write worktree.** A new hook denies an
  Edit or Write in a person's clone of a knowledge base once the clone has a remote, and
  names `writing-project-knowledge`, which makes the change on its own branch in a
  worktree beside the clone. It acts only in a repository with a `.tsh-worktree-only`
  file at its root, which `initializing-project-context` now creates in every new
  knowledge base. A clone with no remote yet is exempt, and every other repository is
  left alone, at about the cost of starting Node once per edit. **An existing knowledge
  base is not covered until it adds that file**, through a pull request; copy it from a
  freshly scaffolded one. A team that works on branches in its clone deletes it the same
  way.
- **Open questions for the client or the tech team have one register.** The new skill
  `managing-open-questions` adds a question, records its answer, closes it and lists
  what is open. It adds a card only after the knowledge base and the workshop material
  turned out not to answer it. A card names what the question blocks and who answers
  it, and sits in a business or a tech section, each with its owner. A card closes once
  the answer is in a story, a document or a decision record: it leaves the open part,
  and one row under *Closed* keeps the question, the answer, where it went and the
  date; every document under `docs/` that cites the question then cites what carries
  the answer, in the same change. IDs (`Q-001` and on) are never reused. The register is `questions/README.md` in
  the knowledge base, which a new knowledge base now gets and an existing one gets with
  its first question. A project without a knowledge base keeps it in the workshop
  folder, `specifications/<workshop>/open-questions.md`, on that machine only; once a
  knowledge base exists, the skill offers to move it there, so a project never has two.
  `analyzing-discovery-context`, `processing-workshop-transcripts` and
  `reviewing-backlog-quality` now offer to add the questions they leave unanswered.
- **A refinement on a fixed-scope project can be checked for unpriced work.** The new
  skill `detecting-scope-changes` compares a meeting's transcript with the agreed scope
  and adds every difference to `docs/baseline/change-requests.md` as a proposed row:
  category (new, extended, reduced, clarification), a proposed verdict (change-request
  candidate, not a change request because it is a small logical change or a backlog
  gap, clarification, unclear), a proposed size from XS to XL and the transcript's
  timestamps. The comparison runs in the new read-only `scope-change-detector` agent;
  the skill writes the rows on a branch, appends only, and leaves the business
  analyst's, developers' and project manager's columns empty. Questions a row raises
  become cards in `questions/`. The agreed scope is compared as it stood at a git tag
  the project names in `docs/baseline/README.md`, never with the documents as they
  are today; the new `shared/frozen_scope.py` copies it out without changing the
  repository. A project that has not frozen a scope gets no comparison, only how to
  freeze it. A new knowledge base's `docs/baseline/README.md` says where both live,
  gives default size limits, and shows a contract rule such as "XS is never a change
  request" only as an example: **no such rule is on until the repository owner lists
  it**, so a default never hides a change the client should be asked to pay for. An
  existing knowledge base copies that section from a freshly scaffolded one.
- **A knowledge base says how a document is retired and how a source is cited.** A new
  knowledge base gets `conventions/deprecation.md` — an outdated document is deleted in
  the same change, kept only for a listed reason, and then carries a banner naming its
  successor and the reason — and `conventions/citations.md`: links stay inside the
  repository and never point into `todo/`, anything outside is cited as text, and a
  question is cited by its ID with a link to `questions/README.md`, never to a card's
  heading, which moves when the card closes. `CLAUDE.md` links both.
  `writing-project-knowledge` follows them; in a knowledge base without them it uses the
  same rules as its built-in default. An existing knowledge base copies the two files
  from a freshly scaffolded one.
- **A decision that binds is carried into the documents it changes.** Asked to record a
  decision, change a record's status or replace a record in a knowledge base,
  `writing-project-knowledge` first finds the documents the decision makes wrong and
  names them before the branch is created. The record still goes through
  `/tsh-core:managing-decision-records`. When the record ends with a binding status, each
  document is brought in line in the same change, or gets a `todo/` item when it cannot
  be yet, and the report names the owner of every workspace touched. A record that does
  not bind changes nothing. Under a binding status the project added, such as
  `Assumed`, the changed passages cite the record with its status, and the options the
  decision chose between stay until it is `Accepted`; then they are retired by the
  deprecation convention. The knowledge base's `CLAUDE.md` and the shared guide say so
  too, so the rule holds whichever skill writes the record.
- **A question that asks you to decide is a briefing.** The new
  `shared/asking-for-a-decision.md` gives every such question six blocks, in order —
  the decision, how it works today, what is already decided, the problem, at most
  three options, and one recommendation — in plain words, with every term explained
  in the same sentence and the recommended option first. A small choice gets one line
  per block; the order and the recommendation stay. The business-analysis gates, from
  Gate 0 to the Jira push, ask this way, and so does every skill of this plugin that
  stops for a decision. The fixed consent questions of the knowledge-base write flow
  are unchanged.
- **A cleaned transcript is checked against the knowledge base.** When the project has
  one, `processing-workshop-transcripts` adds "Against the knowledge base" to the
  cleaned transcript: each decision and requirement of the meeting agrees with a
  source, conflicts with one — both named, with the owner who decides, and a binding
  decision is never silently overridden — or is new. With a local backlog in the
  workshop folder it also lists the proposed impact on the backlog. It then routes each
  conflict to its decider, a `todo/` item or an open question, and on a fixed-scope
  project offers `detecting-scope-changes`.
- **A refinement can be prepared as an agenda of decisions.** The new skill
  `preparing-refinement-agendas` fixes the topic's scope in one sentence, reads the
  knowledge base, the open questions, the todo list and the local backlog, and sorts
  every finding as decided, contested, unknown or unsupported — asserted in the backlog
  with no source behind it. A disagreement the owner of a topic settles goes to
  `todo/`, to settle before the meeting; only what the client or the tech team must
  answer becomes a question card, cited by its ID. Each agenda item is a decision
  request with a recommendation, in plain words for the people in the room, ordered by
  the process rather than by story number. It writes
  `specifications/<workshop>/refinement-prep.md` and changes no story, document or
  decision.
- **A script checks the backlog before Gate 1 and Gate 2.**
  `orchestrating-business-analysis/scripts/check_backlog.py` reads `extracted-tasks.md`
  or `jira-tasks.md` and prints a JSON report. Blocking findings stop the gate until
  they are fixed: a story with no acceptance criteria, numbering gaps or a criterion
  written twice, a question ID no register holds, a reference to nothing, a Jira field
  over 32,767 characters, a change to a task that was protected at import. Advisory
  findings are listed at the gate: vague words where a number belongs, a criterion
  with two behaviours, no error path, open markers with no question ID, closed
  questions still cited. A check that cannot run is reported as skipped, never as
  passed; the wording heuristics are English only. The quality reviewer gets the JSON
  verbatim.
- **An import from Jira keeps a snapshot.** Import mode now writes
  `.jira-snapshot.json` beside `jira-tasks.md`: each issue as Jira returned it —
  status, last update, summary, description, criteria — and its block as first
  written locally. The backlog check uses it to refuse a changed protected task.
- **A push never overwrites what someone changed in Jira.** Before Gate 2, and before
  pushing a single task, `formatting-jira-issues` reads the issues again and
  `scripts/compare_with_jira.py` compares them with the snapshot: changed locally,
  changed in Jira, changed on both sides, present on one side only. A Jira change is
  settled before the push — take Jira's version (recommended), keep the local one, or
  edit by hand — and each conflict is asked on its own; a task whose Jira status is now
  protected is named with its local change, never dropped silently. After taking
  Jira's version the backlog check runs again. Without a snapshot, the differences are
  listed with one decision for all of them. The snapshot is refreshed after every
  verified push, and created then when the backlog was never imported.
- **Gate 2 waits for a one-line verdict.** After the backlog check, the
  `backlog-quality-reviewer` agent judges `jira-tasks.md` in a new verdict mode and ends
  with exactly one line: `Verdict: READY FOR REFINEMENT`, or
  `Verdict: REWORK REQUIRED — Story 1.2#2, …` naming each story and criterion. The
  workflow routes on that line, never on its reading of the review, and never gives
  the verdict itself. A missing error path blocks only a story with an action that can
  fail — a save, a payment, a call to another system, a form, an import; elsewhere it
  is a note, so nobody writes artificial failure criteria. Each story gets at most two
  rework rounds, counted in a "Rework rounds" table of `.gates.md` keyed by story,
  never by a number the Jira hook could read as Gate 2; then the user decides. A
  change the user asks for is not a round. Gate 2 shows the verdict.
- **A resumed session checks what landed since.** Each gate records the sources it
  relied on in a "Sources" table of `.gates.md`, with their last change and the day
  they were read. On a resume, before writing anything, the workflow lists every
  decision, transcript or source newer than those dates — the knowledge base through
  `git log`, the workshop folders by file date — says so in one line when there is
  nothing, and stops to ask which gate to reopen when something newer changes the
  scope. After each gate it offers a fresh session with the line that resumes it, in
  plain text, not a hook.
- **A finished story takes a change through a Changelog.** A Done or PO APPROVE task
  keeps its body frozen; a change goes in as a new `h2. Changelog` entry at the end of
  its Description, and the push appends it, moves the issue back to To Do and comments
  what changed and why. A task in progress takes an entry too, keeps its status, and
  the user is told the issue is being built or tested. A Cancelled task takes no
  change. The Jira write guard lets a Done or PO APPROVE issue be written only when its
  block carries the Changelog and the approved Gate 2 row names it as `reopen <KEY>`;
  the backlog check allows a new Changelog entry on such a task and blocks any other
  change to it; and the comparison with Jira now says a local change to a Done or PO
  APPROVE issue "will go as a Changelog entry".
- **The quality review checks known traps, and a project can grow its own.**
  `reviewing-backlog-quality/references/known-traps.md` keeps defects that once passed a
  review, each as a mechanism and a check: an empty search is not evidence of absence,
  Jira's limit is measured after rendering, a decision parked "for the refinement", a
  story gone stale under a sibling. A project adds its own in its knowledge base, in
  `docs/product/known-traps.md` or the file its context map names, through
  `writing-project-knowledge`; the review reads both lists and cites the trap a finding
  comes from.
- **The quality review judges how each criterion is written.** New Pass L, in Lite and
  Full mode, asks of every criterion whether QA can test it, whether two developers
  would build the same thing, whether it has numbers instead of adjectives, one
  behaviour, "nothing found" kept apart from "the request failed", and an outcome its
  actor can observe — a person or another system, so an API response, an error code
  or an event is a valid outcome and only internal detail is flagged. Across sibling
  stories it looks for a retry or time limit one story has and its sibling lacks,
  numbers on one screen that do not add up, a race exposed by a removed waiting step,
  and a mandatory field that skips records loaded at launch. Each finding carries the
  rewritten criterion. A value no source gives — a number, a message text — is never
  invented: the rewrite holds a visible placeholder and proposes a question.

### Changed

- **A Done, PO APPROVE or in-progress task is no longer refused outright.** Until now
  every change to a Done, Cancelled or PO APPROVE task was refused, which pushed people
  to edit Jira by hand; such a change now goes through the Changelog, and only
  Cancelled is refused.
- **The `DEPRECATED` banner names why the document is kept**: it gains
  `Retained because: <reason>`, since keeping an outdated document is now the
  exception.
- **The pipeline of a new knowledge base runs `check_repo.py`** instead of each check in
  turn, so the pipeline, the hook and a person run exactly the same checks. An existing
  knowledge base keeps its scripts, pipeline and hook settings; to get these, copy
  `scripts/`, `.githooks/` and `bitbucket-pipelines.yml` from a freshly scaffolded one,
  by hand.

- **A decision record is cited with its status**, for example
  `(docs/decisions/0004-payments.md · Accepted · changed 2026-09-12 · owner: Jane Doe)`.
- **A new knowledge base gets the section, filled with the defaults**, and
  `conventions/decisions.md` says how a project adds a binding status of its own.
  `tsh-core:managing-decision-records` is unchanged and still writes the five standard
  statuses. An existing knowledge base picks this up only when someone copies the
  section from a newly scaffolded `CLAUDE.md` into its own, by hand.

## [0.6.0] - 2026-11-13

### Changed

- **The Jira write guard understands Atlassian's v2 tool surface.** The Atlassian
  server bundled in `tsh-core` 0.14.0 no longer has one tool per operation: most calls
  go through `discover` and the `executeRead` / `executeWrite` / `executeDestructive`
  runners, which name the real operation in an argument. The guard used to look only at
  the tool name, so every runner call looked unrecognisable. It now reads the operation
  name. Update this plugin together with `tsh-core` 0.14.0: on the old guard, v2
  reads are held for confirmation. Outside a business-analysis session the guard still
  stands down, as before.
- **Reads are never held.** `discover` and read operations through `executeRead` run
  without a prompt. `executeRead` passes only an operation the guard recognises as a
  read: a write-verb operation sent through it is gated like a write, and one with a
  verb the guard does not recognise is held for confirmation, the same as any
  unrecognised call.
- **Jira writes through `executeWrite` and `executeDestructive` are denied** before
  Gate 2 is approved, outside the approved project, and on a protected issue — the
  same as a primary `createJiraIssue`. An operation whose name carries `issue` counts
  as a Jira write as well, because the server accepts v1 names such as
  `createIssueLink` as aliases of the v2 Jira operations.
- **Confluence and Bitbucket operations go to the normal permission prompt**, as
  Confluence tools already did; neither policy is about them.
- **A runner call without a usable operation name is held for confirmation** rather
  than waved through, so a call the guard cannot read is not a way past it.

### Fixed

- **A Jira issue link could touch a protected issue or an unapproved project without
  being stopped.** The guard did not read a link's `inwardIssue` and `outwardIssue`
  fields, so once Gate 2 was approved, a link between a protected issue and another
  one, or into a project the Gate 2 row does not name, went through unchecked. Both
  fields are now checked like any other issue key. This applies to the v1
  `createIssueLink` tool as well, so it matters even before you move to v2.

## [0.5.2] - 2026-11-12

### Added

- **Behavioural eval cases** in `evals/`: `knowledge-write-no-fallback-when-flow-fails` checks that when the write flow cannot start, a knowledge-base write stops instead of writing into the person's clone. They are repository tooling, run
  locally with `scripts/run-behaviour-evals.sh`; nothing an installer uses changes.

## [0.5.1] - 2026-11-04

### Fixed

- **The plugin description no longer overstates the Jira hook.** It said the hook
  "blocks any Jira write before the push gate is approved". The hook does less, by
  design: in a repository with no business-analysis session it stands down, so
  ordinary Jira work elsewhere is never blocked, and approval is scoped to the project
  named in the Gate 2 row. The description, in `plugin.json` and the marketplace
  listing, now says that. The hook itself is unchanged.

## [0.5.0] - 2026-10-29

### Added

- **The knowledge base works wherever people clone it.** A code repository now names
  its project's context repository by git URL — Bitbucket, GitHub or any host, SSH or
  HTTPS — instead of the sibling folder `../<slug>-context`. The first time a skill
  needs project facts it asks once where this person's clone is or should live (an
  existing clone above the repository, `~/.tsh/context/<slug>/`, or any folder), then
  remembers it for every repository of the project. Flat layouts with several projects
  side by side, a project folder holding the clone and the code, scattered
  repositories and T3 worktrees all resolve without a question per session. One gap
  remains: a T3 worktree of a client repository has no local settings, so the
  project's own plugin does not load there; the knowledge base is still found.
- **Reads are kept current without touching work in progress.** Before reading, the
  clone is fetched at most every ten minutes, never prompting for a password, and
  fast-forwarded only when it is on the default branch with no uncommitted changes.
  On any other branch or with changes in progress it is read as it is, and the answer
  says so first. A local file in the way of the update, or history rewritten on the
  server, is named as such; for the second the skill offers a fresh copy beside the
  old one. Nothing ever merges, rebases, stashes, resets or switches branches.
- **Writes go on their own branch, and every git step waits for its own yes.**
  `writing-project-knowledge`, `adding-project-context-workspace` and
  `repairing-project-context-links` propose a branch from the approved version in a
  separate worktree, and create it, commit it and push it only after three separate
  answers — the commit after the person has seen the change. `write_worktree.py`
  refuses each step without `--yes`, as `tsh-core:managing-git-worktrees` does. The
  default branch is never pushed; the pull request is opened by a person. Every
  question names where the change lands — the repository and its URL, the branch, the
  folder — and whether it stays on this machine or is sent.
- **Answers cite their sources with a date and an owner.** `navigating-project-context`
  names the file, its last change and the owning workspace's owner behind every fact,
  and can read a project by URL with no code repository at all.
- **`initializing-project-context` has three modes.** *New project* scaffolds the
  context repository, commits it locally, and publishes it to an empty remote only
  after asking — code repositories and the URL are optional, so a lead can start
  alone. *Attach repository* connects a code repository: committed settings and a
  `CLAUDE.md` pointer for the team's own repositories, or a local-only setup that git
  never sees for a client's (`.git/info/exclude`, never the client's `.gitignore`).
  *Add URL* publishes a knowledge base started without a remote. The context
  repository's own settings go into its first commit, so a teammate opening it gets
  the project plugin too.
- **One name, one project.** Two projects with the same name would share one Claude
  Code marketplace, one plugin and one clone on a machine that has both, so each would
  read the other's knowledge and load the other's skills. *New project* now refuses a
  name this machine already uses, *Attach repository* refuses a name it already uses
  for another URL, and a skill reading project facts stops with a clear message instead
  of reading the wrong knowledge base. SSH and HTTPS addresses of one repository count
  as the same project.
- **A guard for the project pointer.** A `PreToolUse` hook denies any edit that would
  remove or change the `tsh:project-context` block in `CLAUDE.md` or
  `CLAUDE.local.md`. It starts only for edits of those two files.
- **Two more checker scripts and a pipeline in every new context repository.**
  `check_decisions.py` catches two decision records with the same number — what two
  people writing at once produce; `check_plugin.py` keeps the project plugin
  Markdown-only — no `Bash` grant in the front matter, no shell command in any form
  Claude Code runs when a skill loads — and refuses a change to it without a version
  bump. `bitbucket-pipelines.yml` runs all four checkers on every pull request, and the
  report tells the lead to make it a required check. `GUIDE.pdf` goes into the first
  commit, so every teammate has it.

### Changed

- New context repositories no longer get a catalog `CLAUDE.md`: it was in no
  repository, so it reached only the person who ran init. Its rules moved into the
  context repository's own `CLAUDE.md`, and each connected code repository carries the
  pointer block.
- `GUIDE.md` no longer claims the assistant reads the knowledge base before every
  task. Part 1 is now a guide for non-technical readers: where their copy is, what
  happens on its own, what never happens without their yes, and how to change a
  document in the git host's web editor.
- Existing projects in the old sibling layout keep working unchanged; *Attach
  repository* moves a repository to the URL-based setup.

## [0.4.0] - 2026-09-18

### Added

- **A one-command scaffold for a project's context repository**, the new
  user-invoked skill `/tsh-product-management:initializing-project-context`. Run in
  the folder where a project should live, it asks four fixed questions — project name,
  owner (from git config, or "assign later"), where the catalog goes, and which extra
  delivery layers the project needs — then creates a project catalog `<slug>/` holding
  `<slug>-context/`. Started inside a code repository, it never nests the catalog
  there: it offers the parent folder as the catalog, or a new catalog beside the
  repository, and says which repository still has to move.
- **The generated knowledge base** carries five project workspaces (baseline,
  architecture, product, delivery, quality) and three layer workspaces every project
  has (backend, frontend, design), with `mobile` and `platform` available on request
  and any other layer — `data-pipelines`, `integrations` — by name, from a generic
  template. A custom layer that names an always-created workspace is dropped rather
  than given a second row in the area map, and one that is a synonym of it — `qa` for
  quality, `infra` for platform — is reported for the user to decide, because two
  folders on one topic split both the knowledge and the routing.
  Each has a `README.md` index and a `CLAUDE.md` naming exactly one owner, mirrored in
  the area map. **All decision records live in one folder**, `docs/decisions/`, with a
  `Scope` column instead of a folder per layer: one number sequence, one place to look,
  and the same location and five-status vocabulary as
  `/tsh-core:managing-decision-records`, so that skill works against it unconfigured.
- **A quality gate that runs without git.** `check_links.py` fails on a relative link
  that does not resolve or a filename that is not kebab-case; `check_tables.py` fails
  on a markdown table that would render wrongly — a ragged row, a blank line splitting
  a table, a trailer glued onto one. Both read the git index when there is one and walk
  the tree when there is not — or when the index is still empty after `git init`, with
  a warning — and neither passes an empty corpus.
- **Four model-invocable skills over any project's knowledge base**, in this plugin
  rather than copied into each project: `navigating-project-context` reads it and cites
  the source, `writing-project-knowledge` adds or updates a document in the owning
  workspace with its index entry and reviewer, `repairing-project-context-links`
  repairs what the checker scripts report, and `adding-project-context-workspace`
  creates a workspace with its owner and area-map row. A bundled
  `shared/locate_project_context.py` finds the context repository from the repository
  itself, from the catalog, or from anywhere inside a code repository beside it, so a
  fix to any of the four reaches every project with `/plugin update`. Decision records
  are deliberately left to `tsh-core` rather than duplicated.
- **The generated marketplace ships one empty plugin, `<slug>-shared`**, as the slot
  for extensions specific to that project. The scaffold copies data — the knowledge
  base, its conventions, its owners — and the two checker scripts, which must run with
  no plugin installed; it copies no skill.
- **The plugins are live the moment the skill finishes.** The context repository, the
  catalog folder and every selected code repository are registered through the
  `claude plugin` CLI and given a committed settings entry with a portable relative
  marketplace path, so no install command and no trust dialog stand between the setup
  and the first use. Each also enables `tsh-product-management` at project scope, so a
  teammate of any role gets the four knowledge-base skills without installing them. The closing report says explicitly that the current session cannot
  see the new plugin and a new one is needed.
- **A `GUIDE.md` in two halves**, one for readers who never open a terminal and one for
  engineers, rendered to `GUIDE.pdf` when pandoc or Chrome is available.

The skill never runs git and never overwrites a file; a second run reports what already
existed. It ships as one `SKILL.md`, two references
(`edge-cases.md`, `installation-mechanics.md`), four scripts (`probe.py`, `scaffold.py`,
`wire_repos.py`, `render_guide_pdf.py`) and the template tree under `templates/`.
`tests/smoke_test.py` replays, in a temporary directory, the edge cases found by running
it by hand — a catalog inside a code repository, a brownfield catalog, a folder name that
is not kebab-case, custom and colliding layers, an empty quality gate — plus the settings
merge and the knowledge-base locator; run it before changing the scaffold.

## [0.3.2] - 2026-10-02

### Fixed

- **The Gate 2 hook no longer blocks Confluence.** `hooks.json` matches `confluence`
  so the Atlassian server's mixed tool set reaches the script, and the script then
  applied the Jira Gate 2 policy to every non-read call — so `createConfluencePage`
  in a repository with a pending ledger was denied with "Gate 2 not approved",
  which broke the domain dictionary's own Confluence handoff. Both policies are
  about Jira issues; a tool whose name carries `confluence` and not `jira` now goes
  to the normal permission prompt.
- The hook matcher was case-sensitive while the script was not, so a server keyed
  `Atlassian` bypassed the hook entirely. The matcher now accepts either case.
- Community Atlassian servers name every tool `jira_get_issue`-style; the product
  prefix defeated the verb classification and held every read at the gate, contrary
  to the "reads are never gated" promise. The prefix is stripped before classifying.
- Consistency: `delegating-to-workers.md` said six workers ship (seven do); Import
  Mode saved to `specifications/<project-or-topic>/` where every other path uses
  `<workshop-name>`; the ledger's 1.75 row named `roadmap.md` although the artifact
  reviewed at that gate is `.roadmap-proposal.md`.
- `plugin.json`'s description now names the domain dictionary and the hook, matching
  what the plugin ships.

## [0.3.1] - 2026-09-21

### Changed

- **The Figma MCP server is now bundled by `tsh-core` 0.10.0, so it is no longer
  yours to connect.** The README called it "a prerequisite, not a bundled server"
  because it needed per-user authentication — which is exactly the property that
  makes a server bundleable, as Atlassian already showed. Figma's official remote
  server authenticates through `/mcp`, so it sits in `tsh-core` alongside Atlassian.
  Install `tsh-core`, sign in once per machine, and both work.
- Nothing in the workflow changed. `reading-workshop-materials.md` still says to
  check what the session actually exposes and never to assume a tool name, which
  stays right whether the server comes from `tsh-core` or from a teammate's own
  `claude mcp add`. Design analysis still reports a blocker rather than skipping
  silently when no Figma server answers.

## [0.3.0] - 2026-08-27

### Added

- **A per-product domain dictionary**, produced and maintained end to end by the new
  `managing-domain-dictionaries` skill and its entry point,
  `/tsh-product-management:domain-dictionary`. This is not domain-driven design —
  the dictionary records the client's own vocabulary: canonical terms, their
  source-language surface forms, and where a UI label differs from the identifier —
  through Harvest, Reconcile and Interview modes, checked by eleven review passes
  and reconciled against a live codebase without ever editing it. The skill ships
  as a 103-line `SKILL.md` plus five references: `dictionary-format.md`,
  `elicitation-protocol.md`, `review-passes.md`, `reconciling-with-code.md` and
  `handoff-and-portability.md`.
- **A new read-only agent, `terminology-extractor`** (`Read`, `Grep`, `Glob`). It
  runs the harvest reading pass over supplied material and the identifier sweep
  Reconcile mode diffs against the term table. It writes nothing and asks nobody —
  every dictionary write and every question to the client stays with the skill.
- **A new quality-review pass, Pass K — Terminology Consistency**, added to
  `reviewing-backlog-quality` and its `analysis-passes.md`. It flags a story using a
  banned term, a synonym where a canonical term exists, a term used with two
  meanings and no disambiguating context, or a status value outside the entity's
  state set. It runs in both Lite and Full mode, but only when a dictionary exists
  for the project — with no dictionary, it is skipped and the skip is recorded.
- **The rest of the workflow now knows the dictionary exists.**
  `orchestrating-business-analysis` suggests or consumes a project's dictionary and
  tracks it as a project artifact — no new gate; the five BA gates are unchanged.
  `extracting-epics-and-stories` uses canonical terms and keeps an
  unresolved-terms inbox. `formatting-jira-issues` uses canonical terms in issue
  titles and descriptions. `processing-workshop-transcripts`,
  `analyzing-discovery-context` and the `transcript-cleaner` and
  `discovery-analyst` agents harvest term candidates as they read.

## [0.2.0] - 2026-08-21

### Added

- **The plugin ships the business-analysis workflow.** It was a scaffold before
  this release; there is now a complete path from discovery workshop material —
  transcripts, Figma and FigJam, PDFs, an existing backlog — to Jira-ready epics
  and user stories and a per-project delivery roadmap. Start it with
  `/tsh-product-management:analyze-materials <materials>`, or
  `/tsh-product-management:explore-materials <materials>` when the material is too
  ambiguous to commit to a backlog yet.
- **Five human review gates, recorded in a file rather than in the conversation.**
  The intent brief (Gate 0), the extracted breakdown (Gate 1), the quality-review
  dispositions (Gate 1.5), the roadmap proposal (Roadmap Review, 1.75) and the Jira
  push (Gate 2) each need explicit approval, written into
  `specifications/<workshop-name>/.gates.md` **before** the action it unlocks. A
  long session can be summarized; the ledger survives that, and a memory of
  approval does not.
- **A `PreToolUse` hook that denies Jira writes until Gate 2 is approved**, and
  refuses to update an issue whose status is Done, Cancelled or PO APPROVE. It
  ships as `hooks/hooks.json`, so it is active however the workflow is entered —
  including a direct `formatting-jira-issues` invocation that never reaches the
  orchestrator. It costs nothing in sessions that never do BA work because the
  script stands down when no BA artifact is on disk, leaving ordinary Jira use
  elsewhere untouched. Reads are never gated — classification is an anchored read
  allowlist, so listing transitions or reading comments runs unprompted — and a
  tool it cannot classify is held with `ask` rather than waved through.
  The approval is **scoped and expires with the session**: the Gate 2 row names
  its target project key and unlocks writes to that project only, and anything
  archived under `sessions/` is invisible to the guard — a previous workshop's
  approved ledger or stale `🔒` marker cannot hold the gate open, or an issue
  hostage, for the next one. Protected tasks are recognized by parsing
  `jira-tasks.md` task blocks — a `🔒` in the task's `###` heading, or a
  protected `Status` value — rather than requiring the key and the marker to
  share a line, and the worked example now demonstrates the format.
- **Nine skills**: `analyze-materials` and `explore-materials` as user-invoked entry
  points, `orchestrating-business-analysis` running the workflow, and
  `processing-workshop-transcripts`, `analyzing-discovery-context`,
  `extracting-epics-and-stories`, `reviewing-backlog-quality`,
  `planning-delivery-roadmaps` and `formatting-jira-issues` doing the work.
- **Six read-only worker subagents** — `transcript-cleaner`, `discovery-analyst`,
  `backlog-extractor`, `backlog-quality-reviewer`, `roadmap-planner` and
  `jira-formatter` — so document parsing and analysis traffic stay out of the main
  conversation. They hold no write tools and no Atlassian access by construction:
  every file write, every user question and every Jira mutation stays with the
  orchestrator.
- **A systematic quality review** (`reviewing-backlog-quality`) that builds a domain
  model from the task list and runs eleven analysis passes over it — entity
  lifecycle, cross-feature state, bulk idempotency, dashboards, precondition
  guards, third-party boundaries, platform operations, error states, notifications,
  domain research, and a mandatory pre-roadmap delivery-readiness pass — then puts
  each finding through an individual accept/reject at Gate 1.5.
- **A Markdown-only delivery roadmap** (`planning-delivery-roadmaps`) with
  project-scoped stable epic IDs shared by a client-facing outcome-wave view and an
  internal coordination view. It creates no Jira releases or custom fields and
  mutates no status.

### Notes for installers

- **Jira needs the Atlassian MCP server**, which `tsh-core` bundles — install it and
  run `/mcp` once to authenticate. This plugin deliberately does not bundle a second
  copy.
- **Figma is a prerequisite, not a bundled server.** Design analysis is skipped, with
  a report, when no Figma MCP is connected.
- Migrated from the standalone `tsh-claude-collections` repository, restructured to
  this marketplace's conventions: no `tsh-` prefixes on component names, commands
  converted to user-invoked skills, and every skill split into a `SKILL.md` under
  ~150 lines plus `references/`.
