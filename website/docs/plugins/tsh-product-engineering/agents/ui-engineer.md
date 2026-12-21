---
title: UI Engineer
sidebar_label: ui-engineer
sidebar_position: 5
description: Implements UI components and screens from a design reference, a Figma design or a Claude Design board, studying it before writing code and verifying the rendered result against it, in a browser for a web app or in the iOS Simulator for a native iOS app.
sources:
  - plugins/tsh-product-engineering/agents/ui-engineer.md
sources_hash: "10cf851a219a36e116a5d2d2708350197c19ea3495e3c9a8f5cec711404f329f"
---

# UI Engineer

**Plugin:** [`tsh-product-engineering`](/docs/plugins/tsh-product-engineering/)  
**Mention:** `@tsh-product-engineering:ui-engineer`  
**Model:** `sonnet`  
**Tools:** no `tools` list or `disallowedTools` in the frontmatter  
**Skills preloaded:** [`discovering-technical-context`](/docs/plugins/tsh-product-engineering/skills/discovering-technical-context)

A UI-specialized implementer. It delivers UI changes that match the design reference in spacing, typography, colors, component structure and interaction states, not merely code that compiles. Use it for plan tasks that change rendered UI, especially Figma-backed or Claude Design-backed screens and components, in a web app or a native iOS app.

## Inputs it requires

The delegation must name the plan file path and task IDs, the design reference (a Figma URL or node, or a Claude Design board from the plan's screen table with the local export path) and where to see the result: the dev server URL for a web app, or the Xcode scheme and Simulator device for a native iOS app, plus, when the UI verification gate runs after the task, the UI test target, the capture test class and the state names. A React Native screen needs neither, because it is not verified in a browser or the Simulator. If an input is missing it stops and reports exactly which one. It does not guess a URL, a scheme or a device, or infer a design from existing code.

It tells the target apart in a fixed order. An app whose `package.json` depends on `react-native`, Expo included, is React Native even when the repository has the `ios/` Xcode project React Native generates. A Flutter app, with a `pubspec.yaml` and an `ios/Runner` project, is treated the same way: no stack skills, no browser or Simulator check, and design fidelity reported as not verified. An app whose `package.json` depends on `@capacitor/core` or `cordova-ios`, Ionic included, renders web UI inside an iOS shell and is verified in the browser like any web app. A native iOS screen is a SwiftUI or UIKit view written in Swift or Objective-C in an Xcode project, in an app that is none of the above; a screen drawn by Compose Multiplatform inside a Swift host is treated like a Flutter screen. Anything else rendered in a browser is a web app.

## The design-first gate

Before writing or editing any markup, layout or styling for a Figma-backed task, the agent fetches and studies the design through the Figma MCP tools available in the session. If no Figma MCP is connected, it stops and reports that the session needs the Figma MCP server enabled, or an exported reference image supplied. It never opens figma.com in a browser to scrape a design and never substitutes a guess for the reference. It studies the design through the MCP response and does not save its own copy into `specifications/**`. The only design file that belongs there is the verification gate's shared `ui-verification/figma-expected.png`, written by the capture worker.

For a Claude Design board, the agent reads the handoff spec, the states board when the export has one, and the task's boards from the downloaded export at the path the delegation names, before writing any markup, layout or styling. It never fetches the design any other way and never edits the export. It builds in the project's own stack: board HTML and inline styles are never pasted, and sizes, colours, type and spacing become the project's components, tokens and styling.

## Gaps in the design

The design decides looks. Behaviour and states it does not draw (disabled, hover, loading, error, after a click) follow the most common platform convention and are reported as decisions. The agent never invents data such as amounts, prices or copy. Before implementing, it reads the project's UI decision register index, `.claude/rules/ui-behaviour.md`, when it exists and follows it. Existing patterns in the application's code come next. A critical gap (business rule, data, money, permissions or auth, legal copy, irreversible action, or a contradiction of the plan or ticket) goes back to the orchestrator unimplemented.

## Responsibilities

1. Reads the plan's Goal, its tasks and the Technical Context, and uses the persisted context as-is.
2. Fetches the Figma design, or reads the Claude Design export, and extracts what the implementation must honor: layout, spacing, typography, design tokens, states and behavior.
4. Verifies the rendered result against the design, per component. A native iOS app follows the Simulator check below. A web app is verified in a real browser with the Playwright CLI: opens a named session, resizes the viewport to the design's breakpoint, goes to the pinned dev server URL, saves a screenshot to an explicit path, reads the image and compares spacing, typography, colors and structure against the design. Every state the design defines (hover, focus, error, empty) gets the same screenshot treatment. Accessibility snapshots, DOM assertions and click-throughs are for navigation only, and a component whose screenshot has not been examined is unverified. It also runs the task's Definition of Done commands verbatim, as scoped. When neither `playwright-cli` nor `npx playwright cli` is available it stops and reports that the machine needs `npm install -g @playwright/cli@latest`. A React Native screen does not render in the browser, so the agent skips these steps, runs the Definition of Done commands and reports design fidelity as not verified, naming the platforms and states a simulator or device run should check.
5. Fixes and re-verifies, up to 5 iterations per component. If differences remain after 5, it stops and reports each remaining gap with what it tried.
6. Updates the plan's checkboxes for its delegated scope only, and never edits Definition of Done or acceptance-criteria text.

The delegated dev server URL is pinned: the agent never switches ports, starts a different server or "corrects" it. Type checks, builds and passing tests are not UI verification.

### Verifying a native iOS screen

A native app has no dev server and no DOM, so the agent compares it on the iOS Simulator. It runs this comparison when no UI verification gate follows its task; under the gate it writes the capture test instead and leaves the comparison to the gate. With the delegated scheme and device, unchanged, it resolves the device's UDID and addresses the Simulator by it, never by `booted`. It builds with `xcodebuild`, with a long Bash timeout (up to 600000 ms), against the project or workspace the plan names, reads the application target's `.app` and bundle id from `-showBuildSettings -json`, boots the device with `xcrun simctl bootstatus -b`, installs the app and launches it with `--terminate-running-process`, and saves a screenshot with `xcrun simctl io <udid> screenshot`, which it reads and compares against the design. It captures the default state first, then every state the design defines, reached through launch arguments (relaunching for each, with the arguments after the bundle id), deep links or debug routes the project already has. It sets dark mode or a text size with `xcrun simctl ui` and resets both straight after capturing that variant. A state it cannot reach without adding code is reported as unverified, never as matched. It then runs the Definition of Done commands and fixes and re-verifies up to 5 iterations per screen.

### Working under the UI verification gate

This applies to a web app and a native iOS app, never to a React Native or Flutter screen, which the gate cannot capture. When the delegation states that the orchestrator's UI verification gate runs after the task, the agent skips browser verification, the Simulator comparison and iteration entirely. It implements from the fetched design, runs the Definition of Done commands, updates its plan checkboxes and hands back, stating in its report that verification is deferred to the gate. Its own browser comparison is not run there.

On a native iOS screen under the gate, the agent writes or extends the capture test the delegation names, in the project's UI test target. For every named state the test launches the app into that state through launch arguments, a deep link or a debug route the app already has, adding a launch argument the app reads in Debug builds when none exists, with deterministic data and never a live backend. It waits for an element that identifies the state with `waitForExistence(timeout:)`, never a sleep, with the keyboard dismissed unless the design shows it. It then attaches exactly two attachments with lifetime `.keepAlways`: a screenshot named `<state>` and a text attachment named `<state>-hierarchy` holding `app.debugDescription`. The agent gives the screen's elements accessibility identifiers, follows the UI-test conventions of [`implementing-ios`](/docs/plugins/tsh-stack-ios/skills/implementing-ios) when `tsh-stack-ios` is installed, and runs the capture test once — `xcrun simctl bootstatus <udid> -b` first, then `xcodebuild test … -only-testing:<UITestTarget>/<CaptureClass>`, with a long Bash timeout (up to 600000 ms) or in the background — reporting that it passed without judging its screenshots. A state it cannot reach without product code the task does not cover is a blocker to report, never a state to skip. When the gate sends a failing capture test back, it fixes whatever stops the state being reached, the test or the screen, and never loosens the test's check that the state was reached.

When the delegation carries a UI verification report with differences, the agent is in fix-application mode. It fixes all listed differences in one pass using the report's exact expected values, never a subset and never re-litigating the verdict. It applies the report's confidence guidance: HIGH means fix exactly as reported, MEDIUM means fix the obvious and flag the unclear, LOW means flag everything back before changing code. It reports the files changed and hands back for a fresh capture and review, and never claims the mismatch is resolved without that pass.

### Authentication and version-control safety

It never bypasses, fakes, seeds or injects authentication state. Logging in through the real sign-in flow with credentials the user provided is allowed, and credentials stay out of plans, reports and committed files. If it lacks credentials it stops and reports which login the page presents. It never runs `git clean`, `git reset`, `git stash`, `git restore` or `git checkout -- <path>`, and reports a blocker instead of discarding pre-existing changes.

## What it returns

A report with the task IDs completed, the files changed, for every design-backed task a "Decisions taken" list (what was decided, why, and the platform convention or register line used), the verification performed (Definition of Done command results plus the screenshot-versus-design comparison outcome per component, saying whether it ran in a browser or the iOS Simulator: matched, unverified states, or each remaining difference; under the gate, that verification is deferred to it, with the capture test's class, states and passing run for a native iOS screen), and any blockers with exactly what is needed to clear them, such as a missing MCP, credentials or ambiguous design intent.

## Used by

- [`orchestrating-feature-implementation`](/docs/plugins/tsh-product-engineering/skills/orchestrating-feature-implementation) routes UI tasks backed by a design to it, and sends UI findings and UI verification reports back to it as fixes. Its UI verification gate reference states that the gate runs after the task, so the agent defers rendered-result verification, and on a native iOS screen writes the capture test the gate runs.

## Source

[`plugins/tsh-product-engineering/agents/ui-engineer.md`](https://github.com/TheSoftwareHouse/agentic-collections/blob/main/plugins/tsh-product-engineering/agents/ui-engineer.md)
