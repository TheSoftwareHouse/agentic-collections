---
title: Verifying UI
sidebar_label: verifying-ui
sidebar_position: 8
description: The judging standard for comparing implemented UI against its Figma design or Claude Design board across five categories under strict tolerances, ending in PASS, FAIL or VERIFICATION NOT RUN; it is the numeric judge's standard, and a pair passes only when the image-only judge passes too.
sources:
  - plugins/tsh-product-engineering/skills/verifying-ui/
sources_hash: "eeef440d9ec1b72782b2f5380657fdd017c36f4ffed8fffeafaf11b430eeaf71"
---

# Verifying UI

**Plugin:** [`tsh-product-engineering`](/docs/plugins/tsh-product-engineering/)  
**Invoke:** internal, no command (`user-invocable: false`). It stays model-invocable because Claude Code preloads only skills Claude can invoke, and the [`ui-reviewer`](/docs/plugins/tsh-product-engineering/agents/ui-reviewer) agent preloads it through its `skills:` field. A question about the rules a verdict follows (the tolerances, the PASS gate, the report format) also loads it.  
**Used by:** the [`ui-reviewer`](/docs/plugins/tsh-product-engineering/agents/ui-reviewer) agent. [`reviewing-ui`](/docs/plugins/tsh-product-engineering/skills/reviewing-ui) loads it when interpreting a verdict, and [`orchestrating-feature-implementation`](/docs/plugins/tsh-product-engineering/skills/orchestrating-feature-implementation) names it as the judging standard behind the final UI check.

The judging standard for comparing an implemented UI against its design, a Figma design or a Claude Design board. The design is the source of truth for every comparison: when in doubt, the design wins. To actually run a verification pass, use [`reviewing-ui`](/docs/plugins/tsh-product-engineering/skills/reviewing-ui).

There are two accepted sources of EXPECTED, one rung each: the Figma MCP, and a Claude Design board rendered locally into the pair's `expected/` directory. Everything else the standard defines (the five categories, the tolerances, the PASS gate and the report format) is independent of where EXPECTED came from. Adding a source means adding a rung to this skill, not a second copy of it. Local repository rules and project-defined visual tolerances outrank the skill.

The standard defaults to raising, not guessing. When a real, complete verification on the full artifact base cannot be run, the subagent returns a `VERIFICATION NOT RUN` blocker report to the caller, and in the main conversation the user is asked. Values are never fabricated and the verdict never rests on partial evidence.

A native iOS item is judged on different ACTUAL artifacts: a screenshot and a view hierarchy per state, from an XCUITest capture test on the iOS Simulator, plus `device.json`. The reference `native-ios-evidence.md` maps each rule that names `actual.png`, `computed-styles.json` or `a11y-snapshot.yml` onto those files; everything else holds unchanged. See [Native iOS evidence](#native-ios-evidence).

## Key Areas

| Area | Coverage |
| :-- | :-- |
| **EXPECTED source** | Figma item: only the Figma MCP: the frame is resolved from the Figma URL and the reference image is the pair's `figma-expected.png` in its pair directory, exported by the capture worker. A missing MCP, unresolvable node or missing image gives `VERIFICATION NOT RUN`. The judge never exports it itself and never opens figma.com in a browser. Claude Design item: only `expected/` (`expected.png`, `inventory.json`, `a11y-snapshot.yml`), rendered from the downloaded board by the capture worker. A missing file or an empty inventory gives `VERIFICATION NOT RUN`, and the board's HTML is never the design |
| **ACTUAL source** | Only this iteration's `actual.png`, `computed-styles.json` and `a11y-snapshot.yml`. For a Claude Design item: `actual.png`, `inventory.json`, `a11y-snapshot.yml` and `diff.json`, where `diff.json` lists the measured differences between the two inventories and every entry is confirmed against both screenshots. Missing or partial artifacts give `VERIFICATION NOT RUN` |
| **No substitutes** | Code reading, type checks, builds and test results never replace verification. The verdict comes only from EXPECTED (Figma, or the rendered board) versus captured ACTUAL |
| **Five categories, one pass** | Structure, Layout, Dimensions, Visual and Components are all completed in one pass, and every difference is reported, not just the first |
| **Measured dimensions** | Dimensions come from `computed-styles.json`, because the accessibility tree carries no CSS. Unmeasured layout is an invalid verification with confidence LOW |
| **Strict PASS gate** | No PASS while any in-scope structure, layout or dimension difference above 2px remains. Structure and layout mismatches are CRITICAL and cannot be waived as "close enough" |
| **Three verdicts only** | PASS, FAIL and `VERIFICATION NOT RUN`. No invented waiver states. A difference is excluded only by an explicit user ruling forwarded in the delegation, or by a recorded decision whose source is `user` or `register` that covers behaviour or a state the design does not draw, cited verbatim. A `recommendation` never excludes a difference, and a decision never overrides what the design draws. |
| **FAIL needs a fix** | A FAIL with an empty or placeholder-only `Recommended Fixes` is valid only when `Clarification Needed` holds an item, which the orchestrator raises with the user; otherwise it is treated as `VERIFICATION NOT RUN`. If nothing is actionable and nothing needs the user, the verdict is PASS or `VERIFICATION NOT RUN` |
| **Coverage as evidence** | A `null` entry, an `error` entry or a missing entry for an element under verification means it was never measured, so no PASS may rest on it. A measurement of the wrong element is a capture defect, not a difference |
| **Fresh evidence** | Every fix is re-verified on fresh artifacts from a new capture pass. A failing tool call is never repeated more than once |
| **One command per call** | Every Bash call runs one command with absolute paths: no `cd`, no chaining, no shell variables or subshells, because the permission check cannot read them and the command waits for the user's approval, or is refused in an unattended run (`-p`, CI). Anything that needs several steps is a bundled script |

## Categories and tolerances

The reference `verification-criteria.md` is loaded before every comparison. Categories are compared in a fixed order, Structure first, because a visually similar screen can still be structurally wrong.

| Category | Severity class | Tolerance |
| :-- | :-- | :-- |
| Structure: container hierarchy, nesting depth, grouping, element order, wrapper elements, sections present | CRITICAL | None |
| Layout: flex or grid direction, alignment, distribution, positioning, centering | CRITICAL | None |
| Dimensions: container width, card and panel boundaries, content area versus viewport, width and height constraints, spacing, gaps | CRITICAL | 1 to 2px, only for browser rendering variance |
| Visual: typography, colors, radii, shadows, backgrounds | Listed as CRITICAL in the criteria list, but not one of the CRITICAL categories the PASS gate names (Structure, Layout, Dimensions). Wrong colors or typography are severity Major | Colors and typography: exact match |
| Components: correct variants, design tokens, states | not CRITICAL | not stated as a numeric tolerance |

Severity definitions are Critical (structure or layout differences, wrong component used), Major (dimensions off by more than 2px, wrong colors or typography) and Minor (1 to 2px rendering variance, acceptable). Minor and out-of-scope differences are listed and never block PASS. The reference also defines a content and data clarification gate: when everything else is acceptable and the remaining differences are content that may plausibly vary by environment, seed data, locale or user state, the result stays FAIL, the items go under `Clarification Needed`, and they become fixes only after the user confirms. It ends with a checklist to complete before reporting PASS and the confidence levels HIGH, MEDIUM and LOW.

## Two judges, one verdict

This standard is the numeric judge's. Beside it the [`ui-visual-reviewer`](/docs/plugins/tsh-product-engineering/agents/ui-visual-reviewer) agent judges the two images alone and writes `visual.json`; neither judge sees the other's report. A pair passes only when both pass, and `merge-verdicts.mjs <iteration-dir>` merges them into `verdict.json`.

## Artifact contract

```text
specifications/<task-id>/ui-verification/<view>-<pair-id>/    Figma pair
  figma-expected.png          exported once per pair via the Figma MCP at scale 1
  iteration-<N>/
    actual.png                full-page screenshot of the running app
    computed-styles.json      measured widths, heights, paddings, margins, gaps
    a11y-snapshot.yml         accessibility snapshot: hierarchy, order, grouping
    numeric-design-review.md  this verification's report, written by the numeric judge
    visual.json, verdict.json the visual judge's report; the merge script's output
```

For a Claude Design pair the directory is `<board>/` (a dark pair: `<board>-dark/`), with `expected/` (`expected.png`, `inventory.json`, `a11y-snapshot.yml`, and `version.txt` recording the version it was rendered from) beside `iteration-<N>/` (`actual.png`, `inventory.json`, `a11y-snapshot.yml`, `diff.json`, `numeric-design-review.md`, `visual.json`, `verdict.json`).

`figma-expected.png` is never duplicated into `iteration-<N>/` and never re-exported per iteration. A Figma pair's node is a full-width frame drawn at the pair's viewport and `figma-expected.png` is that whole frame; a component-only node is a plan gap, never a pair or a crop. Evidence for another locale, language or text direction goes in a labeled sibling directory such as `ui-verification/rtl-arabic/` and is judged as its own item. When no task ID exists, the root is `specifications/<page-slug>/ui-verification/`.

## Native iOS evidence

| Artifact | Holds | Stands in for |
| :-- | :-- | :-- |
| `actual-<state>.png` | One Simulator screenshot per state, at device scale | `actual.png` |
| `hierarchy-<state>.txt` | The view hierarchy: element types, identifiers, labels, values and each element's frame in points | `a11y-snapshot.yml` for structure, and `computed-styles.json` for frames |
| `device.json` | Device, runtime, point size, scale, appearance, text size, the states captured | Viewport and locale facts |

Every state the design defines needs its own screenshot and hierarchy; a state without that pair is unmeasured and gives `VERIFICATION NOT RUN`. EXPECTED per state comes from the state map the delegation carries: the shared `figma-expected.png` for the default state and `figma-expected-<state>.png`, exported from the state's own Figma node, for every other one. A state is never judged against another state's frame; one with no node in the map or no image gives `VERIFICATION NOT RUN`. Figma frames and hierarchy frames are compared directly in points, never in screenshot pixels, with a PASS tolerance of 2 points; a device whose point width differs from the Figma frame's gives `VERIFICATION NOT RUN` asking for a matching device, unless the delegation forwards a user ruling that allows a stretch-width comparison, which the report cites. Structure, Layout and Dimensions come from the hierarchy. Visual is judged from the screenshot side by side with the design, because the hierarchy has no fonts or colours, so each visual claim is stated as seen and the category's confidence is capped at MEDIUM. Components come from both. The status bar's time, battery and carrier are not differences, and a keyboard on the screenshot that the design does not show is a capture defect. The report keeps the same skeleton, listing the per-state pair and `device.json` under `Artifact Status` and giving the project, scheme and device as the verified page.

## Report format

The reference `report-format.md` defines the report skeleton. The judge writes it to the `numeric-design-review.md` path it was given and checks it with `check-report.mjs`. Every section is always present, even for `VERIFICATION NOT RUN`, with `UNKNOWN` for values that cannot be known: the literal `## Verification Result: [PASS | FAIL | VERIFICATION NOT RUN]` heading, Component with a confidence level, Sources (including the design source: the Figma URL and node, or the Claude Design link, version and board), Artifact Directory (with a line pointing at `visual.json`, which the numeric judge never reads), Artifact Status, Differences, Clarification Needed, Blocker Resolution and Recommended Fixes.

## How it works

1. **Validate inputs** (Figma item; a Claude Design item follows its own reference): the Figma URL of the pair's full-width frame, the pinned dev server URL (for a native iOS app, the project, scheme and Simulator device), the component name, the iteration artifact directory and the `numeric-design-review.md` path to write.
2. **Ensure EXPECTED:** use the pair's `figma-expected.png` when it is present and the node is unchanged, otherwise return `VERIFICATION NOT RUN`. Extract the design specs to compare from Figma.
3. **Confirm ACTUAL:** the three capture artifacts for this iteration only, or for a native iOS app the per-state pair for every state plus `device.json`.
4. **Compare category by category** with the criteria reference.
5. **Report** in the exact skeleton, with expected and actual values for every difference, written to the `numeric-design-review.md` path and checked with `check-report.mjs`.

## Reference Loading

| Reference | Load when |
| :-- | :-- |
| `verification-criteria.md` | About to compare EXPECTED versus ACTUAL, every pass |
| `report-format.md` | Writing any verdict or blocker report |
| `native-ios-evidence.md` | The item is a screen of a native iOS app |
| `claude-design-source.md` | The item's design is a Claude Design board |

## Related skills

- [`capturing-ui-evidence`](/docs/plugins/tsh-product-engineering/skills/capturing-ui-evidence): how the ACTUAL artifacts this skill judges are collected.
- [`reviewing-ui`](/docs/plugins/tsh-product-engineering/skills/reviewing-ui): runs one verification pass end to end from the main conversation.

## Source

[`plugins/tsh-product-engineering/skills/verifying-ui/SKILL.md`](https://github.com/TheSoftwareHouse/agentic-collections/blob/main/plugins/tsh-product-engineering/skills/verifying-ui/SKILL.md)
