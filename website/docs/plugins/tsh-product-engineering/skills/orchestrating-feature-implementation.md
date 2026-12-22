---
title: Orchestrating Feature Implementation
sidebar_label: orchestrating-feature-implementation
sidebar_position: 5
description: Implements a feature, ticket or plan end to end from the main conversation by delegating each plan task to implementer subagents and closing with a final verification phase that runs code review, functional verification and one UI view check per design-backed view in parallel.
sources:
  - plugins/tsh-product-engineering/skills/orchestrating-feature-implementation/
sources_hash: "62f0c85a365b87a55b3add912558ababdfa918088b65b748a34dfd9441495ec4"
---

# Orchestrating Feature Implementation

**Plugin:** [`tsh-product-engineering`](/docs/plugins/tsh-product-engineering/)  
**Invoke:** `/tsh-product-engineering:orchestrating-feature-implementation`  
**Used by:** no agent preloads it. It is the entry point that delegates to [`software-engineer`](/docs/plugins/tsh-product-engineering/agents/software-engineer), [`ui-engineer`](/docs/plugins/tsh-product-engineering/agents/ui-engineer), [`ui-view-checker`](/docs/plugins/tsh-product-engineering/agents/ui-view-checker), [`ui-capture-worker`](/docs/plugins/tsh-product-engineering/agents/ui-capture-worker), [`ui-reviewer`](/docs/plugins/tsh-product-engineering/agents/ui-reviewer), [`ui-visual-reviewer`](/docs/plugins/tsh-product-engineering/agents/ui-visual-reviewer), [`code-reviewer`](/docs/plugins/tsh-product-engineering/agents/code-reviewer) and [`feature-verifier`](/docs/plugins/tsh-product-engineering/agents/feature-verifier). Referenced by [`creating-implementation-plans`](/docs/plugins/tsh-product-engineering/skills/creating-implementation-plans) (executes the finished plan) and [`reviewing-ui`](/docs/plugins/tsh-product-engineering/skills/reviewing-ui) (the single pass its per-view loop repeats); [`debugging-code`](/docs/plugins/tsh-product-engineering/skills/debugging-code) and [`discovering-technical-context`](/docs/plugins/tsh-product-engineering/skills/discovering-technical-context) name it as the owner of implementation work.

In this workflow the main conversation is the orchestrator. It owns the plan, the todo list, the delegation and the gates. Implementation work runs in subagents, so their file reads, tool output and MCP traffic stay out of the main context. The plan file is the contract: every delegate works from it, because subagents never see the conversation.

Verification follows a pyramid. Each task runs only its own scoped checks and is trusted from its report, each phase closes with one integration checkpoint, and the plan's final verification phase is the single full, evidence-based pass. No check runs twice.

Use it for any feature request or multi-file change, before the first file is edited, and before the codebase is explored when the change clearly spans layers or files, and to execute or resume a `*.plan.md`. That includes an "add X to Y" or "show X on Y" request whose change spans layers, such as a new field stored, served and shown, even when it sounds small. It also includes building several screens or pages from a design, a Figma link or a Claude Design export, and it loads before the design files are read; a single component built from a design is not a feature and does not load it. A migration asked for on its own goes to the database engine's skill instead. Local repository rules outrank the skill: if the project defines its own delivery workflow, this one runs inside it.

## Key Areas

| Area | Coverage |
| :-- | :-- |
| **Plan first** | A plan file the user has read must exist before non-trivial implementation. No plan means the skill creates one via `creating-implementation-plans`. Only a single-file change with no design decision and no schema change may proceed without one |
| **Self-contained delegation** | Every delegation carries the exact plan path, the task IDs, the instruction to read the plan's Technical Context first, the skills the Technical Context names for that task's work (the database engine's skills for a schema change, for example), and any pinned inputs such as the dev server URL (for a native iOS app, the project, scheme, UI test target and Simulator device), design links and the export path |
| **Parallel groups** | Tasks run in parallel only when the plan marks them as one group and their `**Files:**` lists are disjoint. The group's subagents launch in a single message |
| **Report gating** | Each task report must name every Definition of Done command with a passing result. A failed, blocked or command-less report stops the flow. Nothing is re-run at the task tier |
| **Phase checkpoints** | Each phase's `Verification:` line runs exactly once, when its last task completes: an integration-scoped check plus one typecheck or build |
| **Deviations** | A material deviation from the plan stops the flow: update the plan file, tell the user what changed and why, and let them re-read before continuing. A critical design gap an implementer returns unimplemented is one |
| **Decisions taken without you** | A non-critical design gap is implemented on the platform-convention recommendation and listed in the implementer's report as an assumption. The orchestrator does not stop for it, collects the assumptions and reports them at the end of the task, where the user keeps or changes each one. A critical gap (business rule, data, money, permissions or auth, legal copy, irreversible action, a contradiction of the plan or ticket) is asked in one batched question round. Decisions that hold beyond one module can be entered in the project's UI decision register |
| **Final UI check** | Every view of a design-backed UI task in a web app, Figma or Claude Design, is checked once, in the final verification phase and never after its task: one `ui-view-checker` per view runs fresh capture, both judges and the fix loop, up to 5 iterations and stopping early when an iteration makes no progress. The task closes only when every view is PASSED, user-acknowledged ESCALATED, or, for a React Native, Flutter or Compose Multiplatform screen, which no check can capture, user-acknowledged `VERIFICATION NOT RUN` (listed in `final-results/` only when named in `--include-unresolved`) |
| **Native iOS screens** | A design-backed screen of a native iOS app is closed right after its task instead, through its own loop: an XCUITest capture on the iOS Simulator, judged by `ui-reviewer` against Figma. It never enters `ui-views.json` or a `ui-view-checker`, and the final phase starts only when every such screen is closed |
| **Final verification phase** | After `guard-readonly.mjs snapshot`, `code-reviewer`, `feature-verifier` and one `ui-view-checker` per view launch in a single message, at most 4 delegations at once, exactly once. The verifier is not held back for the view checks. Findings route back as scoped fixes with scoped re-checks, never as a second full pass |

## Task routing

| Work | Routed to |
| :-- | :-- |
| UI task backed by a design (Figma URL or Claude Design board in the plan) | `ui-engineer` subagent |
| UI check of one view against its design, in the final verification phase: capture, both judges, fixes | `ui-view-checker` subagent, one per view |
| One UI pass when this conversation runs a view's loop itself (`NESTING UNAVAILABLE`) | `ui-capture-worker`, then `ui-reviewer` and `ui-visual-reviewer` in parallel |
| UI check of a native iOS screen, after its task | `ui-capture-worker`, then `ui-reviewer`, per the iOS gate |
| Any other implementation task: backend, logic, tests, config, a UI task the plan records as "no design", a frontend change that does not change rendered UI | `software-engineer` subagent |
| Trivial single-file change with no design decision and no schema change | Inline, in the main conversation |
| A bug whose cause is not yet established | `debugging-code`, in the main conversation |
| Code review in the final verification phase | `code-reviewer` subagent |
| Functional verification in the final verification phase | `feature-verifier` subagent |
| E2E test authoring, infrastructure and CI, discovery or analysis work | Out of scope here; the skill names the gap to the user instead of improvising |

## How it works

1. **Establish the state.** Locate the plan, always `specifications/<task-id>/<task-name>.plan.md` at the repository root where the session runs, because the reviewers' write guard and `guard-readonly.mjs` accept reports nowhere else, and check that it is actionable: tasks name files and Definitions of Done, no material open questions, and for a non-trivial plan a final verification phase whose verification document exists. Missing or stale means following `creating-implementation-plans`.
2. **Confirm the go-ahead.** For a plan created or changed in this session, the user is asked to read it through the AskUserQuestion tool, not as a prose question at the end of a turn.
3. **Create todos.** One per plan task, including the final verification phase's tasks, with parallel groups noted.
4. **Collect pinned inputs up front.** For UI work or browser, API or Simulator verification scenarios: the exact full dev server URL (for a native iOS app, the project, scheme, UI test target and Simulator device), confirmed by the user and never inferred, and each task's design source: a Figma URL, or the Claude Design export path, version and screen table. A clone without the Claude Design copy downloads it, and a version other than the plan's is told to the user, recorded in the plan and forwarded. A design-backed task without a design source gets it from the user and the plan records it. "No design" never waits. Browser work also pins the secrets file path (or "none") and the result of one run of `preflight-browser.mjs`, whose `FAIL` lines go to the user first.
5. **Execute.** Walk the plan in order; launch parallel groups in one message. Each delegation names the skills the plan's Technical Context names for that task, such as the database engine's skills for a schema change, for the implementer to load before writing code.
6. **Record and gate.** Read each report, confirm the Definition of Done commands ran, tick the plan's boxes, update the todo, and run the phase's `Verification:` line when its last task completes.
7. **Execute the final verification phase,** once every native iOS screen is closed. After `guard-readonly.mjs snapshot`, launch in one message `code-reviewer` (its delegation states verbatim that functional and E2E verification runs in the parallel verifier), `feature-verifier` (with its report path and the demo video path `final-results/demo.mp4`) and one `ui-view-checker` per view. When data isolation requires it, the verifier starts once the view checkers of the views it mutates have returned. When a view checker answers `NESTING UNAVAILABLE`, this conversation runs that view's loop through `reviewing-ui`. Once every delegate has returned, `guard-readonly.mjs check` lists any file a read-only delegate changed. A legacy plan without a final phase gets a single full-scope `code-reviewer` instead.
8. **Fix in rounds, at most two.** Once the full pass has returned, every actionable finding, failed scenario, kept shared item and in-scope Minor design difference from the view summaries goes to its implementer (`ui-engineer` for UI, `software-engineer` otherwise) in one follow-up each; a file the task did not change is reported, never fixed. Round 2 fixes only the blockers, majors and failed scenarios round 1's re-checks raise; after it everything open goes to the close report, and a finding that returns after its fix is reported, never fixed again. After each round, `recheck-views.mjs diff` names the views whose own files changed and the shared components to check once per width; those checks, a scoped `code-reviewer` and a scoped `feature-verifier` for the fix's files launch in one message, never a second full pass. At close the user picks which out-of-scope and unfixed shared differences go into `specifications/design-discrepancies.md`.
9. **Close.** With `ui-views.json`, `build-final-results.mjs` builds `final-results/`. Report what shipped, each view's or iOS screen's verdict and report, the report paths, `final-results/`, deviations, follow-ups and "Decisions taken without you".

## The final UI check

The reference `ui-verification-gate.md` is loaded before the first UI delegation, and again before the final phase and before closing. It defines:

- **Scope:** any change to rendered UI on a design-backed screen is checked, even when the plan carries no verification task for it. A task the plan records as "no design" is not. The views and their comparison pairs (viewport, theme, locale and state, only what the design draws) come from the plan's `ui-views.json`, written and validated at planning; a view missing from it is a plan gap.
- **Inputs pinned before the first UI delegation:** one run of `preflight-browser.mjs`, the exact full dev server URL, authentication prepared before the first capture (the secrets file's path is forwarded, never its content), the design source per view, and how the app selects a locale. URL, auth, locale selection and visible design-versus-ticket conflicts go to the user in one question round.
- **The design server (Claude Design views only):** the orchestrator starts it once per task with `serve-design.mjs`, which serves the copy planning downloaded and not the app, and forwards its URL and the export version. Nothing checks the live design version during the task. A version different from the plan's is reported to the user once, recorded in the plan and forwarded; a refresh the user asks for keeps the copy when the connector reports the same version.
- **The view checkers:** each `ui-view-checker` gets the task directory, its view id, its report path, the pinned inputs, the iterations left (5 at first; a view has 8 in the whole task before the escalation gate, at most 3 for a re-check, counted from its summary's `Iterations judged` line), the task scope and the forwarded decisions. It writes nothing itself and returns at most about 20 lines. At most 4 delegations run at once from the orchestrator, and a view checker runs at most 2 nested agents at once.
- **Data isolation:** the view checkers and `feature-verifier` share the app's data. A scenario the verification document tags `[MUTATES: <view-id>, …]` makes the verifier start once those view checkers have returned, unless a second test account lets all three parts start together.
- **Forwarded decisions:** every view checker gets the view's recorded decisions quoted with their source and any explicit user ruling verbatim. A difference may be excluded only by an explicit user ruling forwarded in the delegation, or by a recorded decision whose source is `user` or `register` that covers behaviour or a state the design does not draw, cited verbatim. A `recommendation` never excludes a difference, and a decision never overrides what the design draws.
- **What a view checker returns:** PASS (the view is marked PASSED), FAIL after the budget (the escalation gate), `VERIFICATION NOT RUN` (the blocker is resolved with the user, then it is relaunched with the iterations left), FAIL on no progress (the open differences are reported), `SHARED FIX NEEDED` (the shared-file rule) or `NESTING UNAVAILABLE` (this conversation runs the loop through `reviewing-ui`).
- **The loop, per view, never batched:** fix all in-scope Critical and Major differences from the latest iteration (Minor ones never block PASS), run one pass as `reviewing-ui` defines it (`ui-capture-worker` for every pair, `check-pairs.mjs`, then `ui-reviewer` per pair and `ui-visual-reviewer` for the view in parallel, then `merge-verdicts.mjs`), and stop when every pair passes. A FAIL continues the loop. `VERIFICATION NOT RUN` is a blocker that consumes no iteration budget.
- **Loop rules:** the sign-in survives the loop through a saved state; every capture, judge and fix is a fresh delegation, never a resumed agent, because a resumed nested agent never reports back to its checker.
- **Hard rules:** the judges write and check their own files, and a file the merge script rejects reruns that judge once. A FAIL with no recommended fix is valid only when `Clarification Needed` holds an item, which is raised with the user; otherwise it is `VERIFICATION NOT RUN`. A type check, build, unit test or code review never closes a view.
- **The shared-file rule:** a view checker edits only its view's own files and never a `sharedUi` file, so two parallel loops never edit the same file. It returns `SHARED FIX NEEDED` instead, and only the orchestrator applies every one in a single batch in fix round 1, while no view checker runs.
- **Re-check by diff:** after each fix round, once, `recheck-views.mjs diff` names the views whose own files changed, from git's hashes of the files each view depends on, and the changed shared files as components, each checked once per width at one view. A passed view is never re-checked because a shared file changed. A scoped `code-reviewer` and a scoped `feature-verifier` cover the fix's files.
- **Escalation after 5 FAIL iterations:** a structured summary and a user choice between continuing with an extra iteration count, accepting the view as `ESCALATED`, or a custom instruction.
- **Claude Design blockers:** when the Claude Design (artifacts) connector is unavailable or a board does not render, the user is asked for a local folder with the export, which is imported as a copy under `.claude-design/` with `design-copy.mjs import`; failing that, the view is `VERIFICATION NOT RUN` and the blocker goes to the user, never a guessed design.
- **`final-results/` and closing:** `build-final-results.mjs` copies each pair's design and implementation images from its last passing iteration, renders them side by side, takes the verifier's `demo.mp4`, writes `final-results/summary.md` and keeps the folder out of git. Each ESCALATED view and each screen no check can capture is named in `--include-unresolved <view-id>[,<view-id>…]` and goes in with its last verdict, listed as unresolved ("no images" when nothing was captured); any other unpassed pair stops the build. The developer pastes `summary.md` into the pull request and attaches the images and video by hand. When the task closes, the orchestrator runs `cleanup-task.mjs` on the task directory (the saved sign-ins and any self-check screenshots), stops the design server and deletes the copy with `design-copy.mjs remove`. The rendered `expected/` evidence stays in `specifications/`.

### Native iOS screens

The iOS gate has its own reference, loaded only when the plan has such a screen. It pins the project, scheme, UI test target and Simulator device instead of a dev server URL, runs one pass at a time on that device, and uses none of the view checkers, the visual judge or the pair scripts. The path is described under [Native iOS items](/docs/workflows/ui-verification#native-ios-items) in the UI verification workflow.

## Reference Loading

| Reference | Load when |
| :-- | :-- |
| `ui-verification-gate.md` | The plan contains a design-backed UI task, before the first UI delegation, and again before the final phase and before closing |
| `ui-verification-gate-ios.md` | The plan contains a design-backed screen of a native iOS app, before the first UI delegation; not for any other plan |
| `recheck-and-scope.md` | Before the final phase, when a view checker returns `SHARED FIX NEEDED` or a fix round returns, and before closing: what counts as the task's own work, re-check by diff, re-checks for changed shared components, the two fix rounds and the one shared batch, the design-discrepancy register |
| `decisions-taken-without-you.md` | An implementer reports an assumption or a design gap, and before closing the task |

## Related skills

- [`creating-implementation-plans`](/docs/plugins/tsh-product-engineering/skills/creating-implementation-plans): authors the plan and the verification document this workflow executes.
- [`reviewing-code`](/docs/plugins/tsh-product-engineering/skills/reviewing-code): the standard the final review gate applies.
- [`reviewing-ui`](/docs/plugins/tsh-product-engineering/skills/reviewing-ui): the single verification pass each view's loop repeats.
- [`verifying-ui`](/docs/plugins/tsh-product-engineering/skills/verifying-ui) and [`capturing-ui-evidence`](/docs/plugins/tsh-product-engineering/skills/capturing-ui-evidence): the judging standard and capture contract behind the final UI check.
- [`discovering-technical-context`](/docs/plugins/tsh-product-engineering/skills/discovering-technical-context): what the implementer agents consult before writing code.
- [`debugging-code`](/docs/plugins/tsh-product-engineering/skills/debugging-code): the route for a bug whose cause is not yet established.

`tsh-product-testing` (E2E suites) and `tsh-platform-engineering` (CI, deployment) may not be installed. The skill names the gap to the user and never blocks on one.

For the end-to-end picture see the [feature implementation workflow](/docs/workflows/feature-implementation).

## Source

[`plugins/tsh-product-engineering/skills/orchestrating-feature-implementation/SKILL.md`](https://github.com/TheSoftwareHouse/agentic-collections/blob/main/plugins/tsh-product-engineering/skills/orchestrating-feature-implementation/SKILL.md)
