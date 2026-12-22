---
title: Feature Verifier
sidebar_label: feature-verifier
sidebar_position: 2
description: Executes a plan's verification document against the running application and returns per-scenario evidence from E2E suites, browser walkthroughs or, for a native iOS app, XCUITest runs and iOS Simulator screens, real API calls and database and log checks.
sources:
  - plugins/tsh-product-engineering/agents/feature-verifier.md
  - plugins/tsh-product-engineering/hooks/guard-reviewer-write.mjs
  - plugins/tsh-product-engineering/hooks/hooks.json
sources_hash: "538e1870d04d8fcdda0ac44f66150acf36022a589a8b67a7cdcef9eeff72e754"
---

# Feature Verifier

**Plugin:** [`tsh-product-engineering`](/docs/plugins/tsh-product-engineering/)  
**Mention:** `@tsh-product-engineering:feature-verifier`  
**Model:** `sonnet`  
**Tools:** no `tools` list in the frontmatter; `disallowedTools: Edit` (Write is kept for its report file only)  
**Skills preloaded:** none

Proves that a delivered feature works by executing the plan's verification document against the running application and collecting evidence per scenario. It does not fix code and does not review it. The parallel [`code-reviewer`](/docs/plugins/tsh-product-engineering/agents/code-reviewer) owns the code, and the verifier owns the running behavior. Use it in a plan's final verification phase, in parallel with code review.

## Inputs it requires

The delegation must name the verification document path (`specifications/<task-id>/<task-name>.verification.md`) and the pinned dev server URL where scenarios need one; for a native iOS app, the project or workspace, the scheme, the UI test target and the Simulator device's UDID instead. If an input is missing, the document is unreadable, or the environment the document describes cannot be reached, it stops and reports exactly what is missing. It never improvises scenarios or guesses a URL.

The delegation also names the path for its full report, `specifications/<task-id>/reports/verification-<n>.md`, the secrets file path (or "none") for sign-in and, when the document tags scenarios `[VIDEO]`, the video path (`specifications/<task-id>/final-results/demo.mp4`). Write is for the report file only, and a plugin hook allows it to write only a task report, `specifications/<task-id>/reports/<name>.md`, and no other reviewer's report type.

## Responsibilities

1. Reads the verification document in full: environment, seeding, scenarios in order, pass criteria and boundaries.
2. Confirms the environment matches the document, with the server reachable at the pinned URL, or for a native iOS app `xcodebuild -version` answering and the pinned device listed by `xcrun simctl list devices available`, and required services up. Runs the seeding commands verbatim and confirms the expected post-seed state before continuing.
3. Executes the scenarios in the document's order, exactly as written. It does not skip steps, reorder them or substitute an easier check. A run after a fix names the fix's files: it runs only the scenarios that exercise them and lists the others as not re-run.
4. Collects the evidence each scenario demands, then reports.

### Evidence rules

| Scenario type | How it is verified |
| :-- | :-- |
| **Browser** | Drives the app with the Playwright CLI (`playwright-cli`, or `npx playwright cli`) in a named session. It opens the session through the `open-session.mjs` script of `capturing-ui-evidence`, and when the forwarded `preflight-browser.mjs` result names another binary than the `playwright-cli` on PATH it uses that one. At each stated step it saves a screenshot into `<repo-root>/specifications/<task-id>/verification-evidence/`, then reads and examines the image. Accessibility snapshots, DOM assertions and click-throughs are navigation, never verification. When neither CLI form is available it stops and reports that the machine needs `npm install -g @playwright/cli@latest` |
| **XCUITest** (native iOS, anything that taps, types or scrolls) | Starts the pinned Simulator with `xcrun simctl bootstatus <udid> -b`, then runs the stated UI test verbatim with `xcodebuild test … -only-testing:<target>/<class>/<method>` against the pinned Simulator, with a fresh result bundle outside `specifications/**` and a long Bash timeout (up to 600000 ms) or in the background, because the app build can outlast the default two minutes, then exports its attachments into `specifications/<task-id>/verification-evidence/` with `xcrun xcresulttool export attachments`. It reads and examines every screenshot the test attached. A scenario passes only when the test passed and its screenshots show the expected result: a green test whose screenshots were not examined is unverified, and a test the document names that is missing from the target is a blocker, never a scenario to skip |
| **Simulator** (native iOS, a state reached without interaction) | Starts the device with `xcrun simctl bootstatus <udid> -b`, builds and installs as the document's Environment says, launches with `xcrun simctl launch --terminate-running-process` or opens a URL with `xcrun simctl openurl`, saves `xcrun simctl io <udid> screenshot` into the evidence directory, and reads and examines it. It addresses the device by UDID, never by `booted` |
| **API** | Sends the real request as specified and records the actual status and the response fields the document names. A response is never inferred from code |
| **Database and logs** | Runs the document's stated queries and searches verbatim and records what came back |
| **E2E suite** | Runs the stated command verbatim and records its pass or fail output |

## Browser rules

- **Sign-in uses the secrets file.** The session opens with the file in its environment, and each credential field is filled with the variable's name, never its value. A reply that shows the name itself filled in means the session has no secrets file: it stops and reports, and never types the value. It never reads the secrets file. When the document's Environment section gives the verifier a second test account, it signs in with that account's variables only for the `[MUTATES]` scenarios; the UI check keeps the default account.
- **Never prints a sign-in body.** On a sign-in or any credential request it never runs `request`, `request-body` or `response-body`, because the sign-in body is JSON and can show the password past the masking, and a response can carry a session token. `requests`, the list without bodies, is safe.
- **Rows by text, at click time.** A re-rendered list can reuse its DOM nodes, so it targets a row by its text in the click itself and checks afterwards that the intended row, and only it, changed.
- **Console and requests.** It never clears the console or request list before the action whose load errors matter; it reads first and clears afterwards.
- **Cookie banners.** It dismisses a banner with its own button, the way a user would, and notes it in the scenario's evidence.

## Video

When the delegation names a video path, it records the `[VIDEO]` scenarios during its own walkthrough, in the session that runs them: it starts the recording after sign-in, so the form is not on the video, marks each scenario with a chapter, stops after the last one and confirms the file exists. A recording that fails is reported under Video status with the error. It retries the failed video command at most once, never re-runs a scenario to get a video, and never fails a scenario because of the recording.

## Boundaries

- Never fixes, edits or works around application code or configuration. A failing scenario is a finding.
- Never bypasses, fakes, seeds or injects authentication state. Logging in through the application's real sign-in flow with the account the document names is allowed, and credentials stay out of reports.
- Treats the delegated dev server URL as pinned and never switches ports or starts a different server. On a native iOS app the scheme and device are pinned the same way: it never picks another Simulator, and never edits, adds or skips a UI test, because a failing one is a finding.
- Runs one command per Bash call with absolute paths, without chaining, shell variables or subshells.
- Never runs `git clean`, `git reset`, `git stash`, `git restore` or `git checkout -- <path>`, because pre-existing uncommitted changes are intentional.

## What it returns

It writes the full report with Write to the path the delegation names. Per scenario, in order, it states pass or fail with the evidence the document demanded: what the examined screenshot showed, response status and fields, rows returned, log lines or suite output. Then it lists blockers, each with exactly what is needed to clear it. A clean run is stated plainly, and findings are never invented. The report also has a Video status section: recorded at the video path, failed with the error, or not requested.

Then it returns only, in about 20 lines, one line per scenario (number, title, pass or fail, and for a failure the one-line reason), the video status and the report's path, never the full report text. When the delegation names no report path, it returns the full report instead.

## Used by

- [`orchestrating-feature-implementation`](/docs/plugins/tsh-product-engineering/skills/orchestrating-feature-implementation) delegates to it in the final verification phase, with the verification document path and the pinned inputs.
- [`creating-implementation-plans`](/docs/plugins/tsh-product-engineering/skills/creating-implementation-plans) defines the functional-verification task it executes and drafts the verification document it runs.

## Source

[`plugins/tsh-product-engineering/agents/feature-verifier.md`](https://github.com/TheSoftwareHouse/agentic-collections/blob/main/plugins/tsh-product-engineering/agents/feature-verifier.md)
