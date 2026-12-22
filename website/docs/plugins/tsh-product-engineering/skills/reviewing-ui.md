---
title: Reviewing UI
sidebar_label: reviewing-ui
sidebar_position: 7
description: Runs one UI verification pass against Figma or a Claude Design board by delegating fresh capture to ui-capture-worker, in a browser or on the iOS Simulator for a native iOS app, and the design comparison to two judges in parallel, ui-reviewer on measurements and ui-visual-reviewer on the images, returning PASS, FAIL or VERIFICATION NOT RUN.
sources:
  - plugins/tsh-product-engineering/skills/reviewing-ui/
sources_hash: "c8fa8280d0c278de229c1f5f6949b7966987167d34fba6eac0827415ad247746"
---

# Reviewing UI

**Plugin:** [`tsh-product-engineering`](/docs/plugins/tsh-product-engineering/)  
**Invoke:** `/tsh-product-engineering:reviewing-ui`  
**Used by:** the [`ui-view-checker`](/docs/plugins/tsh-product-engineering/agents/ui-view-checker) agent preloads it and repeats this pass in each view's loop. [`orchestrating-feature-implementation`](/docs/plugins/tsh-product-engineering/skills/orchestrating-feature-implementation) runs it itself when nested agents are unavailable, and it can be invoked standalone. It delegates to the agents [`ui-capture-worker`](/docs/plugins/tsh-product-engineering/agents/ui-capture-worker), [`ui-reviewer`](/docs/plugins/tsh-product-engineering/agents/ui-reviewer) and [`ui-visual-reviewer`](/docs/plugins/tsh-product-engineering/agents/ui-visual-reviewer). The `tsh-stack-frontend` skill [`implementing-frontend`](/docs/plugins/tsh-stack-frontend/skills/implementing-frontend) points to it for UI verification against Figma.

One verification pass comparing a view of the running app against its design, Figma frames or Claude Design boards, across every comparison pair the design draws. The pass is delegate-only and read-only: capture belongs to the `ui-capture-worker` subagent, the numeric judgment to `ui-reviewer`, the image-only judgment to `ui-visual-reviewer`, the verdict to the `merge-verdicts.mjs` script, and no code changes happen here. The result is `PASS`, `FAIL` or `VERIFICATION NOT RUN`, with a complete difference table.

Use it to verify implemented UI against a Figma design or a Claude Design board, or to check whether a page matches its design. Judging code quality is [`reviewing-code`](/docs/plugins/tsh-product-engineering/skills/reviewing-code). During feature delivery the view's loop (iteration budget, fixes, escalation) belongs to `ui-view-checker` and the final UI check in `orchestrating-feature-implementation`, and this skill is the single pass they repeat.

Inside a task the skill takes the task directory, the view id, its `ui-views.json`, the pinned inputs (dev server URL, secrets file path or "none", the `preflight-browser.mjs` result, the task id; a Claude Design view adds the design server URL, the export path, its version and the Claude Design link), the iteration number, the task scope and the forwarded decisions. Standalone, with no `ui-views.json`, it takes the design, the exact full dev server URL, the route, theme, locale, state with its steps and the sign-in need from the user, asks for whatever is missing and never infers the dev server URL from config files, running processes or port scans. It then writes one view with that one ad-hoc pair to `specifications/<page-slug>/ui-views.json` so the same scripts run. A Figma pair is a full-width frame drawn at the pair's viewport, whose scale-1 export `check-pairs.mjs` requires to be the viewport wide. A component-only node is never a pair: inside a task it is a gap the plan records, and standalone the skill finds the frame that holds it or asks the user for one.

A native iOS app takes another pass, described under [Native iOS items](/docs/workflows/ui-verification#native-ios-items): the skill follows the iOS gate's pinned inputs and single pass instead of everything below, with `ui-reviewer` as the only judge, and asks the user for each input that gate pins.

## Key Areas

| Area | Coverage |
| :-- | :-- |
| **Pinned inputs** | The user-confirmed full dev server URL, the secrets file path and the design server URL are forwarded unchanged to every delegation. Never rediscovered, normalized or port-swapped |
| **Delegate-only** | Capture goes to `ui-capture-worker`, the numeric judgment to `ui-reviewer` and the image judgment to `ui-visual-reviewer`. Code review, type checks, builds and ad-hoc browser inspection never substitute for the delegated pass |
| **Hard ordering gate** | No judge starts before this iteration's capture completed and `check-pairs.mjs` and `check-evidence.mjs` printed `OK` for every pair. A judge invoked without them returns `VERIFICATION NOT RUN`, which is a process error and not a verdict |
| **Independent, fresh judges** | Each pass starts new judges. Neither sees the other's report, and the visual judge gets only the two images per pair |
| **Judges write their own files** | `numeric-design-review.md` (checked with `check-report.mjs`) and `visual.json` (checked with `check-visual-report.mjs`) are written and checked by the judge that owns them, never repaired by this skill. A file `merge-verdicts.mjs` rejects reruns that judge once with a stricter handoff, then the pair is `VERIFICATION NOT RUN` |
| **Verdicts from the script** | Every verdict comes from `merge-verdicts.mjs`: a pair passes only when both judges pass, and the view passes only when every pair passes |
| **Blocker state** | `VERIFICATION NOT RUN` is never treated as PASS or FAIL. The blocker is resolved, then capture reruns and both judges rerun on fresh artifacts |
| **No auth bypass** | The skill never bypasses an authentication or access gate, never asks for credentials in chat and never lets a delegate do either. Sign-in runs through the secrets file the capture worker opens the session with, and no credential value is ever typed |
| **Figma blockers** | A Figma blocker is never raised from the main conversation's own tool access. The `ui-reviewer` runtime determines whether the Figma MCP is available |
| **One command per call** | Every Bash call runs one command with absolute paths, with no `cd`, chaining or shell variables, because the permission check cannot read them and the command waits for the user's approval, or is refused in an unattended run (`-p`, CI). Anything that needs several steps is a bundled script |

## Standalone Claude Design pass

With no plan, nothing has downloaded the export or started the design server, so the skill does both. It gets the export into `.claude-design/<slug>@<version>/` through the Claude Design (artifacts) connector as the planning skill does (the artifact's own files and the runtime, with the version the connector reports) and runs one `design-copy.mjs verify --from` call, which copies the listed files out of the folder where the connector saved them and checks them; when the user or an earlier copy names a different version, it tells the user the design changed before comparing. Or it imports the user's local export folder with `design-copy.mjs import`, which copies it and leaves the original untouched. It then starts `serve-design.mjs` in the background; the first output line is the design server URL, from which `pair-dirs.mjs --design-server <url>` builds each board's URL. After the pass, including one that ends `VERIFICATION NOT RUN`, the conversation that started the server stops it, and only then runs `design-copy.mjs remove`, which also deletes `.claude-design/` once no other copy is left. Inside a task the orchestrator does this once per task, and no second server is started.

## How it works

1. **Pin the inputs.** Standalone, run `preflight-browser.mjs` once per session; any `FAIL` line goes to the user (a version below the minimum: `npm install -g @playwright/cli@latest`). Each pair's directory comes from `pair-dirs.mjs`: Figma `<ui-verification>/<view>-<pair-id>/`, Claude Design `<ui-verification>/<board>/` (light) or `<board>-dark/` (dark), and `iteration-<N>/` is one above the highest existing number across the view's pairs.
2. **Delegate capture.** One `ui-capture-worker` delegation for the whole view, carrying the view id, the `ui-views.json` path, the iteration, the pinned inputs, the locale selection when there is one, and the Figma URL per pair or the design server URL and export version. It derives its own session name, captures every pair in one session and returns one line per pair from `check-pairs.mjs`, plus blockers.
3. **Gate on artifacts.** Run `check-pairs.mjs` for the view (a re-check of some pairs names them with `--pairs`), then per pair `check-evidence.mjs` (`--source figma`, or for Claude Design `--source claude-design --expected-dir <pair-dir>/expected --version <version>`). Every line must be `OK`. A blocked capture goes to step 6.
4. **Delegate both judges in one message,** within the caller's concurrency limit (a view checker runs two agents at once). Per pair one `ui-reviewer` receives the iteration directory, the expected image, the design source, the pinned URL and the `numeric-design-review.md` path to write. Per view one `ui-visual-reviewer` receives, per pair, the expected and actual image paths, viewport, theme, locale, state, the `check-pairs.mjs` line and the `visual.json` path, plus the task scope. Both receive the task's changed files and the design-discrepancy register path (a standalone pass sends `none: standalone pass, every difference is in scope` for these and the scope); both also receive the recorded decisions that bear on the view, quoted with their source (`register`, `code: <file>`, `user` or `recommendation — reported`; only `user` and `register` can exclude a difference) and any explicit user ruling verbatim, and each is asked for verdict, table and path only.
5. **Merge.** Per pair, `merge-verdicts.mjs <iteration-dir>` writes `verdict.json`. Then `merge-verdicts.mjs --summary` writes `<ui-verification>/<view-id>.summary.md`. The skill relays the verdict per pair, the open differences from the summary and its path. Standalone, it finishes with `cleanup-task.mjs` on the task directory, which deletes the saved sign-ins.
6. **On blockers,** a missing or wrong URL, unexpected page content, a missing Figma reference, a design server or board that does not render, or a login the secrets file does not pass: in the main conversation they are resolved with the user, and a view checker returns them to the orchestrator. Blockers consume no iteration budget. The user is asked to enable the Figma MCP or supply an exported reference image only after a delegated `ui-reviewer` pass itself reports the Figma side blocked.

## Reference Loading

| Reference | Load when |
| :-- | :-- |
| [`verifying-ui`](/docs/plugins/tsh-product-engineering/skills/verifying-ui), the standard `ui-reviewer` preloads | Interpreting a verdict, tolerances or the artifact contract |
| [`capturing-ui-evidence`](/docs/plugins/tsh-product-engineering/skills/capturing-ui-evidence) | A capture blocker needs diagnosing, or sign-in must be prepared |
| The final UI check reference in `orchestrating-feature-implementation` | This pass runs inside feature delivery and returned FAIL |

## Related skills

- [`orchestrating-feature-implementation`](/docs/plugins/tsh-product-engineering/skills/orchestrating-feature-implementation): the final UI check, the per-view loop, the iteration budget and the escalation gate.
- [`verifying-ui`](/docs/plugins/tsh-product-engineering/skills/verifying-ui): the judging standard the numeric reviewer applies.
- [`capturing-ui-evidence`](/docs/plugins/tsh-product-engineering/skills/capturing-ui-evidence): the capture contract.

For the end-to-end picture see the [UI verification workflow](/docs/workflows/ui-verification).

## Source

[`plugins/tsh-product-engineering/skills/reviewing-ui/SKILL.md`](https://github.com/TheSoftwareHouse/agentic-collections/blob/main/plugins/tsh-product-engineering/skills/reviewing-ui/SKILL.md)
