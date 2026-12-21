---
title: Reviewing UI
sidebar_label: reviewing-ui
sidebar_position: 7
description: Runs one UI verification pass against Figma or a Claude Design board by delegating fresh capture to ui-capture-worker, with the Playwright CLI for a web app or an XCUITest capture test on the iOS Simulator for a native iOS app, and the design comparison to ui-reviewer, returning PASS, FAIL or VERIFICATION NOT RUN.
sources:
  - plugins/tsh-product-engineering/skills/reviewing-ui/
sources_hash: "8678851a224bdc36df76aec97df248c73d1a17496b4ed606866707b3fbdd75e4"
---

# Reviewing UI

**Plugin:** [`tsh-product-engineering`](/docs/plugins/tsh-product-engineering/)  
**Invoke:** `/tsh-product-engineering:reviewing-ui`  
**Used by:** [`orchestrating-feature-implementation`](/docs/plugins/tsh-product-engineering/skills/orchestrating-feature-implementation) repeats this pass inside its UI verification gate. It delegates to the agents [`ui-capture-worker`](/docs/plugins/tsh-product-engineering/agents/ui-capture-worker) and [`ui-reviewer`](/docs/plugins/tsh-product-engineering/agents/ui-reviewer), and can also be invoked standalone. The `tsh-stack-frontend` skill [`implementing-frontend`](/docs/plugins/tsh-stack-frontend/skills/implementing-frontend) points to it for UI verification against Figma.

One verification pass comparing the current implementation against its design, a Figma node or a Claude Design board, run from the main conversation. The pass is delegate-only and read-only: capture belongs to the `ui-capture-worker` subagent, judgment to the `ui-reviewer` subagent, and no code changes happen here. The result is `PASS`, `FAIL` or `VERIFICATION NOT RUN`, with a complete difference table.

Use it to verify implemented UI against a Figma design or a Claude Design board, to check whether a page matches its design, or to re-verify a component after a fix. Judging code quality is [`reviewing-code`](/docs/plugins/tsh-product-engineering/skills/reviewing-code). During feature delivery the verify-fix loop in `orchestrating-feature-implementation` owns iteration budgets and escalation, and this skill is the single pass it repeats.

The skill takes from its arguments: the design (a Figma URL or pinned node link, or a Claude Design board with its board name and width, route, state steps and sign-in need, from the plan's screen table or from the user when there is no plan), the exact full dev server URL, the component or section name, and optionally a task ID or artifact directory. For a native iOS app it takes, in place of the URL, the project or workspace, the scheme, the UI test target, the Simulator device's UDID, the capture test class and the state names, and its design is a Figma frame; capture and judgment then follow the Simulator references of `capturing-ui-evidence` and `verifying-ui`. It asks the user for whatever is missing and never infers the dev server URL from config files, running processes or port scans.

## Key Areas

| Area | Coverage |
| :-- | :-- |
| **Pinned URL** | The user-confirmed full dev server URL is confirmed once, then forwarded unchanged to every capture and review delegation. Never rediscovered, normalized or port-swapped |
| **Delegate-only** | Capture goes to `ui-capture-worker`, judgment to `ui-reviewer`. Code review, type checks, builds and ad-hoc browser inspection never substitute for the delegated pass |
| **Hard ordering gate** | `ui-reviewer` is invoked only after a completed capture for the current iteration and when the ACTUAL files are confirmed present in the iteration directory: `actual.png`, `computed-styles.json` and `a11y-snapshot.yml` (for a native iOS app, `actual-<state>.png` and `hierarchy-<state>.txt` for every state plus `device.json`), or for a Claude Design board what `check-evidence.mjs --source claude-design` requires |
| **Report contract** | The reviewer's report must contain `Verification Result`, `Component`, `Artifact Directory`, per-artifact status and blocker guidance. An invalid report, including one that fails `check-report.mjs` (run for both sources), is rerun once with a stricter handoff, then treated as `VERIFICATION NOT RUN` |
| **Saved report** | The reviewer is read-only, so the orchestrating conversation saves its report verbatim as `iteration-<N>/report.md` |
| **Blocker state** | `VERIFICATION NOT RUN` is never treated as PASS or FAIL. The blocker is resolved with the user, then capture and review rerun on fresh artifacts |
| **No auth bypass** | The skill never bypasses an authentication or access gate, never asks for credentials in chat and never lets a delegate do either. The default resolution is the repo-root `.env` contract the capture worker returns |
| **Figma blockers** | A Figma blocker is never raised from the main conversation's own tool access. The `ui-reviewer` runtime determines whether the Figma MCP is available |

## Standalone Claude Design pass

With no plan, nothing has downloaded the export or started the design server, so the skill does both. It downloads the export through the Claude Design (artifacts) connector as the planning skill does (the artifact's own files and the runtime, with the version the connector reports) and runs one `design-copy.mjs verify --from` call, which copies the listed files out of the folder where the connector saved them and checks them; when the user or an earlier copy names a different version, it tells the user the design changed before comparing. Or it imports the user's local export folder with `design-copy.mjs import`, which copies it into `.claude-design/` and leaves the original untouched. It then starts `serve-design.mjs` in the background; a board's URL is the server's first output line followed by `/project/<board>.dc.html`. After the pass, including one that ends `VERIFICATION NOT RUN`, the conversation that started the server stops it, and only then runs `design-copy.mjs remove`, which also deletes `.claude-design/` once no other copy is left. Inside the UI verification gate the orchestrator does this once per task, and no second server is started.

## How it works

1. **Pin the inputs.** For a native iOS app, check `xcodebuild -version` and `xcrun simctl list devices available` instead of the Playwright CLI, and pin the iOS inputs above. For a web app, check the Playwright CLI once per session with `playwright-cli --version`, falling back to `npx --no-install playwright cli --version` (never `npx playwright-cli`, a deprecated npm package). When neither responds, ask whether to install it now or wait. Then pin the Figma URL (or, for a Claude Design board, its name, width, board URL, state steps and sign-in need), the dev server URL, the component name and the task ID, and derive the shared verification root `specifications/<task-id>/ui-verification/` and the next `iteration-<N>/` directory (Claude Design: `<board>/expected/` and `<board>/iteration-<N>/`).
2. **Delegate capture** to `ui-capture-worker` in one self-contained delegation and require its structured capture summary. Every delegation carries the session prefix `<worktree>-<item>`; a Claude Design delegation carries the board details instead of the Figma URL.
3. **Gate on artifacts.** Figma item: confirm all three ACTUAL files exist in the iteration directory and the shared `figma-expected.png` exists, then run `check-evidence.mjs --source figma`. Native iOS item: confirm the per-state pair for every state plus `device.json`, the shared `figma-expected.png` for the default state and a `figma-expected-<state>.png` for every other state the state map gives its own node; `check-evidence.mjs` checks web evidence only. Claude Design item: run `check-evidence.mjs --source claude-design --expected-dir <expected-dir> --version <version>`. Each script must print `OK`.
4. **Delegate judgment** to `ui-reviewer` with the Figma URL (Claude Design: the board name and its `expected/` and `iteration-<N>/` directories), the recorded decisions that bear on the item quoted with their source (`register`, `code: <file>`, `user` or `recommendation — reported`; only `user` and `register` can exclude a difference) and any explicit user ruling verbatim, the same pinned URL (on a native iOS app, the project, scheme, device and state map), the component name and the exact artifact directory. Save the report as `report.md` (checked with `check-report.mjs`, for every source) and relay the verdict, the complete difference table and the recommended fixes.
5. **On blockers,** resolve with the user: a missing or wrong URL, unexpected page content, a missing Figma reference, a design server or board that does not render, or a login redirect. Blockers consume no iteration budget.

## Reference Loading

| Reference | Load when |
| :-- | :-- |
| [`verifying-ui`](/docs/plugins/tsh-product-engineering/skills/verifying-ui), the standard `ui-reviewer` preloads | Interpreting a verdict, tolerances or the artifact contract |
| [`capturing-ui-evidence`](/docs/plugins/tsh-product-engineering/skills/capturing-ui-evidence) | A capture blocker needs diagnosing, or auth inputs must be prepared |
| The UI verification gate reference in `orchestrating-feature-implementation` | This pass runs inside feature delivery and returned FAIL |

## Related skills

- [`orchestrating-feature-implementation`](/docs/plugins/tsh-product-engineering/skills/orchestrating-feature-implementation): the full verify-fix loop, the 5-iteration budget and the escalation gate.
- [`verifying-ui`](/docs/plugins/tsh-product-engineering/skills/verifying-ui): the judging standard the reviewer applies.
- [`capturing-ui-evidence`](/docs/plugins/tsh-product-engineering/skills/capturing-ui-evidence): the capture contract.

For the end-to-end picture see the [UI verification workflow](/docs/workflows/ui-verification).

## Source

[`plugins/tsh-product-engineering/skills/reviewing-ui/SKILL.md`](https://github.com/TheSoftwareHouse/agentic-collections/blob/main/plugins/tsh-product-engineering/skills/reviewing-ui/SKILL.md)
