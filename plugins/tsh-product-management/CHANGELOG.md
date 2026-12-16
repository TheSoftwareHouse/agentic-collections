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

## [0.8.0] - 2026-12-10

### Changed

- **A finished story takes a change through a Changelog, instead of being refused.**
  Until now every change to a Done, Cancelled or PO APPROVE task was refused, which
  pushed people to edit Jira by hand. A Done or PO APPROVE task keeps its body frozen:
  a change goes in as a new entry under `h2. Changelog` at the end of its Description, and the
  push appends it, moves the issue back to To Do and comments what changed and why. A
  task in progress takes an entry too, keeps its status, and the user is told. A
  Cancelled task takes no change.
- **The Jira write guard lets such a task be written only when the approved Gate 2 row
  lists it as an item of its own, at the row's end**: `project ACME, reopen ACME-451,
  reopen ACME-452`. Nothing follows the reopen items, so a refusal can never trail an
  approval. Any other wording approves nothing — "do not reopen ACME-460", "won't reopen
  ACME-460", "reopen ACME-460 — rejected", "reopen ACME-460, rejected by the PO", or
  either key of `reopen ACME-451, ACME-460`. The item counts only in a row approved for
  the key's own project. A reopen allows only an edit, a transition or a new comment, by
  their whole names on the bundled Atlassian server — never a delete, an edit or removal of an
  existing comment, or a call through `executeDestructive` — and a key Cancelled in any
  live block stays closed.
- **A Changelog entry names the criterion it changes by number.** A change to an
  existing criterion cites its place in the story's list (`#4`); a rule the entry adds
  takes the next number after the last one in use and states it (`#9`). The criteria
  list of a finished story is frozen, so without the number two runs of the same change
  addressed it differently, and QA cited a criterion nobody could find.
- **The backlog check allows a new Changelog entry on such a task** — a new `h3.` entry
  at the end of the Description — and blocks any other change to it, an edit of an
  earlier entry and a second block with the same Jira key included; the comparison with Jira says a local change "will go as a
  Changelog entry". The Jira write guard checks that a reopen is approved, not what the
  edit sends: the frozen body rests on the backlog check. `formatting-jira-issues` gives
  the entry's form where it asks for one, since a bullet under the heading is blocked.
- **A task finished in Jira after the import is protected before the push.** The
  backlog check and the Jira write guard read the status `jira-tasks.md` and the
  snapshot hold, so a task closed in Jira since the import still read as To Do: its
  description could be overwritten and the issue moved back to To Do with no
  `reopen <KEY>`. The comparison now reports such a task with `marked_locally: false`
  and exits 1, and its new `protect` command writes Jira's status and the `🔒` into the
  file and the snapshot. After it the check blocks an edited body, on Cancelled too, and
  the guard asks for the reopen. `formatting-jira-issues` runs it before Gate 2, and in
  the single-task push.
- **A reopen cannot close the task again.** The guard refuses a transition of a reopened
  task whose destination, named in `targetStatus`, is exactly Done, Cancelled or PO
  APPROVE. It reads nothing else: a transition sent by its id or by the transition's
  own name, or into a status with another name, still passes.
- **A `reopen <KEY>` item is written only once that reopen is approved.** The guard reads
  the item, not the sentence before it, so "PO said no — reopen ACME-12" approves the
  reopen; the ledger rules and the push steps now say to keep a refusal out of the row.
- **The quality review and the fold rule follow the same policy.** The body of a Done,
  PO APPROVE, Cancelled or in-progress task takes no suggestion, and no story is folded
  into or out of one; a new Changelog entry is the one part the verdict judges. The
  orchestrator's push sequence, import mode and the worked Jira example used to say a
  protected task is always skipped; they now name the Changelog exception.

## [0.7.0] - 2026-12-09

### Added

- **A knowledge base can declare how it is read** in its `CLAUDE.md`: a context map,
  which decision statuses bind (a project may add one, such as `Assumed`), and which
  source wins. Without that section only `Accepted` binds, as before.
- **The read-only `project-context-librarian` agent** answers a lookup whose files sit in
  two or more workspaces, counted before any is read, so a one-line question goes to it
  too: what binds, what is open, what contradicts, each with its file and status.
- **A knowledge base keeps a todo list of findings**, `todo/README.md`: what nobody has
  decided yet, with its evidence and the owner who decides. Before creating it, or a
  register of questions, a skill searches for one the project already keeps under
  another name and asks; it never creates a second one silently. A contradiction found while
  reading is cited from it, or drafted into it.
- **`scripts/check_repo.py` runs every check, and a pre-push hook runs it before a
  push.** `initializing-project-context` turns the hook on only in the clone it creates,
  and never over a `core.hooksPath` already set in the global or system config; everyone else is shown the
  command.
- **A link to a heading that does not exist fails** in `check_links.py`. A link inside
  code is not checked.
- **A merge conflict left in a file fails** in a new `check_conflicts.py`, which
  `check_repo.py` runs: a line starting with `<<<<<<<` or `>>>>>>>`, outside a markdown
  code block. A register with git's markers used to pass every check, the pre-push hook
  included.
- **What a skill says about the server is current.** Before it says that a branch is
  merged or how far a clone is behind, or writes that into a file, it syncs again.
- **An agent's Edit or Write lands in a knowledge base only in a write worktree.** A hook
  denies one in the main checkout of a knowledge base that has a remote and a
  `.tsh-worktree-only` file; a shell command is not covered. A file git ignores, such as
  a business-analysis session's `specifications/`, may stay in the clone, and a new
  knowledge base's `.gitignore` ignores that folder.
- **A change after a push goes onto a new branch.** `commit` refuses a branch that was
  pushed, unless the person names it, or accepts a register branch the skill proposes,
  and confirms its pull request is still open (`--append`); `push` never brings back a branch deleted from origin.
- **`managing-open-questions` keeps one register of questions** for the client or the
  tech team, `questions/README.md`, or the workshop folder's until the project has a
  knowledge base, which it then moves to with the same IDs. A question lives only there:
  the backlog's open questions go to it at Gate 1, and the backlog keeps only their IDs.
  A backlog question that blocks one story of its epic, or none, is a point on that
  epic's collective card; one that blocks two or more stories, a change request, a
  document or an agenda decision has a card of its own. A question has no ID until the
  register gives it one: no draft numbering such as `N-01`, and no "provisional" `Q-`
  number. While a register branch on this machine is not merged, new questions go onto it,
  so Gate 1's and Gate 1.5's questions share one pull request. Closing a question rewrites every
  document in `docs/` that cites it; a decision record is left as it is.
- **`detecting-scope-changes` checks a refinement for unpriced work** against the scope
  frozen at a git tag, and proposes a row in `docs/baseline/change-requests.md` for each
  difference. No contract rule, such as "XS is never a change request", is on by default.
- **A knowledge base says how a document is retired and how a source is cited**, in
  `conventions/deprecation.md` and `conventions/citations.md`. Without them,
  `writing-project-knowledge` uses the same rules as its default.
- **A binding decision is carried into the documents it changes**, in the same change as
  the record, or into a `todo/` item when a document cannot follow yet.
- **A question that asks someone to decide is a briefing**, in six blocks ending with a
  recommendation: `shared/asking-for-a-decision.md`. Every gate and every skill that
  stops for a decision asks this way. A record that does not bind, such as a `Proposed`
  one, is never shown as already decided. A technical choice about how the session
  runs, such as how many helper agents to start, is not asked: workers run in parallel
  by default when the volume calls for it, and the skill says so in one line.
- **A cleaned transcript is checked against the knowledge base and the local backlog**:
  each decision agrees with a source, conflicts with one, or is new, and each conflict
  goes to its decider.
- **`preparing-refinement-agendas` prepares a meeting as an agenda of decisions**, each
  with a recommendation, in the order of the process. It changes no story or document.
- **`check_backlog.py` checks the backlog before Gate 1 and Gate 2.** Blocking findings,
  such as a story with no criteria or an unknown question ID, stop the gate; a check that
  cannot run is reported as skipped. A backlog or a question ID in a form it does not
  recognise is never passed, and blocked only by what it can still check, such as a
  changed protected task: it says "format not recognised", the gate
  asks the person, and the answer goes into the ledger. `compare_with_jira.py` does the
  same for a `jira-tasks.md` it cannot read.
- **An import from Jira writes a snapshot**, `.jira-snapshot.json`, which the backlog
  check and the comparison with Jira read.
- **A push never overwrites what someone changed in Jira.** `compare_with_jira.py`
  compares the issues with the snapshot before Gate 2, and every Jira change is settled
  before the push.
- **Gate 2 waits for a one-line verdict** from `backlog-quality-reviewer`:
  `READY FOR REFINEMENT`, or `REWORK REQUIRED` naming each story and criterion. Each
  story gets at most two rework rounds; then the user decides.
- **A resumed session checks what landed since** the sources each gate relied on, and
  goes straight on when nothing newer changes the scope.
- **The quality review checks known traps**: a built-in list, plus the project's own in
  `docs/product/known-traps.md`. A finding cites the trap it comes from.
- **Stories follow a few writing rules**: roles, never people; a source is a document and
  its place, never a person; long criteria grouped under headings.
- **Gate 1.5 shows the High suggestions in the chat**, one line each, and the rest as
  one line of counts and ID ranges; the file still holds every suggestion.
- **Pass L, "Criteria Quality", judges how each criterion is written**, and gives the
  rewritten criterion. A value no source gives is never invented: the rewrite holds a
  placeholder and proposes a question.

### Changed

- **A story has a definition**, applied by every extractor, at the merge before Gate 1
  and by the quality review. A story is one thing its actor sets out to do, with an
  outcome the product owner can accept on its own; a second piece is a second story
  only when it is a goal of its own and the product owner would accept the first
  without it. An error path, a validation, a variant, a screen detail or a limit is a
  criterion. The rule replaces "small enough for a single sprint". The review folds
  such a story into its sibling and adds a gap as a new story only when it passes the
  same test. On one three-epic fixture the count went from 14 stories in one context
  and 16 to 18 with a worker per epic to 8 either way, three runs each;
  `evals/README.md` has the runs.
- **A Gate 2 row approves only when its Status cell reads `approved`.** The Jira write
  guard used to take any row numbered 2 with the word anywhere in it, so a pending row
  saying "push once approved" opened Jira writes. A project key inside an issue key,
  such as `ACME` in `ACME-460`, no longer approves that project either.
- **An existing knowledge base gets the new files only when its owner copies them** from
  a freshly scaffolded one: the "How this knowledge base is read" section,
  `.tsh-worktree-only`, `.gitignore`, `scripts/`, `.githooks/`, `bitbucket-pipelines.yml`
  and the two conventions.
- **The `DEPRECATED` banner names why the document is kept**: `Retained because:
  <reason>`.
- **The pipeline of a new knowledge base runs `check_repo.py`**, so the pipeline, the hook
  and a person run the same checks.

## [0.6.1] - 2026-12-09

### Fixed

- **A backlog drafted from processed workshop notes, with no Jira step, now loads
  `extracting-epics-and-stories`.** `orchestrating-business-analysis` claimed any
  workshop-to-backlog work and won that request in 6 of 6 runs. It now claims taking
  the material all the way to Jira or a delivery roadmap, and names the extraction
  skill for a backlog alone. Measured 6 of 6 after the change; a full run through to
  Jira still loads the orchestrator 6 of 6.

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
