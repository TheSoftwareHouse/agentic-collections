---
title: Orchestrating Feature Implementation
sidebar_label: orchestrating-feature-implementation
sidebar_position: 5
description: Implements a feature, ticket or plan end to end from the main conversation by delegating each plan task to implementer subagents and closing with parallel code review and functional verification.
sources:
  - plugins/tsh-product-engineering/skills/orchestrating-feature-implementation/
sources_hash: "18f08725f96300b8cf3082b370aa604d4dd9fd15c4b244a01e5a4ae814976368"
---

# Orchestrating Feature Implementation

**Plugin:** [`tsh-product-engineering`](/docs/plugins/tsh-product-engineering/)  
**Invoke:** `/tsh-product-engineering:orchestrating-feature-implementation`  
**Used by:** no agent preloads it. It is the entry point that delegates to [`software-engineer`](/docs/plugins/tsh-product-engineering/agents/software-engineer), [`ui-engineer`](/docs/plugins/tsh-product-engineering/agents/ui-engineer), [`ui-capture-worker`](/docs/plugins/tsh-product-engineering/agents/ui-capture-worker), [`ui-reviewer`](/docs/plugins/tsh-product-engineering/agents/ui-reviewer), [`code-reviewer`](/docs/plugins/tsh-product-engineering/agents/code-reviewer) and [`feature-verifier`](/docs/plugins/tsh-product-engineering/agents/feature-verifier). Referenced by [`creating-implementation-plans`](/docs/plugins/tsh-product-engineering/skills/creating-implementation-plans) (executes the finished plan) and [`reviewing-ui`](/docs/plugins/tsh-product-engineering/skills/reviewing-ui) (owns the verify-fix loop that repeats a review pass); [`debugging-code`](/docs/plugins/tsh-product-engineering/skills/debugging-code) and [`discovering-technical-context`](/docs/plugins/tsh-product-engineering/skills/discovering-technical-context) name it as the owner of implementation work.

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
| **UI verification gate** | Every design-backed UI task, Figma or Claude Design, in a web app or a native iOS app closes through a verify-fix loop of up to 5 iterations per item, using fresh capture and an independent verdict. A native iOS screen is captured on the iOS Simulator from a capture test `ui-engineer` adds to the project's UI test target, and judged against Figma only. A React Native, Flutter or Compose Multiplatform screen, which the gate cannot capture, closes as `VERIFICATION NOT RUN` once the user acknowledges it |
| **Final verification phase** | `code-reviewer` and `feature-verifier` run concurrently, exactly once. Findings route back as scoped fixes, never as a second full pass |

## Task routing

| Work | Routed to |
| :-- | :-- |
| UI task backed by a design (Figma URL or Claude Design board in the plan), in a web app or a native iOS app | `ui-engineer` subagent |
| UI verification capture, per gate iteration | `ui-capture-worker` subagent |
| UI verification verdict, per gate iteration | `ui-reviewer` subagent |
| Any other implementation task: backend, logic, tests, config, a UI task the plan records as "no design", a frontend change that does not change rendered UI | `software-engineer` subagent |
| Trivial single-file change with no design decision and no schema change | Inline, in the main conversation |
| A bug whose cause is not yet established | `debugging-code`, in the main conversation |
| Code review in the final verification phase | `code-reviewer` subagent |
| Functional verification in the final verification phase | `feature-verifier` subagent |
| E2E test authoring, infrastructure and CI, discovery or analysis work | Out of scope here; the skill names the gap to the user instead of improvising |

## How it works

1. **Establish the state.** Locate the plan (default `specifications/<task-id>/<task-name>.plan.md`) and check that it is actionable: tasks name files and Definitions of Done, no material open questions, and for a non-trivial plan a final verification phase whose verification document exists. Missing or stale means following `creating-implementation-plans`.
2. **Confirm the go-ahead.** For a plan created or changed in this session, the user is asked to read it through the AskUserQuestion tool, not as a prose question at the end of a turn.
3. **Create todos.** One per plan task, including the final verification phase's tasks, with parallel groups noted.
4. **Collect pinned inputs up front.** For UI work or browser, API or Simulator verification scenarios: the exact full dev server URL (for a native iOS app, the project, scheme, UI test target and Simulator device), confirmed by the user and never inferred, and each task's design source: a Figma URL, or the Claude Design export path, version and screen table. A clone without the Claude Design copy downloads it, and a version other than the plan's is told to the user, recorded in the plan and forwarded. A design-backed task without a design source gets it from the user and the plan records it. "No design" never waits.
5. **Execute.** Walk the plan in order; launch parallel groups in one message. Each delegation names the skills the plan's Technical Context names for that task, such as the database engine's skills for a schema change, for the implementer to load before writing code.
6. **Record and gate.** Read each report, confirm the Definition of Done commands ran, tick the plan's boxes, update the todo, and run the phase's `Verification:` line when its last task completes.
7. **Run the UI verification gate** after each design-backed UI task in a web app or a native iOS app, following the gate reference. A native iOS item runs the same loop on Simulator capture. A React Native, Flutter or Compose Multiplatform screen, or a native iOS screen whose plan names only a Claude Design board, closes as `VERIFICATION NOT RUN` once the user acknowledges it.
8. **Execute the final verification phase.** Launch `code-reviewer` and `feature-verifier` concurrently. The reviewer's delegation states verbatim that functional and E2E verification runs in the parallel verifier. A legacy plan without this phase gets a single full-scope `code-reviewer` instead.
9. **Route the findings.** Each actionable finding goes back to the implementer that owns it as a scoped follow-up, with only scoped re-checks. A fix that changes rendered UI on a design-backed screen reopens that item's gate.
10. **Close.** Report what shipped, the UI Verification Summary, verification results, the review outcome, anything recorded in the plan as deviation or follow-up, and "Decisions taken without you".

## The UI verification gate

The reference `ui-verification-gate.md` is loaded before the first UI delegation and again before closing any UI item. It defines:

- **Inputs pinned before iteration 1:** Playwright CLI availability, the exact full dev server URL, the design source (the Figma URL or node, or the Claude Design board with the export path, version and screen table row), the locale, language and text direction the design represents, authentication prepared before the first capture, and the shared verification root `specifications/<task-id>/ui-verification/`. URL, locale, auth and visible design-versus-ticket conflicts go to the user in one question round.
- **Native iOS items:** in place of the Playwright CLI, the URL and the locale, Xcode is checked once (`xcodebuild -version`, `xcrun simctl list devices available`), and the gate pins the project or workspace, the scheme and the UI test target, a Simulator device by UDID whose point width matches the Figma frame, and per item the capture test class and the state map, which gives each state its own Figma node and goes to the capture worker and the reviewer. A native iOS item needs a Figma frame: with only a Claude Design board, the user is asked for one, and without it the item closes as `VERIFICATION NOT RUN`. When no device matches the frame's width, the user picks a device that does or rules that a stretch-width comparison is acceptable, and that ruling is forwarded to every reviewer delegation. A dark-appearance or text-size variant is its own labeled item. Every state needs an `actual-<state>.png` and a `hierarchy-<state>.txt`, and `device.json` must name the pinned device, before the reviewer runs. A capture test that fails or misses a state is a capture blocker, not an iteration: it goes to `ui-engineer` to fix the test or the screen, whichever stops the state being reached, and after two such rounds the user is asked. With no UI test target yet, the first iOS UI task adds one, and adds it to the shared scheme's Test action when the project has one. A Flutter or Compose Multiplatform screen closes like a React Native one, and a Capacitor, Ionic or Cordova app is web UI.
- **The design server (Claude Design items only):** the orchestrator starts it once per task with `serve-design.mjs`, which serves the copy planning downloaded and not the app, and forwards each board's URL, `<url>/project/<board>.dc.html`, unchanged. Nothing checks the live design version during the task. In a clone without the copy it is downloaded then; a version different from the plan's is reported to the user once, recorded in the plan with the new copy path and forwarded, so `expected/version.txt` no longer matches and EXPECTED re-renders. A refresh the user asks for keeps the copy when the connector reports the same version; otherwise it stops the server, downloads the new version into a new copy, removes the old one, restarts the server on the new copy, updates the plan and forwards the new board URLs and version. Each board's EXPECTED is prefetched in the background by one `ui-capture-worker` run.
- **Forwarded decisions:** every reviewer delegation, for Figma and Claude Design items, carries the item's recorded decisions quoted with their source and any explicit user ruling verbatim. A difference may be excluded only by an explicit user ruling forwarded in the delegation, or by a recorded decision whose source is `user` or `register` that covers behaviour or a state the design does not draw, cited verbatim. A `recommendation` never excludes a difference, and a decision never overrides what the design draws.
- **Evidence checks:** `check-evidence.mjs` confirms the capture artifacts and `check-report.mjs` the reviewer's report, for both sources, instead of checking by eye alone; on a native iOS item the orchestrator confirms the per-state files itself and `check-report.mjs` still checks the report.
- **The loop:** per item, never batched. Fix all differences from the latest report, run one pass as `reviewing-ui` defines it (fresh capture, then a fresh judgment), and stop on PASS. A FAIL continues the loop. `VERIFICATION NOT RUN` is a blocker that consumes no iteration budget.
- **Reuse rules:** the named browser session survives the loop (on a native iOS item there is none). The capture delegation gets the session prefix `<worktree>-<item>`, so parallel worktrees never share a browser: a Figma item's session is the prefix itself, a Claude Design item's `<prefix>-<board>`, with EXPECTED rendered in `<prefix>-<board>-exp`. Resuming the previous capture worker (SendMessage) is preferred for the next iteration, while the reviewer is always fresh.
- **Hard rules:** the orchestrator saves every reviewer report to `iteration-<N>/report.md` itself, rejects a report that breaks the contract, and accepts a FAIL with no recommended fix only when `Clarification Needed` holds an item, which it raises with the user; otherwise it treats that FAIL as `VERIFICATION NOT RUN`. A type check, build, unit test or code review never closes a UI item.
- **Escalation after 5 FAIL iterations:** a structured summary and a user choice between continuing with an extra iteration count, accepting the item as `ESCALATED`, or a custom instruction.
- **Claude Design blockers:** when the Claude Design (artifacts) connector is unavailable or a board does not render, the user is asked for a local folder with the export, which is imported as a copy under `.claude-design/` with `design-copy.mjs import` and used instead of the original; failing that, the item is `VERIFICATION NOT RUN` and the blocker goes to the user, never a guessed design.
- **Closing:** every item ends PASSED, user-acknowledged ESCALATED, or, for a React Native, Flutter or Compose Multiplatform screen, or a native iOS screen with only a Claude Design board, user-acknowledged VERIFICATION NOT RUN before the final verification phase, and a UI Verification Summary is reported separately from code review. The orchestrator, which started the design server, then stops it and only after that deletes the copy with `design-copy.mjs remove`, which also deletes `.claude-design/` once no other copy is left. The rendered `expected/` evidence stays in `specifications/`. A fix round after that downloads again, as a clone without the copy does: a version different from the plan's is told to the user, recorded in the plan and forwarded before anything is compared.

## Reference Loading

| Reference | Load when |
| :-- | :-- |
| `ui-verification-gate.md` | The plan contains a design-backed UI task, before the first UI delegation, and again before closing any UI item |
| `decisions-taken-without-you.md` | An implementer reports an assumption or a design gap, and before closing the task |

## Related skills

- [`creating-implementation-plans`](/docs/plugins/tsh-product-engineering/skills/creating-implementation-plans): authors the plan and the verification document this workflow executes.
- [`reviewing-code`](/docs/plugins/tsh-product-engineering/skills/reviewing-code): the standard the final review gate applies.
- [`reviewing-ui`](/docs/plugins/tsh-product-engineering/skills/reviewing-ui): the single verification pass the UI gate repeats.
- [`verifying-ui`](/docs/plugins/tsh-product-engineering/skills/verifying-ui) and [`capturing-ui-evidence`](/docs/plugins/tsh-product-engineering/skills/capturing-ui-evidence): the judging standard and capture contract behind the gate.
- [`discovering-technical-context`](/docs/plugins/tsh-product-engineering/skills/discovering-technical-context): what the implementer agents consult before writing code.
- [`debugging-code`](/docs/plugins/tsh-product-engineering/skills/debugging-code): the route for a bug whose cause is not yet established.

`tsh-product-testing` (E2E suites) and `tsh-platform-engineering` (CI, deployment) may not be installed. The skill names the gap to the user and never blocks on one.

For the end-to-end picture see the [feature implementation workflow](/docs/workflows/feature-implementation).

## Source

[`plugins/tsh-product-engineering/skills/orchestrating-feature-implementation/SKILL.md`](https://github.com/TheSoftwareHouse/agentic-collections/blob/main/plugins/tsh-product-engineering/skills/orchestrating-feature-implementation/SKILL.md)
