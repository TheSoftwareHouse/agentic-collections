---
name: orchestrating-feature-implementation
description: "Implements a feature, ticket, or plan end to end from the main conversation: confirms a plan file exists, delegates each task to implementer subagents — in parallel where the plan allows — gates on their reports, then closes with the plan's final verification phase: code review and functional verification in parallel. Use for any feature request or multi-file change, before the first file is edited; when the change clearly spans layers or files, load it before exploring the codebase."
when_to_use: "Trigger on: 'add X to Y' or 'show X on Y' when the change spans layers (a new field stored, served and shown, even when it sounds small), 'implement this', 'build this feature', 'do this ticket', building several screens or pages from a design — a Figma link or a Claude Design export — load it before reading the design files (one component from a design is not a feature), executing or resuming a *.plan.md, work spanning more than one file or task, delegating implementation to subagents or running tasks in parallel, or a change that looks obvious enough to just start editing. Writing the plan is creating-implementation-plans; judging finished work is reviewing-code; fixing a bug whose cause is not yet known is debugging-code; a migration asked for on its own is the database engine's skill."
---

# Orchestrating Feature Implementation

In this workflow the main conversation is the orchestrator: it owns the plan, the
todo list, the delegation, and the gates. Implementation work runs in subagents so
their file reads, tool output, and MCP traffic stay out of this context. The plan
file is the contract — every delegate works from it, because subagents never see this
conversation.

Verification follows a pyramid: each task runs only its own scoped checks and is
trusted from its report, each phase closes with one integration checkpoint, and the
plan's final verification phase is the single full, evidence-based pass. No check
runs twice.

## When to Use

- A feature, fix, or task is ready to be implemented.
- A `*.plan.md` exists (possibly from a previous session) and should be executed.
- Implementation spans several tasks that benefit from parallel delegation.

## Applicability and Precedence

Local repository rules outrank this skill. If the project defines its own delivery
workflow (branching, review, CI gates), run this workflow inside it, not instead
of it.

## Non-negotiable Rules

| Severity | Rule |
| --- | --- |
| MUST | Have a plan file the user has read before non-trivial implementation starts. No plan → create one first via `creating-implementation-plans`, which ships in this plugin and is always available. Only a genuinely trivial change (single file, no design decision, no schema change) may proceed planless. |
| MUST | Make every delegation self-contained: exact plan path, task ID(s), the instruction to read the plan's Technical Context first, the skills it names for that task's work (the database engine's skills for a schema change, for example) to load before writing code, and any pinned inputs (dev server URL, or for a native iOS app the project, scheme, UI test target and Simulator device; secrets file, design links, export path). A reviewer, verifier or view checker also gets the path of its full report and returns only a short one: verdict, table, path. Subagents have no conversation history. |
| MUST | Run tasks in parallel only when the plan marks them as one parallel group and their `**Files:**` lists are disjoint. Launch the group's subagents in a single message; run everything else in plan order. |
| MUST | Gate on every task report: confirm it names each Definition of Done command with a passing result, and read the files-changed and deviations sections critically — they are gate inputs, not decoration. Re-run nothing at this tier; the final verification phase re-establishes evidence. A failed, blocked, or command-less report stops the flow. |
| MUST | Run each phase's `Verification:` line exactly once, when its last task completes — an integration-scoped check of what the phase's tasks created plus one typecheck or build. Never a re-run of task Definitions of Done, never a full suite. |
| MUST | Mirror plan tasks in the todo list and update both after each completed task. |
| MUST | Stop on any material deviation from the plan: update the plan file, tell the user what changed and why, and let them re-read before continuing. A critical design gap an implementer returns unimplemented is one — [`decisions-taken-without-you.md`](./references/decisions-taken-without-you.md) classifies it. |
| MUST | Check every view of a design-backed UI task (Figma or Claude Design) in a web app in the final phase, never after its task: one `ui-view-checker` per view runs fresh capture, both judges and the fix loop, up to 5 iterations. Read [`./references/ui-verification-gate.md`](./references/ui-verification-gate.md) before the first UI delegation. The task closes only when every view is PASSED, user-acknowledged ESCALATED, or — for a React Native, Flutter or Compose Multiplatform screen, which no check can capture — user-acknowledged VERIFICATION NOT RUN. |
| MUST | Close a design-backed screen of a native iOS app right after its task instead, through its own loop — an XCUITest capture on the Simulator judged by `ui-reviewer` against Figma: [`./references/ui-verification-gate-ios.md`](./references/ui-verification-gate-ios.md), read before the first iOS UI delegation. It never enters `ui-views.json` or a `ui-view-checker`, and the final phase starts only when every such screen is closed. |
| MUST | Close by executing the plan's final verification phase exactly once, in three parallel parts: after `guard-readonly.mjs snapshot`, launch `code-reviewer`, `feature-verifier` (with its report and video paths) and one `ui-view-checker` per view in a single message — the verifier is never deferred, unless the data-isolation rule delays it — at most 4 delegations at once, further views queued — stating verbatim in the reviewer's delegation that functional and E2E verification runs in the parallel verifier; run `guard-readonly.mjs check` once they have returned. A legacy plan without that phase gets a single full-scope `code-reviewer` delegation instead. |
| NEVER | Re-run full suites between tasks, or add any review or verification pass after the final verification phase has passed. Findings route back as scoped fixes with scoped re-checks — never a second full pass. |
| NEVER | Treat task-tier trust as the final word — it holds only because the final phase re-runs everything once — or a clean build as a substitute for UI verification against the design. |

## Task Routing

| Work | Route to |
| --- | --- |
| UI task backed by a design (Figma URL or Claude Design board in the plan) | `ui-engineer` subagent |
| UI check of one view against its design, in the final verification phase — capture, both judges, fixes | `ui-view-checker` subagent, one per view |
| One UI pass when this conversation runs a view's loop itself (`NESTING UNAVAILABLE`) — capture, then numeric and image-only verdicts in parallel | `ui-capture-worker`, then `ui-reviewer` ∥ `ui-visual-reviewer` subagents |
| UI check of a native iOS screen, after its task | `ui-capture-worker`, then `ui-reviewer` subagents, per the iOS gate |
| Any other implementation task — backend, logic, tests, config, a UI task the plan records as "no design", a frontend change that does not change rendered UI | `software-engineer` subagent |
| Trivial single-file change with no design decision and no schema change | Inline, in this conversation |
| A bug whose cause is not yet established | `debugging-code`, in this conversation — a fix that outgrows a minimal change comes back here as a plan carrying the established root cause |
| Code review, in the final verification phase | `code-reviewer` subagent |
| Functional verification of the delivered feature, in the final verification phase | `feature-verifier` subagent |
| Authoring E2E test suites, infrastructure/CI, discovery or analysis work | Out of scope here — name the gap to the user instead of improvising |

## Procedure

1. **Establish the state.** Locate the plan: always
   `specifications/<task-id>/<task-name>.plan.md` at the repository root, where the
   session runs — the reviewers' write guard and `guard-readonly.mjs` accept reports
   nowhere else. Check it is actionable: tasks name files and Definitions of Done, no
   material open questions, and — for a non-trivial plan — a final verification phase
   whose verification document (`<task-name>.verification.md` beside it) exists.
   Missing or stale → follow [`creating-implementation-plans`](../creating-implementation-plans/SKILL.md)
   and iterate with the user until they are happy with it.
2. **Confirm the go-ahead.** For a plan created or changed in this session, ask the
   user to read it before execution. Their word is the gate — there are no approval
   fields to fill. Ask through the AskUserQuestion tool (options like "Execute the
   plan" / "Wait — I want changes"), never as a prose question at the end of a turn:
   plain text blocks nothing, so the flow silently stalls with both sides waiting.
3. **Create todos.** One per plan task, including the final verification phase's
   tasks, in plan order, parallel groups noted.
4. **Collect pinned inputs up front.** If any task is UI work, or the verification
   document names a browser, API or Simulator scenario: the exact full dev server URL
   — for a native iOS app, the inputs its gate reference pins instead —
   user-confirmed, never inferred from config, processes, or port scans, and each
   task's design source: a Figma URL, or the Claude Design export path, version and
   screen table (a clone without the copy downloads it; a version other than the
   plan's is told to the user, recorded in the plan and forwarded). A design-backed
   task without one: ask the user, record it in the plan; "no design" never waits.
   Browser work also pins the secrets file path (or "none") and the result of one run
   of `node ${CLAUDE_PLUGIN_ROOT}/skills/capturing-ui-evidence/scripts/preflight-browser.mjs`
   (a `FAIL` line goes to the user first). Forward all of it unchanged to every
   delegate that needs it, the verifier included.
5. **Execute.** Walk the plan in order. For a parallel group, launch all its
   subagents in one message; otherwise one task at a time. Each delegation states the
   plan path, task ID, the skills the Technical Context names for the task, the
   result shape (files changed, verification output, deviations) and pinned inputs.
6. **Record and gate.** After each task: read the report, confirm the Definition of
   Done commands ran and passed as reported, check the task's boxes in the plan,
   update the todo, note its assumptions — and re-run nothing. When a phase's last
   task completes, run the phase's `Verification:` line once. A failed report or
   phase check stops the line — resolve it (with the user if needed) before the next
   delegation.
7. **Execute the final verification phase**, once every native iOS screen is closed. In
   `${CLAUDE_PLUGIN_ROOT}/skills/orchestrating-feature-implementation/scripts/`, run
   `guard-readonly.mjs snapshot <task-dir>` (`specifications/<task-id>/`), then launch
   in one message: `code-reviewer` (plan path, all changed files, the sentence
   assigning functional and E2E verification to the parallel verifier, report
   `<task-dir>/reports/code-review-<n>.md`); `feature-verifier` (verification document,
   pinned inputs, report `<task-dir>/reports/verification-<n>.md`, video
   `<task-dir>/final-results/demo.mp4`); one `ui-view-checker` per view — inputs, and
   the data-isolation rule that can start the verifier later, in the gate reference.
   `NESTING UNAVAILABLE` → run that view's loop here through `reviewing-ui`. All
   returned → `guard-readonly.mjs check <task-dir>`.
8. **Fix in rounds, at most two.** Once the full pass has returned, send every actionable
   finding, failed scenario, kept shared item and in-scope Minor difference as one follow-up per implementer
   (`ui-engineer` for UI, `software-engineer` otherwise); a file the task did not change
   is reported, never fixed. When the round returns, run `recheck-views.mjs diff
   <task-dir>` once (only with `ui-views.json`) and launch what it lists with a scoped `code-reviewer` and
   `feature-verifier`. Round 2 fixes only the blockers, majors and failed scenarios those
   raise; after it everything open goes to the close report. A plan-breaking finding is a material deviation.
9. **Close.** With `ui-views.json`, run `build-final-results.mjs <task-dir>` (`--decisions <file>`
   with decisions, `--include-unresolved <view-id>[,<view-id>…]` naming each ESCALATED view and each screen outside both checks).
   Report: what shipped, each view's or iOS screen's verdict and report, report paths, `final-results/`, deviations, follow-ups, "Decisions taken without you".
   Then the user picks which out-of-scope and unfixed shared differences you append to `specifications/design-discrepancies.md`.

## Reference Loading

| Reference | Load when | Covers |
| --- | --- | --- |
| [UI verification gate](./references/ui-verification-gate.md) | The plan contains a design-backed UI task, before the first UI delegation — and again before the final phase and before closing | Pinned inputs, the view checkers and their fallback, data isolation, the per-view loop, blockers, the escalation gate, the no-progress exit, `final-results/` |
| [iOS UI verification gate](./references/ui-verification-gate-ios.md) | The plan contains a design-backed screen of a native iOS app, before the first UI delegation; not for any other plan | The whole iOS path: pinned inputs, one Simulator pass, the per-screen loop, blockers, closing |
| [Scope and re-checks](./references/recheck-and-scope.md) | Before the final phase, when a view checker returns `SHARED FIX NEEDED` or a fix round returns, and before closing | In-scope, re-check by diff, component checks, the two fix rounds, the design-discrepancy register |
| [Decisions taken without you](./references/decisions-taken-without-you.md) | An implementer reports an assumption or a design gap, and before closing the task | The critical-gap rule, collecting assumptions, the closing section and the user's answer, the UI decision register |

## Related Skills

All of these ship in this plugin — if this skill loaded, they are installed, as are
`feature-verifier` and the UI agents; the plan rule above depends on the first. Browser
delegates run on the Playwright CLI; the UI check judges only against the plan's design source.

- [`creating-implementation-plans`](../creating-implementation-plans/SKILL.md) —
  authors the plan and the verification document this workflow executes.
- [`reviewing-code`](../reviewing-code/SKILL.md) — the standard the final review
  gate applies; the `code-reviewer` agent loads it automatically.
- [`reviewing-ui`](../reviewing-ui/SKILL.md) — one view's verification pass, which
  the view checker repeats; also user-invocable standalone.
- [`verifying-ui`](../verifying-ui/SKILL.md), [`capturing-ui-evidence`](../capturing-ui-evidence/SKILL.md)
  — the judging standard and capture contract; `ui-reviewer` and `ui-capture-worker` preload them.
- [`discovering-technical-context`](../discovering-technical-context/SKILL.md) — what
  the implementer agents consult before writing code.

Other plugins are a different matter: `tsh-product-testing` (E2E suites) and
`tsh-platform-engineering` (CI, deployment) may not be installed. Name the gap to the
user, never path into them, and never block on one.
