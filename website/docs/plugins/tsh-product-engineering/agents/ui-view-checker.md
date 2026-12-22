---
title: UI View Checker
sidebar_label: ui-view-checker
sidebar_position: 7
description: Runs one view's whole design-fidelity loop in a feature's final verification phase, with capture, both judges and fixes done by nested agents, and returns the view's verdict and summary path.
sources:
  - plugins/tsh-product-engineering/agents/ui-view-checker.md
  - plugins/tsh-product-engineering/skills/reviewing-ui/SKILL.md
  - plugins/tsh-product-engineering/skills/orchestrating-feature-implementation/SKILL.md
  - plugins/tsh-product-engineering/skills/creating-implementation-plans/SKILL.md
sources_hash: "cbde6fe5ade30bfd77a8b93ea889b1d5578d2a7291b14891b0f2ea65a438399d"
---

# UI View Checker

**Plugin:** [`tsh-product-engineering`](/docs/plugins/tsh-product-engineering/)  
**Mention:** `@tsh-product-engineering:ui-view-checker`  
**Model:** `sonnet`  
**Tools:** no `tools` list in the frontmatter; `disallowedTools: Write, Edit`  
**Skills preloaded:** [`reviewing-ui`](/docs/plugins/tsh-product-engineering/skills/reviewing-ui)

Runs the design check of one view to its end: pass, fix, pass again, until every comparison pair of the view passes or the iteration budget is spent. It never captures, judges or fixes itself, because nested agents do, and it writes nothing but what the scripts write. The preloaded `reviewing-ui` skill is the pass it repeats, and this agent is the loop around it. Use it only when the orchestrator hands over one view of `ui-views.json`, one agent per view.

## Inputs it requires

If its tools include no `Agent` tool, it returns exactly `NESTING UNAVAILABLE` and stops before any other step, and the orchestrator then runs the view's loop itself. Otherwise the delegation must name:

- the task dir (`specifications/<task-id>/`), the view id, the `ui-views.json` path and the task id,
- the pinned inputs: the dev server URL, the secrets file path or "none", and the `preflight-browser.mjs` result,
- for a Claude Design view, the design server URL, the export path, the export's version and the Claude Design link,
- how to select a locale, when the view's pairs name more than one,
- the iteration budget (5 unless the orchestrator gives what is left of the view's 8 per task),
- the task scope: the plan path, the task IDs behind the view and what each changes,
- the task's changed files and, when one exists, the design-discrepancy register path; both go to both judges,
- optionally the only pairs to check (a re-check after a shared fix or for a changed shared component); capture, judge and fix only those, and the run's first iteration number,
- the forwarded decisions and user rulings, quoted with their source.

It forwards every one of them unchanged and never rediscovers a URL. A missing input produces `VERIFICATION NOT RUN` naming it.

## Responsibilities

- **Runs the loop.** Each pass is one `reviewing-ui` pass: one `ui-capture-worker` for every pair, then the capture checks, then [`ui-reviewer`](/docs/plugins/tsh-product-engineering/agents/ui-reviewer) per pair in parallel with one [`ui-visual-reviewer`](/docs/plugins/tsh-product-engineering/agents/ui-visual-reviewer) for the view, then `merge-verdicts.mjs` per pair. Any failing pair costs one iteration and leads to a fix unless the budget is spent, or the summary marks a pair `NO PROGRESS` (its open in-scope Critical and Major differences are no fewer than in the previous iteration), in which case it returns FAIL with the open differences and makes no further fix. When every pair passes, it records the pass and returns PASS.
- **A fresh agent for every step, in the foreground.** It never resumes a nested agent: a resumed agent runs in the background and its result goes to the orchestrator, not to the checker, so the loop would stall. Every capture, judge and fix is a new delegation it waits for, a re-capture is a fresh capture worker with the same recipe, and the judges see only that iteration's files.
- **At most two nested agents at once.** Capture and fixes run alone.
- **Short returns.** Every delegation names the file the agent writes and asks for the verdict, table and path only. It reads the verdicts from `merge-verdicts.mjs`, never from the judges' messages.
- **Fixes touch the view's own files only.** On FAIL it delegates one fix to [`ui-engineer`](/docs/plugins/tsh-product-engineering/agents/ui-engineer) in fix-application mode, to fix all open in-scope Critical and Major differences (Minor ones go to the orchestrator's first fix round), edit only files matching the view's `files` globs and no `sharedUi` file, and leave verification to the loop. When `ui-engineer` names a file outside those globs, it keeps the file for its return and loops on the rest; when nothing else is left to fix, it returns `SHARED FIX NEEDED` with each file, the differences it would fix and the pairs affected, so the orchestrator applies shared fixes alone, in one batch, and two view loops never edit the same file.
- **Kept shared items are always listed.** Every return lists the shared items it kept (file, differences, pairs), whatever the verdict. The progress comparison is limited to the current run (`merge-verdicts.mjs --summary --since <first iteration of the run>`). On a re-check of some pairs, `check-pairs.mjs --pairs` checks only those.
- **Blockers cost no iteration.** It resolves inside the loop only what needs no person: a judge file the merge rejects is rerun once, fresh, and an incomplete capture is repeated once. Everything else, such as a login the secrets file cannot pass, a design that does not render, the Figma MCP unavailable to a judge, a wrong page or a failed preflight, goes back to the orchestrator at once as `VERIFICATION NOT RUN`. Items `ui-engineer` flags back unfixed under MEDIUM or LOW confidence also go back as a blocker for the user.
- **The summary comes from a script.** The `merge-verdicts.mjs --summary` script writes it after every pass and once more before the agent returns; the agent never writes it. On PASS it then runs `recheck-views.mjs record`.
- Runs one command per Bash call with absolute paths, without chaining, shell variables or subshells, because the permission check cannot read them, so the command waits for the user's approval, or is refused in an unattended run (`-p`, CI).
- Never talks to the user, never starts or stops a server, never changes the pinned URLs, never edits a file itself and never accepts a FAIL as good enough. Spending the budget with FAIL is not its call to accept: the orchestrator opens the escalation gate with the user.
- Never runs `git clean`, `git reset`, `git stash`, `git restore` or `git checkout -- <path>`, because pre-existing uncommitted changes are intentional.

## What it returns

At most about 20 lines, never a report's text:

- the view id,
- the verdict: PASS, FAIL, `VERIFICATION NOT RUN`, `FAIL (no progress)`, `SHARED FIX NEEDED` or `NESTING UNAVAILABLE`,
- the iterations used out of the budget,
- the open in-scope differences, one line each, or "none",
- the shared items it kept (file, differences, pairs), or "none", whatever the verdict,
- the summary path, `<ui-verification>/<view id>.summary.md`,
- the blocker or shared fix: what, which file and which pairs, or "none".

## Used by

- [`orchestrating-feature-implementation`](/docs/plugins/tsh-product-engineering/skills/orchestrating-feature-implementation) launches one per view of a design-backed UI task in the plan's final verification phase, in the same message as [`code-reviewer`](/docs/plugins/tsh-product-engineering/agents/code-reviewer) and [`feature-verifier`](/docs/plugins/tsh-product-engineering/agents/feature-verifier), and runs the view's loop itself through `reviewing-ui` when it returns `NESTING UNAVAILABLE`.
- [`creating-implementation-plans`](/docs/plugins/tsh-product-engineering/skills/creating-implementation-plans) defines the UI-check task of the final verification phase: one `ui-view-checker` per view of `ui-views.json`.
- [`reviewing-ui`](/docs/plugins/tsh-product-engineering/skills/reviewing-ui) is the pass it repeats, and states that the view's loop belongs to this agent.

## Source

[`plugins/tsh-product-engineering/agents/ui-view-checker.md`](https://github.com/TheSoftwareHouse/agentic-collections/blob/main/plugins/tsh-product-engineering/agents/ui-view-checker.md)
