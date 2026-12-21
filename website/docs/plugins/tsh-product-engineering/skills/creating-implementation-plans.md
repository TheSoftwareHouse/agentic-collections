---
title: Creating Implementation Plans
sidebar_label: creating-implementation-plans
sidebar_position: 2
description: Writes TSH's implementation plan as a committed file with phased tasks that each name their files and a verifiable Definition of Done, plus a verification document for the final phase.
sources:
  - plugins/tsh-product-engineering/skills/creating-implementation-plans/
sources_hash: "83b89e9b16e79607076e913bc1cf1be5f23bb36523cbcdb6af9ea42caec119ff"
---

# Creating Implementation Plans

**Plugin:** [`tsh-product-engineering`](/docs/plugins/tsh-product-engineering/)  
**Invoke:** `/tsh-product-engineering:creating-implementation-plans`  
**Used by:** [`orchestrating-feature-implementation`](/docs/plugins/tsh-product-engineering/skills/orchestrating-feature-implementation) requires it when a task has no plan file, and [`debugging-code`](/docs/plugins/tsh-product-engineering/skills/debugging-code) hands an established root cause to it when a fix outgrows a minimal change. [`discovering-technical-context`](/docs/plugins/tsh-product-engineering/skills/discovering-technical-context) names it as the consumer of the context it discovers. No agent preloads it.

Turns a designed solution into a plan document that a human can review in minutes and an implementer subagent can execute without seeing the conversation. The plan is a file, not a chat message: it survives the session, travels in a commit, and is the single handoff artifact for delegated implementation. The default location is `specifications/<task-id>/<task-name>.plan.md`.

Use it when a plan, spec or task breakdown is asked for, when an existing `*.plan.md` needs revision, or when work will be delegated to implementer subagents, possibly several in parallel. It writes the plan only; executing it is `orchestrating-feature-implementation`. If the project has its own planning convention, that convention outranks this skill.

## Key Areas

| Area | Coverage |
| :-- | :-- |
| **Plan as a file** | Saved at `specifications/<task-id>/<task-name>.plan.md`, where the task ID is the ticket ID or a short kebab-case name |
| **Deliberate sections** | Sections are chosen from a menu of building blocks, so depth matches task risk: a config tweak gets a goal and two tasks, a schema migration gets the full treatment |
| **No implementation code** | Type definitions, function signatures, DTOs and API shapes may pin a contract. Pseudo-code is allowed only for genuinely complicated algorithms |
| **Files per task** | Every task names each file it touches in a `**Files:**` field, labeled `create`, `modify` or `reuse` |
| **Checkboxes** | Every task and every Definition of Done item is a `- [ ]` checkbox, because implementer agents tick their own scope and a plan without checkboxes silently loses progress tracking |
| **Definition of Done** | At least one objectively verifiable check per task, with commands taken verbatim from the plan's Technical Context and scoped to the task's own files. Never directory- or project-wide suites |
| **Parallel groups** | Tasks qualify for a group only when neither depends on the other's output and their `**Files:**` lists are disjoint. When unsure, they are not independent |
| **Final verification phase** | Every non-trivial plan ends with a code-review task and a functional-verification task that can run in parallel |
| **Scope** | Only the current task is planned. Prerequisites and follow-ups go under Improvements (Out of Scope), not into extra phases |
| **No bookkeeping** | No approval tables, revision predicates or status bookkeeping. The user approves by reading the plan and saying so |

## Building blocks

The reference `plan-building-blocks.md` explains when each section earns its place: Task Details, Goal (always included, with a Success Measure and a Do NOT touch list), Proposed Solution, Current Implementation Analysis, Open Questions, Technical Context, Design Reference, Phases and Tasks, Parallel groups, Final Verification Phase, Security Considerations, Acceptance Criteria, Improvements (Out of Scope) and Changelog.

Technical Context is persisted so implementer subagents, which start with no conversation history, never rediscover the stack, conventions, test patterns and verification commands. When the plan takes over a bug from `debugging-code`, it also holds the established root cause: the causal chain with its evidence, and the measured reach of the fix.

Each phase carries a `**Verification:**` line: one integration-level check of what the phase's tasks created plus one typecheck or build, never a repeat of the task Definitions of Done and never a full suite.

## The final verification phase

The last phase of every non-trivial plan holds exactly two tasks that run in parallel:

- **Code review**, delegated to `code-reviewer` with the plan path and the changed-file list. It runs static checks, unit and integration suites and the build itself, and the delegation states that functional and E2E verification runs in the parallel verifier.
- **Functional verification**, delegated to `feature-verifier` with the path to the verification document. It executes the document's scenarios against the running app.

The verification document lives at `specifications/<task-id>/<task-name>.verification.md`. It is drafted at planning time, with the user, who decides which functional checks it includes before implementation starts. Its building blocks are a header, an Environment section, optional Seeding, numbered Scenarios, pass criteria with the report shape, and Boundaries. Scenarios carry one of seven tags:

| Tag | Evidence required |
| :-- | :-- |
| `[E2E]` | The suite command's pass or fail output. A committed E2E suite is scenario zero |
| `[BROWSER]` | A screenshot per step that is examined. Accessibility snapshots and click-throughs are navigation, not verification |
| `[API]` | A real request's recorded status and the response fields that prove the behavior |
| `[DB]` | The rows returned by the stated query, compared to the expected state |
| `[LOGS]` | The matching log lines |
| `[XCUITEST]` | For a native iOS app, the result of the named UI test, `<target>/<class>/<method>`, plus every screenshot it attached, examined |
| `[SIMULATOR]` | For a native iOS app, a `simctl` screenshot of the state reached through launch arguments or a deep link, examined |

On a native iOS app, `xcrun simctl` can launch the app into a state and screenshot it but cannot tap, type or scroll. Every scenario that needs interaction becomes an `[XCUITEST]` scenario, and the plan gets a task, before the final phase, that writes those tests in the project's UI test target: one test per scenario, attaching a screenshot at every step the scenario checks, with deterministic data reached through launch arguments, and a Definition of Done that runs them. A scenario with no interaction stays `[SIMULATOR]`. The Environment then names the project or workspace, the scheme, the UI test target, the Simulator device by name, runtime and UDID, the command that starts it (`xcrun simctl bootstatus <udid> -b`), the build-and-install commands with the app path resolved, and the bundle id, with the device and scheme pinned like a URL. Separately, the task for a Figma-backed screen of a native iOS app lists its capture test in the UI test target, naming its class and the design's states, because the UI verification gate runs it.

Credential values never appear in the document, the plan or a report.

## Design gaps

When a task has a design, Figma or a Claude Design board, the plan reads it and lists what it leaves open: states it does not draw, behaviour between drawn widths, data edge cases, interaction after a click, conflicts with the ticket. Each gap is answered from the first source that settles it, and the answer is recorded with its source:

1. The project's UI decision register, read by path: the index `.claude/rules/ui-behaviour.md`, with details in `docs/ui-decisions/` when one line is not enough.
2. How the application already does it, naming the file.
3. Otherwise a critical gap (business rule, data, money, permissions, legal copy, irreversible action, a contradiction of the ticket) goes to the question round. Every other gap gets a platform-convention recommendation that is recorded and later reported under "Decisions taken without you". Only the critical part is asked: when a business rule comes with a look, such as a limit and how the blocked control appears, the look is a gap of its own, settled in this same order and stated with its source, never offered as a choice inside the question.

The skill never invents data, limits or copy. For a Claude Design board it downloads the export once, at the start of the task, from the artifact link the user gave into `.claude-design/<slug>@<version>/` through the Claude Design (artifacts) connector: only the artifact's own `project/` files and the `artifact-type/dc-runtime.js` runtime the boards load, named with the version the connector reports. When that runtime is not listed or its read is refused, it reports a blocker and asks for the local export folder. The file list comes from the connector's listing with each file's size and sha256; one `design-copy.mjs verify --from` call copies exactly the listed files from the folder where the connector saved them, refusing a path that leaves that folder or is a symlink, and fails when a file differs from the list. When the saved files are not where the listing puts them, each is copied into the copy folder and `verify` runs without `--from`. Planning only downloads the copy and reads the boards' files; serving and rendering them belong to verification. That copy is the design for the whole task: nothing checks the live version later, and it is refreshed only when the user asks: the same version reported means nothing changed and the copy stays; otherwise into a new copy whose version the plan then records, the old copy removed with `design-copy.mjs remove`, which also deletes `.claude-design/` once no other copy is left. When implementation starts in a clone without the copy, it is downloaded then; a version other than the plan's is told to the user, recorded in the plan and forwarded, so the `expected/` references re-render. The connector cannot serve an older version, so the copy stays local until the task closes: never committed, removed then. When the connector is unavailable it asks for a local folder of the export and imports it with `design-copy.mjs import`, which copies it into `.claude-design/` so the original is never changed or deleted. A UI task with no design link gets one question in the question round: a Figma link, a Claude Design link, or no design, which the regular implementer builds. A screen of a native iOS app takes Figma only: a Claude Design board is measured against the app's DOM, so it cannot verify a native screen. Each UI task's source, link, version, screen table and gaps are recorded in the plan's Design Reference block.

## How it works

1. **Confirm the inputs:** goal, constraints and acceptance expectations. Ambiguity is resolved with the user before drafting.
2. **Establish technical context** by following `discovering-technical-context`.
3. **Pick the building blocks** from the reference, and tell the user in one line which were dropped and why.
4. **Analyze the current implementation:** what exists to reuse, what must change and what is new, with file paths.
5. **Read the design,** when the task has one: build the screen table and answer its gaps: the critical ones are asked in one question round together with whatever else the plan leaves open, and every other gap gets a recorded recommendation instead of a question.
6. **Break the work into phases and tasks** with files, a scoped Definition of Done and optionally a Stop Rule and Clues.
7. **Mark parallel groups** explicitly, for example `Parallel group A: Tasks 2.1–2.3`.
8. **Persist the Technical Context** into the plan.
9. **Draft the verification document**, proposing candidate checks and asking which to include.
10. **Hand both to the user** to read and iterate until they are satisfied. The plan file is the agreement; there is nothing to sign.

One rule sits outside these steps: before writing tasks, the skill decides whether the work changes the database schema, which a feature can need without saying so. When it does and skills for the project's database engine are installed (for example from [`tsh-stack-postgresql`](/docs/plugins/tsh-stack-postgresql/)), it loads the ones that cover the change, design for new tables or columns and migration for a table that holds data, and names them in the Technical Context for the tasks that change the schema.

## Reference Loading

| Reference | Load when |
| :-- | :-- |
| `plan-building-blocks.md` | Assembling or revising a plan's structure, every time before drafting |
| `plan-example.md` | Unsure how a finished plan reads, or calibrating depth for a mid-size task |
| `design-gaps.md` | A task has a design, or a UI task has no design link yet |
| `verification-doc.md` | Drafting the final verification phase's document, for every non-trivial plan |

## Related skills

- [`discovering-technical-context`](/docs/plugins/tsh-product-engineering/skills/discovering-technical-context): populates the plan's Technical Context section. Required by step 2.
- [`orchestrating-feature-implementation`](/docs/plugins/tsh-product-engineering/skills/orchestrating-feature-implementation): executes the finished plan.

## Source

[`plugins/tsh-product-engineering/skills/creating-implementation-plans/SKILL.md`](https://github.com/TheSoftwareHouse/agentic-collections/blob/main/plugins/tsh-product-engineering/skills/creating-implementation-plans/SKILL.md)
