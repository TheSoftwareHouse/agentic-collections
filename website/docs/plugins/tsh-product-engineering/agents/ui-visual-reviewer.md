---
title: UI Visual Reviewer
sidebar_label: ui-visual-reviewer
sidebar_position: 8
description: The image-only second judge of a view's design check, which compares each pair's design image with the app screenshot and writes every visible difference with its pixel region to visual.json.
sources:
  - plugins/tsh-product-engineering/agents/ui-visual-reviewer.md
  - plugins/tsh-product-engineering/hooks/guard-reviewer-write.mjs
  - plugins/tsh-product-engineering/hooks/hooks.json
  - plugins/tsh-product-engineering/skills/reviewing-ui/SKILL.md
  - plugins/tsh-product-engineering/skills/orchestrating-feature-implementation/SKILL.md
  - plugins/tsh-product-engineering/skills/verifying-ui/SKILL.md
sources_hash: "d5b1f259c40c8e462a9c2b67ec541549841c2894a1a981037688c7511711d120"
---

# UI Visual Reviewer

**Plugin:** [`tsh-product-engineering`](/docs/plugins/tsh-product-engineering/)  
**Mention:** `@tsh-product-engineering:ui-visual-reviewer`  
**Model:** `haiku`  
**Tools:** no `tools` list in the frontmatter; `disallowedTools: Edit`  
**Skills preloaded:** none

The image-only judge of a view's design check. For each comparison pair it looks at two images, the design and the running app, the way a designer would, and records every visible difference with the place it sits in the app screenshot. [`ui-reviewer`](/docs/plugins/tsh-product-engineering/agents/ui-reviewer) judges the same pairs from measurements at the same time; neither judge sees the other's report, and a pair passes only when both pass. Use it only when a view's pass delegates the visual judgment, beside the numeric judge, after capture.

## Inputs it requires

The delegation must name the view id and, per pair: the pair id, the expected image path, the actual image path (`<iteration-dir>/actual.png`), the pair's viewport, theme, locale and state, its line from `check-pairs.mjs` (width and both heights) and the `visual.json` path to write. It also names the task scope, which tasks of the plan change which parts of the view, the task's changed files, the design-discrepancy register path when one exists, and the forwarded decisions and user rulings that bear on the view, quoted with their source. A missing input produces `VERIFICATION NOT RUN` for the pairs it affects, naming what is missing. A standalone pass sends `none: standalone pass, every difference is in scope` for the scope, the changed files and the register.

## Responsibilities and boundaries

- **Images only.** It reads the two images of each pair and nothing else: never the measurements, the accessibility snapshot, the numeric judge's report, the source code or the design's HTML, because a number read elsewhere would make it a copy of the other judge. The design is the source of truth for looks.
- **An image that does not show the pair's state** (a login page, an error page, a blank or cut-off screenshot, the wrong theme) is not a difference: that pair is `VERIFICATION NOT RUN`, and it says what the image shows instead. Different heights are a fact, not a finding: it reports where the content starts to diverge.
- **Five categories in one pass.** It looks at every pair through Structure, Layout, Dimensions, Visual and Components, top to bottom, and reports every difference at once, because a report with one finding when more exist wastes an iteration. A 1 to 2 px rendering difference is not a finding.
- **Every finding carries a region** `[x, y, w, h]` in `actual.png` pixels, wholly inside the image, with a small margin around the difference. For a missing element, the region is where the app should show it.
- **Severity.** Every finding is `critical` (Structure, Layout, or a wrong control or variant), `major` (a clearly visible size, spacing, colour or text style the design draws differently) or `minor` (barely visible, no design value at stake). Minor findings are listed and never fail the pair.
- **Scope.** Findings are `in-scope` by default. A finding is `out-of-scope` only when the element it sits in comes from none of the task's changed files (judged from file names and the task scope, never by reading code), or when the design-discrepancy register already holds it (reason: "known, see register"), with a `reason` naming what leaves it out. Out-of-scope findings never block the pair.
- **No invented waivers.** A difference is excluded only by an explicit user ruling forwarded in the delegation, or by a recorded decision whose source is `user` or `register` that covers behaviour or a state the design does not draw, quoted verbatim as the `reason`. A `recommendation` never excludes a difference, and a decision never overrides what the design draws.
- **One Write, checked by a script.** It writes one `visual.json` per pair to exactly the path the delegation names, and never writes anywhere else or edits a file; a plugin hook allows it to write only a `visual.json` inside an `iteration-<N>/` directory, never another reviewer's report type. It then runs `check-visual-report.mjs` from `verifying-ui` on each file, which must print `OK`. After two failed corrections it returns the problems with that pair as `VERIFICATION NOT RUN`.
- Runs one command per Bash call with absolute paths, without chaining, shell variables or subshells, because the permission check cannot read them, so the command waits for the user's approval, or is refused in an unattended run (`-p`, CI).
- Never talks to the user, never repeats a failing tool call more than once, never fixes code and never recommends a fix beyond the description.

## What it returns

Per pair, a verdict: **PASS** when there is no `in-scope` critical or major finding, **FAIL** when there is at least one, and **VERIFICATION NOT RUN** when an image is missing, unreadable or does not show the pair's state, or an input is missing. In the file, each finding has a region, a category, a severity, a one-sentence description of what the design shows and what the app shows, and its scope. To the caller it returns at most about 20 lines: the verdict per pair with the `visual.json` path and the check's `OK`, one table of the `in-scope` findings (pair, category, severity, region, description), the number of `out-of-scope` findings per pair, and each `VERIFICATION NOT RUN` pair with what the image showed or what was missing.

## Used by

- [`reviewing-ui`](/docs/plugins/tsh-product-engineering/skills/reviewing-ui) delegates the image-only judgment to it, one agent per view, beside the numeric judge in every verification pass.
- [`ui-view-checker`](/docs/plugins/tsh-product-engineering/agents/ui-view-checker) launches it in each pass of its loop, in parallel with the numeric judges.
- [`orchestrating-feature-implementation`](/docs/plugins/tsh-product-engineering/skills/orchestrating-feature-implementation) delegates it, through `reviewing-ui`, when nested agents are unavailable and the orchestrator runs a view's loop itself.
- [`verifying-ui`](/docs/plugins/tsh-product-engineering/skills/verifying-ui) names it as the judge that runs beside the numeric standard and ships the script that checks its `visual.json`.

## Source

[`plugins/tsh-product-engineering/agents/ui-visual-reviewer.md`](https://github.com/TheSoftwareHouse/agentic-collections/blob/main/plugins/tsh-product-engineering/agents/ui-visual-reviewer.md)
