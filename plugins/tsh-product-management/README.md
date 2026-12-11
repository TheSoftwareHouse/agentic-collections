# TSH Product Management

Workshop-to-backlog business analysis: Jira-ready epics and user stories, systematic quality review, and an outcome-based delivery roadmap, behind five human review gates.

Install at **user scope** — this plugin travels with you, not with a repository. It
carries TSH's business-analysis workflow: discovery material in, a reviewed backlog
and a client-facing roadmap out, with every irreversible step behind an approval the
workflow records in a file.

## Install

```shell
/plugin marketplace add TheSoftwareHouse/agentic-collections
/plugin install tsh-product-management@tsh-agentic-collections
```

## Start here

```shell
/tsh-product-management:analyze-materials specifications/inputs/billing-workshop.md
```

```shell
/tsh-product-management:explore-materials specifications/inputs/rfp-bundle/
```

Both take a transcript path, a Figma or FigJam link, a PDF, a folder of documents —
or, for `analyze-materials`, Jira issue keys or a project key to import an existing
backlog instead.

## What's in it

| Component | Invoke | Covers |
| :-- | :-- | :-- |
| `analyze-materials` | `/tsh-product-management:analyze-materials` | Entry point for the full workflow: materials or an existing Jira backlog in, reviewed epics and stories out |
| `explore-materials` | `/tsh-product-management:explore-materials` | Entry point for Explore Mode: a business-context summary, deliberately stopping short of any backlog item |
| `domain-dictionary` | `/tsh-product-management:domain-dictionary` | Entry point for the per-product domain dictionary: canonical business terms, not domain-driven design |
| `initializing-project-context` | `/tsh-product-management:initializing-project-context` | Entry point with three modes. *New project*: scaffolds the context repository and publishes it after asking. *Attach repository*: connects a code repository — committed for the team's own, local-only for a client's. *Add URL*: publishes a knowledge base started alone |
| `navigating-project-context` | `/tsh-product-management:navigating-project-context` | Reads a project's `<project>-context` knowledge base, wherever the clone sits, before work that depends on it — decisions, vocabulary, owners — keeping the clone current without touching work in progress, and cites file, last change and owner; sends a wide lookup to `project-context-librarian`, and drafts a `todo/` item for each contradiction it finds |
| `writing-project-knowledge` | `/tsh-product-management:writing-project-knowledge` | Adds or updates a document in the owning workspace, with its index entry, or a finding in `todo/`; records a decision together with every document it changes, on its own branch — created, committed and pushed only after asking — for the owner to review |
| `managing-open-questions` | `/tsh-product-management:managing-open-questions` | The project's one register of questions for the client or the tech team — in the knowledge base's `questions/`, or the workshop folder until there is one: adds a card only after the sources fail to answer it, records the answer, closes the card into a *Closed* row once the work carries it, lists what is open |
| `repairing-project-context-links` | `/tsh-product-management:repairing-project-context-links` | Repairs what the context repository's checker scripts report: broken links, non-kebab filenames, misrendering tables |
| `adding-project-context-workspace` | `/tsh-product-management:adding-project-context-workspace` | Creates a knowledge-base workspace with exactly one owner and its area-map row |
| `orchestrating-business-analysis` | `/tsh-product-management:orchestrating-business-analysis` | Runs the workflow: the five gates, the delegation, the persistent writes, the Jira push |
| `managing-domain-dictionaries` | `/tsh-product-management:managing-domain-dictionaries` | Harvest, Reconcile and Interview modes for the dictionary, checked by eleven review passes and reconciled against a live codebase without editing it |
| `processing-workshop-transcripts` | `/tsh-product-management:processing-workshop-transcripts` | Raw transcript to a structured document — topics, decisions, action items, preserved quotes — checked against the knowledge base when the project has one |
| `preparing-refinement-agendas` | `/tsh-product-management:preparing-refinement-agendas` | A refinement or client meeting prepared as an agenda of decisions: what is settled, what the team settles first, and each decision the meeting must make, with a recommendation, in the order of the process |
| `analyzing-discovery-context` | `/tsh-product-management:analyzing-discovery-context` | What is known, where it came from, and what is still missing — before committing to scope |
| `extracting-epics-and-stories` | `/tsh-product-management:extracting-epics-and-stories` | Intent brief, epics as demonstrable vertical slices with a delivery contract, stories with source traceability |
| `reviewing-backlog-quality` | `/tsh-product-management:reviewing-backlog-quality` | Thirteen analysis passes over a domain model built from the tasks, one of them judging how each acceptance criterion is written, as individually accept-or-reject suggestions |
| `detecting-scope-changes` | `/tsh-product-management:detecting-scope-changes` | On a fixed-scope project, compares a refinement with the agreed scope frozen at a tag of the knowledge base and appends every difference to `docs/baseline/change-requests.md` as a proposed row — category, proposed verdict, proposed size, source trail — for people to decide |
| `planning-delivery-roadmaps` | `/tsh-product-management:planning-delivery-roadmaps` | Markdown-only roadmap: client-facing outcome waves and internal coordination, linked by stable epic IDs |
| `formatting-jira-issues` | `/tsh-product-management:formatting-jira-issues` | The benchmark template, the Gate 2 push, post-push verification, and Jira-to-local import |
| `transcript-cleaner` (agent) | `@tsh-product-management:transcript-cleaner` | Cleans a transcript and returns it — haiku |
| `discovery-analyst` (agent) | `@tsh-product-management:discovery-analyst` | Synthesizes materials and designs into a business summary — sonnet |
| `backlog-extractor` (agent) | `@tsh-product-management:backlog-extractor` | Extracts one epic's stories, so a large backlog fans out — sonnet |
| `backlog-quality-reviewer` (agent) | `@tsh-product-management:backlog-quality-reviewer` | Runs assigned review passes and returns structured findings — opus |
| `roadmap-planner` (agent) | `@tsh-product-management:roadmap-planner` | Reconciles stable epic identity and proposes the waves — opus, never fanned out |
| `jira-formatter` (agent) | `@tsh-product-management:jira-formatter` | Applies the benchmark template and prepares verification diffs — haiku |
| `terminology-extractor` (agent) | `@tsh-product-management:terminology-extractor` | Extracts term candidates from material and sweeps codebase identifiers for Reconcile mode — sonnet |
| `project-context-librarian` (agent) | `@tsh-product-management:project-context-librarian` | Finds what a knowledge base says on a topic — what binds, what is open, what contradicts, what is missing — for `navigating-project-context` — sonnet |
| `scope-change-detector` (agent) | `@tsh-product-management:scope-change-detector` | Compares one refinement with the frozen agreed scope and returns proposed change-request rows, writing nothing — for `detecting-scope-changes` — opus |

The four entry points — `analyze-materials`, `explore-materials`,
`domain-dictionary` and `initializing-project-context` — are `disable-model-invocation: true` — commands, not routing
surfaces, so they cost nothing until you type them. Everything else is
model-invocable and routes on how people describe the work.

The four project-context skills are the one part of this plugin that people outside
product management use. `initializing-project-context` therefore enables the plugin in
every repository it connects, so an engineer or tester gets them without installing
anything — together with the rest of this plugin. A second hook protects what it writes
there: an edit that would remove or change the `tsh:project-context` block in
`CLAUDE.md` or `CLAUDE.local.md` is denied. It runs only for edits of those two files.
A third hook keeps an agent's edits of a knowledge base in a write worktree: an Edit or
Write in a person's clone of one is denied once the clone has a remote, and the denial
names `writing-project-knowledge`. It acts only in a repository with a
`.tsh-worktree-only` file at its root, which every knowledge base created by
`initializing-project-context` has; any other repository is left alone, and a team that
works on branches in its clone deletes the file. A file git ignores in the clone —
its `.gitignore` or the person's own excludes — such as a business-analysis session's `specifications/`, goes through, and a
new knowledge base's `.gitignore` lists that folder. A shell command that writes the file,
such as `sed -i`, a redirect or `cp`, is not covered. The skills never write that way. A
shell write that changes a committed file leaves the clone with uncommitted changes,
which the sync reports on every read, and it stops updating the clone until they are
gone; a new file written that way is not reported, and is read like any other, until the
server adds a file at the same path.

Release notes live in [`CHANGELOG.md`](CHANGELOG.md).

## The five gates, and the hook behind the last one

| Gate | After | You decide |
| :-- | :-- | :-- |
| 0 | The intent brief | Is this the right scope? |
| 1 | Extraction | Is this the right breakdown? |
| 1.5 | Quality review | Which suggestions land? |
| 1.75 | The roadmap proposal | Are these the right waves? |
| 2 | Jira formatting | Push, to this project, now? |

Approvals are written to `specifications/<workshop-name>/.gates.md` **before** the
action they unlock, because a long session gets summarized and a remembered
approval does not survive that.

**Gate 2 is enforced, not merely stated.** The plugin ships a `PreToolUse` hook
(`hooks/hooks.json`) that denies Atlassian write calls while the Gate 2 row is
unapproved, and refuses to update an issue whose status is Done, Cancelled or PO
APPROVE. The one exception is a Done or PO APPROVE issue whose block carries an
`h2. Changelog` section and that the approved Gate 2 row lists as an item of its own,
`reopen <KEY>`, at its end, and then only for an edit, a transition or a new comment; a
Cancelled issue is never written. It is active for anyone who installs the plugin, whichever way the
workflow is entered — including a direct
`/tsh-product-management:formatting-jira-issues` that never touches the
orchestrator. An approval is scoped: the Gate 2 row names its target project key
and unlocks that project only, and archived sessions are invisible to the guard,
so one workshop's approval never carries into the next.

What keeps it out of everyone else's way is the script, not the registration: it
stands down entirely in a repository with no BA artifacts on disk, so ordinary
Jira work elsewhere is unaffected. Confluence tools are never gated — both policies
are about Jira issues — so publishing a domain dictionary or a page goes through the
normal permission prompt. Confirm the hook is live with `/hooks`.

## Prerequisites

**Jira needs the Atlassian MCP server, and `tsh-core` bundles it.** Install
`tsh-core` alongside this plugin and run `/mcp` once to authenticate; every call
then runs under your own Atlassian account. This plugin deliberately does not ship
a second copy — plugin MCP servers deduplicate by endpoint, and one home per server
is what keeps its tool names predictable.

Tool names still vary by Atlassian server version, so the workflow discovers what
is available before the first push rather than assuming. For the same reason
nothing here pins an `mcp__atlassian__*` name in a tool allowlist: Jira writes go
through the normal permission prompt, with the hook behind it.

**Figma needs the Figma MCP server, and `tsh-core` bundles it too.** Same deal as
Jira: install `tsh-core`, run `/mcp` once, pick `figma`. Until that sign-in happens,
design analysis is reported as blocked rather than silently skipped. As with
Atlassian, nothing here pins a Figma tool name — the workflow uses whatever the
session exposes.

**PDFs need nothing.** They are read with the standard `Read` tool.

## Where the output goes

Session artifacts live in `specifications/<workshop-name>/` — the gate ledger, the
cleaned transcript, the intent brief, the extracted tasks, the quality review, the
roadmap draft and the Jira-ready tasks. Four artifacts outlive the session in
`specifications/projects/<project-name>/`: the approved `roadmap.md`, the
`task-baseline.md` that gives the next workshop its continuity context, and
`domain-dictionary.md`, which keeps its own gate ledger, `.dictionary-gates.md`, at
that same project scope.

## Not covered here

Implementation and code review are `tsh-product-engineering`; E2E and manual QA are
`tsh-product-testing`; design work is `tsh-product-design`. Those plugins may not be
installed, so this one names the gap rather than linking into them.

## Contributing

Add an agent as `agents/<agent-name>.md`, a skill as `skills/<skill-name>/SKILL.md`.
Start from [`templates/agent.md`](../../templates/agent.md) or
[`templates/SKILL.md`](../../templates/SKILL.md), and read
[`CLAUDE.md`](../../CLAUDE.md) for the conventions and the local test loop.

Once installed, components from this plugin are invoked as
`@tsh-product-management:<agent>` and `/tsh-product-management:<skill>`.
