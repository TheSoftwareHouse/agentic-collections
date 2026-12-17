---
title: UI Engineer
sidebar_label: ui-engineer
sidebar_position: 5
description: Implements UI components and frontend changes from a design reference, a Figma design or a Claude Design board, studying it before writing code and, for web UI, verifying the rendered result in a browser against it.
sources:
  - plugins/tsh-product-engineering/agents/ui-engineer.md
sources_hash: "45d15330ddeadf329f012c5c178746f6f2e8d49db845630749e7cea702b41d5d"
---

# UI Engineer

**Plugin:** [`tsh-product-engineering`](/docs/plugins/tsh-product-engineering/)  
**Mention:** `@tsh-product-engineering:ui-engineer`  
**Model:** `sonnet`  
**Tools:** no `tools` list or `disallowedTools` in the frontmatter  
**Skills preloaded:** [`discovering-technical-context`](/docs/plugins/tsh-product-engineering/skills/discovering-technical-context)

A UI-specialized implementer. It delivers frontend changes that match the design reference in spacing, typography, colors, component structure and interaction states, not merely code that compiles. Use it for plan tasks that change rendered UI, especially Figma-backed or Claude Design-backed screens and components.

## Inputs it requires

The delegation must name the plan file path and task IDs, the design reference (a Figma URL or node, or a Claude Design board from the plan's screen table with the local export path) and the dev server URL for verification. If an input is missing it stops and reports exactly which one. It does not guess a URL or infer a design from existing code. A React Native screen needs no dev server URL, because it is not verified in a browser.

## The design-first gate

Before writing or editing any markup, layout or styling for a Figma-backed task, the agent fetches and studies the design through the Figma MCP tools available in the session. If no Figma MCP is connected, it stops and reports that the session needs the Figma MCP server enabled, or an exported reference image supplied. It never opens figma.com in a browser to scrape a design and never substitutes a guess for the reference. It studies the design through the MCP response and does not save its own copy into `specifications/**`. The only design file that belongs there is the verification gate's shared `ui-verification/figma-expected.png`, written by the capture worker.

For a Claude Design board, the agent reads the handoff spec, the states board when the export has one, and the task's boards from the downloaded export at the path the delegation names, before writing any markup, layout or styling. It never fetches the design any other way and never edits the export. It builds in the project's own stack: board HTML and inline styles are never pasted, and sizes, colours, type and spacing become the project's components, tokens and styling.

## Gaps in the design

The design decides looks. Behaviour and states it does not draw (disabled, hover, loading, error, after a click) follow the most common platform convention and are reported as decisions. The agent never invents data such as amounts, prices or copy. Before implementing, it reads the project's UI decision register index, `.claude/rules/ui-behaviour.md`, when it exists and follows it. Existing patterns in the application's code come next. A critical gap (business rule, data, money, permissions or auth, legal copy, irreversible action, or a contradiction of the plan or ticket) goes back to the orchestrator unimplemented.

## Responsibilities

1. Reads the plan's Goal, its tasks and the Technical Context, and uses the persisted context as-is.
2. Fetches the Figma design, or reads the Claude Design export, and extracts what the implementation must honor: layout, spacing, typography, design tokens, states and behavior.
3. Implements following the project's existing component patterns. When the `tsh-stack-frontend` plugin is installed, its [`implementing-frontend`](/docs/plugins/tsh-stack-frontend/skills/implementing-frontend) and [`ensuring-accessibility`](/docs/plugins/tsh-stack-frontend/skills/ensuring-accessibility) skills carry TSH's component and accessibility patterns, and it loads them by name. When it is not installed, the project's own conventions from the plan's Technical Context govern alone. For a React Native screen it loads [`implementing-react-native`](/docs/plugins/tsh-stack-react-native/skills/implementing-react-native) and [`ensuring-react-native-accessibility`](/docs/plugins/tsh-stack-react-native/skills/ensuring-react-native-accessibility) from `tsh-stack-react-native` by name instead, never the browser skills.
4. Verifies in a real browser, per component, with the Playwright CLI: opens a named session, resizes the viewport to the design's breakpoint, goes to the pinned dev server URL, saves a screenshot to an explicit path, reads the image and compares spacing, typography, colors and structure against the design. Every state the design defines (hover, focus, error, empty) gets the same screenshot treatment. Accessibility snapshots, DOM assertions and click-throughs are for navigation only, and a component whose screenshot has not been examined is unverified. It also runs the task's Definition of Done commands verbatim, as scoped. When neither `playwright-cli` nor `npx playwright cli` is available it stops and reports that the machine needs `npm install -g @playwright/cli@latest`. A React Native screen does not render in the browser, so the agent skips these steps, runs the Definition of Done commands and reports design fidelity as not verified, naming the platforms and states a simulator or device run should check.
5. Fixes and re-verifies, up to 5 iterations per component. If differences remain after 5, it stops and reports each remaining gap with what it tried.
6. Updates the plan's checkboxes for its delegated scope only, and never edits Definition of Done or acceptance-criteria text.

The delegated dev server URL is pinned: the agent never switches ports, starts a different server or "corrects" it. Type checks, builds and passing tests are not UI verification.

### Working under the UI verification gate

When the delegation states that the orchestrator's UI verification gate runs after the task (never for a React Native screen, which the gate cannot capture), the agent skips browser verification and iteration entirely. It implements from the fetched design, runs the Definition of Done commands, updates its plan checkboxes and hands back, stating in its report that verification is deferred to the gate. Its own browser comparison is not run there.

When the delegation carries a UI verification report with differences, the agent is in fix-application mode. It fixes all listed differences in one pass using the report's exact expected values, never a subset and never re-litigating the verdict. It applies the report's confidence guidance: HIGH means fix exactly as reported, MEDIUM means fix the obvious and flag the unclear, LOW means flag everything back before changing code. It reports the files changed and hands back for a fresh capture and review, and never claims the mismatch is resolved without that pass.

### Authentication and version-control safety

It never bypasses, fakes, seeds or injects authentication state. Logging in through the real sign-in flow with credentials the user provided is allowed, and credentials stay out of plans, reports and committed files. If it lacks credentials it stops and reports which login the page presents. It never runs `git clean`, `git reset`, `git stash`, `git restore` or `git checkout -- <path>`, and reports a blocker instead of discarding pre-existing changes.

## What it returns

A report with the task IDs completed, the files changed, for every design-backed task a "Decisions taken" list (what was decided, why, and the platform convention or register line used), the verification performed (Definition of Done command results plus the browser-versus-design comparison outcome per component, matched or each remaining difference), and any blockers with exactly what is needed to clear them, such as a missing MCP, credentials or ambiguous design intent.

## Used by

- [`orchestrating-feature-implementation`](/docs/plugins/tsh-product-engineering/skills/orchestrating-feature-implementation) routes UI tasks backed by a design to it, and sends UI findings and UI verification reports back to it as fixes. Its UI verification gate reference states that the gate runs after the task, so the agent defers rendered-result verification.

## Source

[`plugins/tsh-product-engineering/agents/ui-engineer.md`](https://github.com/TheSoftwareHouse/agentic-collections/blob/main/plugins/tsh-product-engineering/agents/ui-engineer.md)
