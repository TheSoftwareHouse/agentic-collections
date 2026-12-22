---
title: Feature implementation
sidebar_label: Feature implementation
sidebar_position: 2
description: How a feature, ticket or plan goes from request to verified change — a committed plan, implementer subagents working from it, a verification pyramid and a final phase where code review, functional verification and one UI check per design-backed view run in parallel.
sources:
  - plugins/tsh-product-engineering/README.md
  - plugins/tsh-product-engineering/skills/orchestrating-feature-implementation/
  - plugins/tsh-product-engineering/skills/creating-implementation-plans/
  - plugins/tsh-product-engineering/skills/discovering-technical-context/
  - plugins/tsh-product-engineering/skills/reviewing-code/
  - plugins/tsh-product-engineering/agents/software-engineer.md
  - plugins/tsh-product-engineering/agents/ui-engineer.md
  - plugins/tsh-product-engineering/agents/code-reviewer.md
  - plugins/tsh-product-engineering/agents/feature-verifier.md
  - plugins/tsh-product-engineering/agents/ui-view-checker.md
  - plugins/tsh-product-engineering/skills/orchestrating-feature-implementation/references/recheck-and-scope.md
sources_hash: "8b7c0586328b7778069cb9fa72934a03d01369321581dda942cc53cecdfa51ac"
---

# Feature implementation

**Plugin:** [`tsh-product-engineering`](/docs/plugins/tsh-product-engineering/) · **Start with:** `/tsh-product-engineering:orchestrating-feature-implementation`, or describe the work ("add X to Y", "implement this", "do this ticket", "build these screens from the design") and [`orchestrating-feature-implementation`](/docs/plugins/tsh-product-engineering/skills/orchestrating-feature-implementation) loads on its own.

The main conversation is the orchestrator: it owns the plan, the todo list, the delegation and the gates. Implementation runs in subagents, so their file reads, tool output and MCP traffic stay out of the main context. The plan file is the contract — every delegate works from it, because subagents never see the conversation.

Local repository rules outrank the workflow. If the project defines its own delivery workflow (branching, review, CI gates), this one runs inside it.

## At a glance

<!-- PHASE2(visual): the flow is a plain-text block because @docusaurus/theme-mermaid is not installed — the old site drew its workflows as diagrams — decide in Phase 2 whether to add the Mermaid theme or a diagram component -->

```text
request ─▶ plan + verification document        (creating-implementation-plans, main conversation)
        ─▶ user reads the plan → "Execute the plan"
        ─▶ tasks, in plan order; parallel groups in one message
             software-engineer │ ui-engineer          (one subagent per task)
        ─▶ orchestrator gates each report, ticks the plan, runs each phase's Verification line once
        ─▶ final verification phase, in parallel (one message)
             code-reviewer │ feature-verifier │ ui-view-checker, one per design-backed view
                                                (see UI verification)
        ─▶ findings → scoped fixes → scoped re-checks (recheck-views.mjs names the views
           whose own files changed, and shared components to check once per width)
        ─▶ close: final-results/ for the pull request, report to the user,
           with "Decisions taken without you"
```

## Who does what

| Step | Runs in | Component |
| :-- | :-- | :-- |
| Write the plan and the verification document | Main conversation | [`creating-implementation-plans`](/docs/plugins/tsh-product-engineering/skills/creating-implementation-plans), using [`discovering-technical-context`](/docs/plugins/tsh-product-engineering/skills/discovering-technical-context) for the Technical Context |
| Orchestrate: gate reports, tick the plan, run phase checks, route findings | Main conversation | [`orchestrating-feature-implementation`](/docs/plugins/tsh-product-engineering/skills/orchestrating-feature-implementation) |
| Backend, logic, tests, configuration tasks | Subagent (`sonnet`) | [`software-engineer`](/docs/plugins/tsh-product-engineering/agents/software-engineer) |
| UI tasks backed by a design | Subagent (`sonnet`) | [`ui-engineer`](/docs/plugins/tsh-product-engineering/agents/ui-engineer) |
| The design check of one web view, in the final verification phase | Subagent (`sonnet`), one per view | [`ui-view-checker`](/docs/plugins/tsh-product-engineering/agents/ui-view-checker), running capture and both judges through nested agents — see [UI verification](./ui-verification) |
| The design check of a native iOS screen, right after its task | Subagents | [`ui-capture-worker`](/docs/plugins/tsh-product-engineering/agents/ui-capture-worker) and [`ui-reviewer`](/docs/plugins/tsh-product-engineering/agents/ui-reviewer) — see [Native iOS items](./ui-verification#native-ios-items) |
| Code review, in the final verification phase | Subagent (`opus`, read-only) | [`code-reviewer`](/docs/plugins/tsh-product-engineering/agents/code-reviewer), applying [`reviewing-code`](/docs/plugins/tsh-product-engineering/skills/reviewing-code) |
| Functional verification, in the final verification phase | Subagent (`sonnet`, read-only) | [`feature-verifier`](/docs/plugins/tsh-product-engineering/agents/feature-verifier) |
| Trivial single-file change with no design decision and no schema change | Main conversation, inline | — |
| A bug whose cause is not yet known | Main conversation | [`debugging-code`](/docs/plugins/tsh-product-engineering/skills/debugging-code) — see [Debugging](./debugging) |

Authoring E2E suites, infrastructure and CI, and discovery or analysis work are out of scope here: the orchestrator names the gap to the user instead of improvising. The `tsh-product-testing` and `tsh-platform-engineering` plugins may not be installed, and the workflow never blocks on them.

## Step by step

### 1. Plan

A non-trivial change needs a plan file the user has read. With no plan, the orchestrator writes one through [`creating-implementation-plans`](/docs/plugins/tsh-product-engineering/skills/creating-implementation-plans); only a single-file change with no design decision and no schema change may go ahead without one.

The plan is saved at `specifications/<task-id>/<task-name>.plan.md`, where `<task-id>` is the ticket ID or a short kebab-case task name. Its sections are chosen from a set of building blocks to match the task's risk — a config tweak gets a goal and two tasks, a schema migration gets the full treatment. What a plan carries:

- **A Goal**, with a Success Measure and a Do NOT touch / do NOT add list — the one block every plan needs.
- **Technical Context**, whenever any task will be delegated or the plan will outlive the session — which covers every plan whose tasks this workflow delegates. It holds stack and versions, conventions and the verbatim verification commands, found by [`discovering-technical-context`](/docs/plugins/tsh-product-engineering/skills/discovering-technical-context) (plan context, then project instructions, then codebase patterns, then external documentation) and persisted so implementers never rediscover them. When the work changes the database schema, which a feature can need without saying so, the planner loads the database engine's skills that cover it (design for new tables or columns, migration for a change to a table that holds data) and names them in the Technical Context for the tasks that change the schema, if they are installed.
- **Phases and tasks**, always — though a small change may be a single phase, or tasks only. Each task names every file it touches in a `**Files:**` field, labelled `create`, `modify` or `reuse`, and has a Definition of Done with at least one objectively verifiable check, scoped to the task's own files. Tasks and Definition of Done items are `- [ ]` checkboxes.
- **Parallel groups**, when two or more tasks are genuinely independent, marked explicitly — only tasks that do not consume each other's output and whose `**Files:**` lists are disjoint.
- **A Design Reference** for each UI task: its source (Figma, Claude Design or no design), link, version, screen table and the answered design gaps. The plan reads the design and answers each gap in order: the project's UI decision register (`.claude/rules/ui-behaviour.md`, details in `docs/ui-decisions/`), then how the application already does it, and only a critical gap (business rule, data, money, permissions, legal copy, irreversible action, a contradiction of the ticket) goes to the user. A UI task with no design link asks once: Figma, Claude Design, or no design, which the regular implementer builds.
- **A final verification phase** for every non-trivial plan: a code-review task and a functional-verification task, plus a UI-check task (one `ui-view-checker` per view of the plan's `ui-views.json`) when any task has a design, run in parallel.

No implementation code goes into the plan — type definitions, signatures and API shapes may pin a contract. There are no approval tables or status fields: the user approves by reading the plan and saying so.

At planning time the skill also drafts the **verification document**, `specifications/<task-id>/<task-name>.verification.md`, and asks the user which functional checks it should include — browser walkthrough, API calls, database state, log checks, data seeding; for a native iOS app, UI test runs and Simulator screens. On a native iOS app every scenario that taps, types or scrolls becomes an `[XCUITEST]` scenario, and the plan gets a task before the final phase that writes those UI tests; a state reached without interaction is a `[SIMULATOR]` scenario. A project with a committed E2E suite lists running it as scenario zero. The main-path browser scenario is tagged `[VIDEO]`, so the verifier records it as the demo video, and a scenario that changes data a designed view shows is tagged `[MUTATES: <view-id>, …]`. For a design-backed task the plan also writes the comparison pairs of each view, the combinations of width, theme, locale and state the design draws, to `ui-views.json` next to it.

### 2. Get the go-ahead

For a plan created or changed in this session, the orchestrator asks the user to read it, through the AskUserQuestion tool ("Execute the plan" / "Wait — I want changes"), never as a prose question at the end of a turn. The user's word is the gate.

The orchestrator then creates one todo per plan task, final verification tasks included. If any task is UI work, or the verification document names a browser, API or Simulator scenario, it collects the **pinned inputs** up front: the exact full dev server URL (for a native iOS app, the project, scheme, UI test target and Simulator device), confirmed by the user — never inferred from config, processes or port scans — and each task's design source: a Figma URL, or the Claude Design export path, version and screen table. A clone without the Claude Design copy downloads it; a version other than the plan's is told to the user, recorded in the plan and forwarded. A design-backed UI task without one gets it from the user, recorded in the plan, before the first delegation. "No design" never waits. Browser work also pins the secrets file path (or "none") and the result of one `preflight-browser.mjs` run, which checks the Playwright CLI; a `FAIL` line reaches the user before any agent starts.

### 3. Delegate the tasks

The orchestrator walks the plan in order. A parallel group's subagents are launched in a single message; everything else runs one task at a time. The plan is always at `specifications/<task-id>/<task-name>.plan.md` at the repository root, where the session runs. Each delegation is self-contained: the plan path, the task IDs, the instruction to read the plan's Technical Context first, the skills the Technical Context names for that task (the database engine's skills for a schema change, for example), the expected report shape, and the pinned inputs.

- [`software-engineer`](/docs/plugins/tsh-product-engineering/agents/software-engineer) loads the skills the Technical Context or its delegation names for its tasks — and, for a schema change neither names skills for, the database engine's skills that are installed — implements the task as written, runs its Definition of Done commands verbatim — never widened to directory- or project-wide suites — and ticks the plan's checkboxes for its own scope only. A fix for a reported failure follows [`debugging-code`](/docs/plugins/tsh-product-engineering/skills/debugging-code). It never discards pre-existing uncommitted changes and never runs `git bisect`; it reports the last good and first bad commit for the main conversation instead.
- [`ui-engineer`](/docs/plugins/tsh-product-engineering/agents/ui-engineer) fetches the design through the Figma MCP, or reads the Claude Design export, before writing markup, implements it, reports its "Decisions taken", and runs the Definition of Done commands. When the delegation says the orchestrator checks each view in the final verification phase, it runs only a light self-check (one screenshot per drawn width, saved inside the plan's folder under `self-check/` and removed when the task closes, examined against the design, at most one fix round) and leaves design fidelity to that phase. On a native iOS screen it instead writes the capture test the iOS gate runs, in the project's UI test target.

Both stop and report a missing input instead of guessing it. `software-engineer` also stops and reports, instead of improvising, when a task's Stop Rule fires or an expected seam is not there.

### 4. Gate every report

After each task the orchestrator reads the report, confirms that each Definition of Done command ran and passed, reads the files-changed and deviations sections critically, ticks the task's boxes in the plan and updates the todo. It re-runs nothing at this tier. A failed, blocked or command-less report stops the line until it is resolved, with the user if needed.

When a phase's last task completes, the orchestrator runs that phase's `Verification:` line exactly once: an integration-scoped check of what the phase created, plus one typecheck or build.

A material deviation from the plan stops the flow: the orchestrator updates the plan file, tells the user what changed and why, and lets them re-read it before continuing.

### 5. Run the final verification phase

Design fidelity of a web app is not checked after each UI task; a native iOS screen is, through [its own gate](./ui-verification#native-ios-items), and the final phase starts once every such screen is closed. The orchestrator takes a snapshot with `guard-readonly.mjs`, then delegates the final phase's tasks at once, in a single message, at most four delegations at a time:

- [`code-reviewer`](/docs/plugins/tsh-product-engineering/agents/code-reviewer) gets the plan path, the full list of changed files and the sentence assigning functional and E2E verification to the parallel verifier. It runs static checks, unit and integration suites and the build itself — an implementation report is a claim, not evidence — and applies [`reviewing-code`](/docs/plugins/tsh-product-engineering/skills/reviewing-code): plan comparison, coverage per test layer, high-risk anti-patterns, the security baseline, scalability, and any stack skill installed in the session. It writes its full report to `specifications/<task-id>/reports/` and returns a verdict, findings ordered blocker / major / minor and the report's path.
- [`feature-verifier`](/docs/plugins/tsh-product-engineering/agents/feature-verifier) gets the verification document, the pinned inputs, the secrets file path and its report and video paths, and executes the scenarios against the running application in order: E2E suite runs, browser walkthroughs driven with the Playwright CLI and screenshots it examines, real API calls, database and log checks. It records the `[VIDEO]` scenarios as the demo video, `final-results/demo.mp4`, and returns pass or fail per scenario with evidence.
- One [`ui-view-checker`](/docs/plugins/tsh-product-engineering/agents/ui-view-checker) per design-backed view runs that view's whole design check: capture of every pair, two judges, fixes by `ui-engineer`, again, up to five iterations (eight per view in the whole task) and stopping early when an iteration makes no progress, and returns one short result. The step-by-step flow is on the [UI verification](./ui-verification) page.

The verifier and the view checkers share the app's data. When a verification scenario is tagged `[MUTATES]` for a view, the verifier starts once that view's checker has returned (it is otherwise never held back for the view checks), unless the plan recorded a second test account for the verifier.

A legacy plan without a final verification phase gets a single full-scope `code-reviewer` delegation instead. When every delegate has returned, `guard-readonly.mjs check` lists any file a read-only delegate changed, and the orchestrator names it to the user rather than reverting it.

### 6. Route the findings, then close

Findings are fixed in rounds, at most two, never one by one. Once the full pass has returned, every actionable finding, failed scenario, in-scope Minor design difference and shared-file fix the view checkers ask for (`SHARED FIX NEEDED`) goes to the implementer that owns it — `ui-engineer` for UI, `software-engineer` otherwise — in one follow-up each; a file the task did not change is reported, never fixed. Round 2 fixes only the blockers, majors and failed scenarios that round 1's re-checks raise; after it everything open goes to the close report. After each round, `recheck-views.mjs diff` names the views whose own files changed and the shared components to check once per width, and in one message those are re-checked while a scoped `code-reviewer` reviews the fix's files and a scoped `feature-verifier` re-runs only the scenarios that exercise them. A re-check gets at most three of the view's remaining iterations. A passed view is not re-checked because a shared file changed. There is never a second full review or verification pass, and a finding that invalidates part of the plan is a material deviation.

The orchestrator closes by building `final-results/` for the pull request (each ESCALATED view and each screen no check can capture is named in `--include-unresolved <view-id>[,<view-id>…]`), runs `cleanup-task.mjs` to remove the saved sign-ins and any leftover self-check screenshots, then reports to the user: what shipped, each view's or iOS screen's verdict and report, the report paths, anything recorded in the plan as a deviation or follow-up, the shared components the task changed with every view each appears in, and **Decisions taken without you**: each non-critical design gap an implementer settled on a platform-convention recommendation. The user keeps or changes each one, and a decision that holds beyond one module can enter the UI decision register. The user also picks which out-of-scope differences and unfixed shared items go into the design-discrepancy register, `specifications/design-discrepancies.md`.

## The verification pyramid

| Tier | What runs | When |
| :-- | :-- | :-- |
| Task | The task's own Definition of Done commands, scoped to its files | By the implementer, once; trusted from its report |
| Phase | The phase's `Verification:` line — one integration check plus one typecheck or build | By the orchestrator, once, when the phase's last task completes |
| Final | Full code review with tests, linters and build, the verification document against the running app, and one design check per UI view | Once, by `code-reviewer`, `feature-verifier` and the `ui-view-checker` agents in parallel |

No check runs twice, and nothing re-reviews or re-verifies after the final phase has passed. A clean build is never a substitute for the UI check against the design.

## Where people decide

| Point | What the user decides |
| :-- | :-- |
| Planning | Answers ambiguous requirements before drafting; chooses which functional checks go into the verification document |
| Go-ahead | Reads the plan and chooses "Execute the plan" or "Wait — I want changes" |
| Pinned inputs | Confirms the exact dev server URL; supplies missing design URLs and the secrets file path |
| Material deviation | Re-reads the updated plan before the flow continues |
| Blocked task or phase check | Helps resolve it, when the orchestrator cannot alone |
| UI escalation | After five FAIL iterations of one view: continue with a chosen number of iterations, accept as ESCALATED, or give a custom instruction |

## What it leaves behind

| Artifact | Path |
| :-- | :-- |
| Plan, with ticked checkboxes | `specifications/<task-id>/<task-name>.plan.md` |
| Verification document | `specifications/<task-id>/<task-name>.verification.md` |
| Reviewer and verifier reports | `specifications/<task-id>/reports/` |
| UI verification evidence, reports and per-view summaries | `specifications/<task-id>/ui-verification/` |
| Pull request material: side-by-side images, demo video and `summary.md` (kept out of git) | `specifications/<task-id>/final-results/` |
| Screenshots from browser, UI test and Simulator scenarios | `specifications/<task-id>/verification-evidence/` |

The plan is meant to be committed: a plan kept outside the repository cannot be reviewed in a pull request or read by an implementer subagent.
