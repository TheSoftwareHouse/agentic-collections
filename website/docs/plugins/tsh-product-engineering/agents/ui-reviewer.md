---
title: UI Reviewer
sidebar_label: ui-reviewer
sidebar_position: 6
description: Judges implemented UI against its Figma design or its Claude Design board from live capture artifacts, writes its full report to the path it is given and returns PASS, FAIL or VERIFICATION NOT RUN with the difference table and the report path.
sources:
  - plugins/tsh-product-engineering/agents/ui-reviewer.md
  - plugins/tsh-product-engineering/agents/ui-view-checker.md
  - plugins/tsh-product-engineering/agents/ui-visual-reviewer.md
  - plugins/tsh-product-engineering/hooks/guard-reviewer-write.mjs
  - plugins/tsh-product-engineering/hooks/hooks.json
  - plugins/tsh-product-engineering/skills/reviewing-ui/SKILL.md
  - plugins/tsh-product-engineering/skills/orchestrating-feature-implementation/SKILL.md
  - plugins/tsh-product-engineering/skills/verifying-ui/SKILL.md
sources_hash: "c6203ab0357166dc544bafc1f231dc10e16dd03c0f6072b8018323e5c4d2c7fc"
---

# UI Reviewer

**Plugin:** [`tsh-product-engineering`](/docs/plugins/tsh-product-engineering/)  
**Mention:** `@tsh-product-engineering:ui-reviewer`  
**Model:** `sonnet`  
**Tools:** no `tools` list in the frontmatter; `disallowedTools: Edit` (Write is kept for its report file only)  
**Skills preloaded:** [`verifying-ui`](/docs/plugins/tsh-product-engineering/skills/verifying-ui)

The numeric design judge of the UI verification loop. It performs read-only verification comparing implemented UI against Figma designs or Claude Design boards and reports the differences. It never fixes code. It produces structured comparison reports so the implementation agent can fix issues. Each invocation is one independent pass on fresh artifacts, including re-verification after fixes. [`ui-visual-reviewer`](/docs/plugins/tsh-product-engineering/agents/ui-visual-reviewer) runs beside it on the same pair from the two images alone; neither sees the other's report, and the pair's verdict is merged from both. The preloaded `verifying-ui` skill is its judging standard. Use it after [`ui-capture-worker`](/docs/plugins/tsh-product-engineering/agents/ui-capture-worker) has produced the iteration artifacts, never before.

## Inputs it requires

The delegation lists, per pair, what follows, and a pair is judged on its own artifacts. It must name, for a Figma item, the Figma URL of the pair's frame, a full-width frame drawn at the pair's viewport and never a component-only node, which the plan records as a gap, or, for a Claude Design item, the board name, the board's `expected/` directory, the Claude Design link and the export version (both go into the report's `Design source`; the version is the one `expected/version.txt` must match). For both, it names the recorded decisions that bear on the item, quoted with their source (`register`, `code: <file>`, `user` or `recommendation — reported`; only `user` and `register` can exclude a difference). It also names the user-confirmed full dev server URL (context only, since it never navigates to it), the component or section name, and the exact iteration artifact directory containing this pass's `actual.png`, `computed-styles.json` and `a11y-snapshot.yml` (Claude Design item: `actual.png`, `inventory.json`, `a11y-snapshot.yml` and `diff.json` in the board's `iteration-<N>/` directory), the expected image path (`<pair-dir>/figma-expected.png` or `<pair-dir>/expected/expected.png`), the source (Figma or Claude Design) and the `numeric-design-review.md` path to write (`<iteration-dir>/numeric-design-review.md`), the task's changed files, and the design-discrepancy register path when one exists; a standalone pass sends `none: standalone pass, every difference is in scope` for both. Missing input produces a `VERIFICATION NOT RUN` report naming exactly what is missing.

For a native iOS app the delegation names the project, scheme and Simulator device in place of the dev server URL, plus the state map naming each state's Figma node and any user ruling on device width, and the iteration directory holds `actual-<state>.png` and `hierarchy-<state>.txt` per state plus `device.json`. The reviewer judges it by the native iOS evidence reference of `verifying-ui`: frames in points from the hierarchy stand in for `computed-styles.json`, and the hierarchy for `a11y-snapshot.yml`.

## Sources of truth

- **Claude Design item: EXPECTED comes only from the board's `expected/` directory** (`expected.png`, `inventory.json`, `a11y-snapshot.yml`), rendered by the capture worker and judged by the Claude Design reference of `verifying-ui`. A missing or stale `expected/` produces `VERIFICATION NOT RUN` requesting the render. The reviewer never renders it and never judges from the board's HTML or from memory.
- **Figma item: EXPECTED comes only from the Figma MCP.** It resolves the `fileKey` and `nodeId` from the supplied URL, reads the pair's `figma-expected.png` in its pair directory, never the root, and extracts the design specs to compare: hierarchy, layout, spacing, frame width, typography, colors, radii, variants and states. The capture worker owns that export. If it is missing or the node changed, the reviewer returns `VERIFICATION NOT RUN` requesting it rather than exporting it itself. It never opens figma.com in a browser, never accepts a browser, login or error screenshot as the reference, and never judges against memory or source code.
- **ACTUAL comes only from the caller-provided capture artifacts** for this iteration. Artifacts missing, stale or incomplete produce `VERIFICATION NOT RUN`, instructing the caller to rerun `ui-capture-worker` for the same pinned URL. Reading source code may clarify context but never produces a verdict.

## Responsibilities and boundaries

- Stays read-only. Its one Write is the full report, to the `numeric-design-review.md` path the delegation names, never any other file; `Edit` is not available to it, and a plugin hook allows it to write only a `numeric-design-review.md` inside an `iteration-<N>/` directory, never another reviewer's report type.
- Runs one command per Bash call with absolute paths, without chaining, shell variables or subshells, because the permission check cannot read them, so the command waits for the user's approval, or is refused in an unattended run (`-p`, CI).
- Never owns user interaction. Every blocker is returned as a `VERIFICATION NOT RUN` report to the caller.
- Never repeats a failing tool call more than once. After a second failure it returns a blocker report.
- Rates every difference `Critical`, `Major` or `Minor`. FAIL needs at least one in-scope Critical or Major row (or `Clarification Needed`); Minor rows never fail an item and stay out of `Recommended Fixes`. Given the task's changed files, it adds a `Scope` column: a difference in an element whose source is in none of them is `out-of-scope` and never fixed, and one the register already holds is `out-of-scope` as "known, see register".
- Completes all five categories (Structure, Layout, Dimensions, Visual, Components) in one pass and reports every difference.
- Backs every dimension claim with a measured value from `computed-styles.json` and every structure claim with `a11y-snapshot.yml`, because the accessibility tree has no CSS. On a native iOS item both come from that state's hierarchy, as frames in points. For a Claude Design item the measured values are `inventory.json` and `diff.json`, and every `diff.json` entry is confirmed against both screenshots.
- Never reports PASS while any structure, layout or above-2px dimension difference remains.
- Never returns FAIL with an empty `Recommended Fixes` unless `Clarification Needed` holds an item, which the orchestrator raises with the user; otherwise that FAIL is treated as `VERIFICATION NOT RUN`. Nothing actionable and nothing to ask means PASS or `VERIFICATION NOT RUN`.
- Treats a measurement of a different element than its label claims as a capture defect, and an entry that is `null` or carries an `error` as an unmeasured element. Both produce `VERIFICATION NOT RUN`, with the entries named. A `null` optional field inside an otherwise measured entry is not that case.
- Follows the `verifying-ui` report skeleton exactly, including the literal `## Verification Result: <verdict>` heading and the `Blocker Resolution` section.
- Never invents waiver states. It excludes a difference only by an explicit user ruling forwarded in the delegation, or by a recorded decision whose source is `user` or `register` that covers behaviour or a state the design does not draw, cited verbatim in the report. A `recommendation` never excludes a difference, and a decision never overrides what the design draws: the design decides looks.
- Judges from measured values as recorded and does not reconstruct dimensions arithmetically, even when the caller suggests the math.
- Applies the content and data clarification gate only when everything else is acceptable, keeping the result FAIL with those items under `Clarification Needed`.
- Never lets a pixel-diff signal overrule the multimodal comparison plus computed-style review.

## What it returns

It writes the full report to the `numeric-design-review.md` path the delegation names, exactly as the `verifying-ui` report format defines it, with every section present and in order, even for `VERIFICATION NOT RUN`, and `UNKNOWN` for values that cannot be known, with the reason. It then runs the `check-report.mjs` script of `verifying-ui` on the file and fixes the report until it passes. To the caller it returns only the verdict (the literal `## Verification Result: <verdict>` line), the Differences table and the report path, never the full report text. The design, the Figma node or the Claude Design board, is the source of truth for every comparison: when in doubt, the design wins.

## Used by

- [`ui-view-checker`](/docs/plugins/tsh-product-engineering/agents/ui-view-checker) delegates the numeric judgment of each pair of its view to it, one fresh judge per pair per pass, in parallel with `ui-visual-reviewer`.
- [`reviewing-ui`](/docs/plugins/tsh-product-engineering/skills/reviewing-ui) delegates the numeric judgment of each pair to it in every verification pass.
- [`orchestrating-feature-implementation`](/docs/plugins/tsh-product-engineering/skills/orchestrating-feature-implementation) delegates it, through `reviewing-ui`, when nested agents are unavailable and the orchestrator runs a view's loop itself.

## Source

[`plugins/tsh-product-engineering/agents/ui-reviewer.md`](https://github.com/TheSoftwareHouse/agentic-collections/blob/main/plugins/tsh-product-engineering/agents/ui-reviewer.md)
