# The verification document

Use this reference when drafting the final verification phase's functional half. The
document lives next to the plan at
`specifications/<task-id>/<task-name>.verification.md` and is executed by the
`feature-verifier` subagent, which has no conversation history — everything it needs
must be in the file.

## Authoring rules

- **Draft it at planning time, with the user.** Propose the candidate checks —
  browser walkthrough, API calls, database state, log checks, data seeding — and ask
  which to include, before implementation starts. The user's answer decides the
  document's scope; do not add scenarios they declined.
- **One scenario per user-observable acceptance criterion**, roughly. The plan's
  Acceptance Criteria section is the raw material; a criterion nobody can observe
  from outside the code belongs to the code review, not here.
- **Commands verbatim from the plan's Technical Context.** Never assume the stack,
  the ports, or the package manager.
- **A committed E2E suite is scenario zero.** The code-review delegation excludes
  E2E, so this document is the one place the suite runs.
- **Native iOS: interactions are UI tests the plan writes.** `xcrun simctl` can
  launch the app into a state and screenshot it, but cannot tap, type or scroll. Every
  scenario that needs interaction becomes an `[XCUITEST]` scenario, and the plan gets
  a task, before the final phase, that writes those tests in the project's UI test
  target: one test per scenario, attaching a screenshot (`.keepAlways`) at every step
  the scenario checks, with deterministic data reached through launch arguments.
  Its Definition of Done runs them. A scenario with no interaction stays a
  `[SIMULATOR]` scenario.
- **No credential values, ever.** Name where credentials come from; never write them
  into the document, the plan, or a report.

## Building blocks

### Header

Plan path, ticket ID, and the app (or apps) under verification. Anyone opening the
file cold can trace what it verifies.

### Environment

What must be running before any scenario starts: the pinned dev server URL, the
verbatim start or attach commands, required containers and services, and where
credentials come from — the secrets file and its variable names, which the verifier
fills by name, or a secrets manager entry; never values.
The verifier treats the URL as pinned: it never switches ports or starts a
different server.

For a native iOS app, the Environment names instead: the project or workspace path,
the scheme, the UI test target, the Simulator device by name, runtime and UDID, the
verbatim build-and-install commands, and the app's bundle id. The device and scheme
are pinned like the URL.

### Seeding *(optional)*

Verbatim commands that put the database or fixtures into the state the scenarios
assume, plus the expected post-seed state so the verifier can confirm the seed took.
Include only when scenarios need data that a fresh environment lacks.

### Scenarios

Numbered, executed in order. Each carries a tag, preconditions, exact steps, the
expected observable result, and the evidence the report must contain:

| Tag | Steps state | Evidence required |
| --- | --- | --- |
| `[E2E]` | The suite command, verbatim | The command's pass/fail output |
| `[BROWSER]` | URLs to visit, elements to interact with, states to reach | A screenshot per step that is **examined** — accessibility snapshots and click-throughs are navigation, not verification |
| `[API]` | Request method, path, headers, body | A real request's recorded status and the response fields that prove the behavior |
| `[DB]` | The exact query to run | The rows returned, compared to the expected state |
| `[LOGS]` | The container/service and the log pattern to search | The matching log lines |
| `[XCUITEST]` | The test to run, as `<target>/<class>/<method>`, and what each attached screenshot must show | The test result plus every attached screenshot, **examined** |
| `[SIMULATOR]` | The launch arguments or deep link that reach the state | A `simctl` screenshot, **examined** |

A scenario may mix tags — seed data `[DB]`, trigger the feature `[API]`, then confirm
the UI shows it `[BROWSER]` — as long as each step names its evidence.

Two more tags mark a scenario rather than a kind of evidence:

| Tag | Put it on | What it does |
| --- | --- | --- |
| `[VIDEO]` | The main-path `[BROWSER]` scenario — one per plan by default; more only when the main path spans several scenarios | The verifier records it, after sign-in, into the task's demo video (`final-results/demo.mp4`) for the pull request. A failed recording is reported and never fails the scenario. |
| `[MUTATES: <view-id>, …]` | A `[BROWSER]` or `[API]` scenario that changes data a designed view shows (adds to a cart, deletes a row); it names those views' ids from `ui-views.json` | Tells the orchestrator which views the UI check could capture mid-change, since it runs beside the verifier. |

**When a `[MUTATES]` scenario changes data a view's pair depends on**, the UI check
and the verifier would race on the same account. When the project already has a
second test account, the verifier signs in with it and the UI check keeps the default
account. Otherwise ask in the plan's one question round: give a second test account
(its variables in the secrets file, for the verifier), or choose
capture-before-verifier — the verifier starts once the UI check of every view the
scenario names has finished, a longer wait than a second account. With no user to
ask, capture-before-verifier. Record the answer, and the second account's variable
names, in the Environment section.

### Pass criteria and report shape

One line per scenario stating what "pass" means, and the report the verifier returns:
per-scenario pass/fail with the evidence above, then blockers. A clean run is stated
plainly.

### Boundaries

Standing rules for the verifier, restated so the document is self-contained: never
fix code, never bypass or fake authentication, never switch servers or ports, stop
and report on a missing precondition instead of improvising one.

## Worked example

For the CSV-export plan in [the plan example](./plan-example.md):

```markdown
# CSV export — Verification

Plan: specifications/PROJ-482/csv-export.plan.md · Ticket: PROJ-482
App: reports web app + API (single dev server)

## Environment

- Dev server: http://localhost:3000 (pinned) — start: `pnpm dev`
- Postgres via `docker compose up -d db`
- Login: test account from `.env.local` (see README) — never recorded in reports

## Seeding

- `pnpm db:seed -- --fixture reports-mixed` — expect 25 reports, 8 with status=open

## Scenarios

### 0. [E2E] Committed suite

- Run `pnpm test:e2e` — expect all specs green.

### 1. [API] Filtered export matches the filter

- `GET /reports/export?status=open` with the session cookie.
- Expect: 200, `content-type: text/csv`, 8 data rows, header row first.
- Evidence: status, headers, and row count from the real response.

### 2. [BROWSER] [VIDEO] Export button downloads the filtered list

- Visit `/reports`, apply filter status=open, click **Export**.
- Expect: a download of `reports-<date>.csv`; the button reflects the active filter.
- Evidence: examined screenshot of the filtered list with the button, plus the
  download confirmation.

### 3. [API] Empty result is a header-only CSV

- `GET /reports/export?status=archived` (fixture has none).
- Expect: 200 with exactly one header row — not an error.

## Pass criteria

All scenarios pass. Report per scenario with evidence; blockers verbatim.

## Boundaries

Never fix code. Never bypass login — use the test account. Server URL is pinned.
```

A native iOS feature uses the same shape. Its Environment and two scenarios, with the
pinned device's real UDID written out wherever `<udid>` stands:

```markdown
## Environment

- Project: `Orders.xcodeproj` · scheme `Orders` · UI test target `OrdersUITests`
- Device: iPhone 17 Pro, iOS 26.2, UDID <udid> (pinned)
- Start the device: `xcrun simctl bootstatus <udid> -b`
- Build: `xcodebuild -project Orders.xcodeproj -scheme Orders -destination 'platform=iOS Simulator,id=<udid>' build`
- Install: `xcrun simctl install <udid> ~/Library/Developer/Xcode/DerivedData/Orders-bqzmhxgfwlkcdvaeyjtpnsuroqiw/Build/Products/Debug-iphonesimulator/Orders.app`
  — the path is `TARGET_BUILD_DIR`/`WRAPPER_NAME` from the same command with
  `-showBuildSettings -json` in place of `build`, resolved before it is written here
- Bundle id: `com.example.orders`

## Scenarios

### 1. [SIMULATOR] Empty state

- `xcrun simctl launch --terminate-running-process <udid> com.example.orders -OrdersEmpty`
- Expect: "No orders yet" and the add field, no list.

### 2. [XCUITEST] Adding an order from the empty state

- Run `OrdersUITests/OrdersFlowTests/testAddOrderFromEmptyState`.
- Expect: the test passes; screenshot `02-added` shows "Coffee beans" as the only row.
```
