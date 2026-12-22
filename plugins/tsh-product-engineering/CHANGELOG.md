# Changelog

All notable changes to `tsh-product-engineering` are documented here. The format
follows [Keep a Changelog 1.1.0](https://keepachangelog.com/en/1.1.0/) and the
versions are the `version` field in
[`.claude-plugin/plugin.json`](.claude-plugin/plugin.json).

**One deliberate deviation: there is no `[Unreleased]` section.** The marketplace
serves plugins straight from `main`, so merging *is* releasing — an entry parked
under `[Unreleased]` would be false the moment it was pushed.

Teammates receive these updates by running `/plugin update` — a change to this file
alone reaches nobody.

## [0.16.0] - 2026-12-22

### Changed

- **Final-phase fixes run in rounds, at most two.** Every finding of the full pass is
  fixed in one round, then re-checked once; a second round takes only the blockers,
  majors and failed scenarios that re-check raises, and everything still open goes to
  the close report. Before, each fix triggered its own re-review and re-verification,
  which kept finding smaller issues, so the final phase could go round without end.
- **Minor design differences are fixed in the first fix round** instead of waiting for
  you at close; they still never block a pass. A view has 8 check iterations in the
  whole task before the escalation gate — 5 for its first check, the rest for
  re-checks — where before every re-check started a fresh budget of 5.
- **Design fidelity is checked once per view, at the end of the task.** A design-backed
  UI task no longer runs a capture-and-review loop after every task. In the final
  verification phase each view gets its own `ui-view-checker`, launched in the same
  message as `code-reviewer` and `feature-verifier`; it runs the view's capture, judging
  and fixes itself and returns one short result. When nested agents are unavailable, the
  orchestrator runs that view's loop through `reviewing-ui` instead.
- **Two judges per pair.** `ui-reviewer` judges the measurements and the new
  `ui-visual-reviewer` judges only the images, in parallel. A pair passes only when both
  pass; a script merges the two verdicts. The image-only judge runs on Haiku, chosen by
  a measurement on seeded defects.
- **A passed view is checked again only when its own files change.** After a fix, a
  script names those views from git's hashes of the files each view depends on, and the
  fix's files get a scoped code review and a scoped feature verification instead of a
  second full pass.
- **A changed shared component or global style is checked once per width, at one
  place**, not in every view that uses it. The close report lists every view it appears
  in, the ones checked automatically, and asks you to check the rest in manual testing
  and human review.
- **Shared fixes run in one batch, at most one round per task.** View checkers never
  edit a shared file; one `ui-engineer` applies every shared fix after they finish. A
  file the task did not change is never fixed, only reported.
- **Every loop stops when an iteration makes no progress**, with the open differences
  reported, instead of spending the remaining budget.
- **Differences in what the task did not build are reported as actions, never fixed in
  the loop.** Only differences in elements the task created or changed can fail a view.
- **Minor differences no longer block a pass.** They are listed in the summary; only
  Critical and Major ones in the task's own work fail a view.
- **`feature-verifier` runs in parallel with the view checks**, never deferred behind
  them (unless data isolation requires it), and after a fix re-runs only the scenarios
  that the fix's files touch.
- **Every reviewer writes its full report to a file** under `specifications/<task-id>/`
  and returns only the verdict, the difference table and the path. A plugin hook allows
  a reviewer's Write only to its report paths. The numeric judge's report is now
  `numeric-design-review.md` (was `report.md`): Claude Code can refuse a subagent's
  Write of a Markdown file named `report…`, `summary…`, `findings…` or `analysis…`.
- **Plans always sit at `specifications/<task-id>/` from the repository root,** even
  where the project has its own plan folder: the report guard accepts reviewers'
  reports nowhere else. It resolves paths from the directory the session runs in, so
  start the session at the repository root.
- **Each step of a view's check is a fresh agent.** The view checker never resumes a
  capture worker or a judge: in a headless run a resumed nested agent reports to the
  orchestrator, not to its checker, and the check stalls.
- **Sign-in during capture uses a secrets file.** The browser session opens with the
  file in its environment and each field is filled by the variable's name, so no
  credential value is typed, read back or printed. A secrets file git tracks is refused,
  and no agent may print the sign-in request's body, which would show the password. The
  saved sign-in state is deleted when the task closes, by one script,
  `cleanup-task.mjs`, which also removes `ui-engineer`'s self-check screenshots.
- **A Figma pair is a full-width frame at the pair's viewport.** A Figma link to a single
  component is recorded in the plan as a gap, to be resolved with the frame that holds it.
- **`playwright-cli` 0.1.26 or newer is required.** Before the first browser delegation,
  a preflight script checks the version, each command the flow uses, the masked sign-in
  and a short recording, and any failure reaches you before an agent starts.
- **A native iOS screen keeps the path 0.15.0 gave it**: checked right after its task, on
  the Simulator, by `ui-reviewer` alone. That path now has its own files, for the
  orchestrator and for `ui-engineer`, so a web task never loads them. Two shared rules reach it: the reviewer writes its own report, and
  Minor differences are listed without failing the screen.

### Added

- **A design-discrepancy register**, `specifications/design-discrepancies.md`. At close
  you choose which out-of-scope differences and unfixed shared items to record; later
  tasks report those as "known, see register" instead of as new findings.
- **`final-results/` for the pull request:** design, implementation and side-by-side
  images for every pair, the demo video the verifier records (AV1, which some players
  cannot decode), and one `summary.md`. The
  views you accept without a pass, and screens the check cannot capture (React Native,
  Flutter, Compose Multiplatform), go in when named in
  `--include-unresolved <view-id>,…`, listed as unresolved; any other unpassed pair stops
  the build.
- Behavioural evals `visual-judge-region` and `ui-check-in-final-phase`.

## [0.15.0] - 2026-12-21

### Added

- **A Figma-backed screen in a native iOS app is built with iOS conventions and
  verified like a web page.** `ui-engineer` used to load only the web or React Native
  stack skills and verify in a browser, so a SwiftUI screen got no iOS conventions and a
  check it could not pass. It now loads `tsh-stack-ios`'s `implementing-ios` when that
  plugin is installed and adds a capture test for the screen to the project's UI test
  target. The UI verification gate runs that test on the iOS Simulator:
  `ui-capture-worker` exports a screenshot and a view hierarchy per state the design
  defines, and `ui-reviewer` judges them against Figma, comparing frames in points
  and judging colours and typography from the screenshot. The loop, the 5-iteration
  budget and the escalation gate are the web's. The delegations name the project,
  scheme, UI test target and Simulator device in place of a dev server URL, and the
  Figma node of each state, so an empty or error state is judged against its own
  frame. When no Simulator matches the Figma frame's width, you choose a device that
  does or rule that a stretch-width comparison is acceptable. Without
  the gate, `ui-engineer` still compares its own Simulator screenshots through
  `xcrun simctl`.
- **`feature-verifier` verifies a native iOS app.** A scenario that taps, types or
  scrolls runs as a UI test an earlier task of the plan wrote, and passes only when
  the test passes and the screenshots it attached show the expected result; a state
  reached without interaction is launched and screenshotted through `xcrun simctl`.
  `creating-implementation-plans` adds `[XCUITEST]` and `[SIMULATOR]` scenarios to
  the verification document and an iOS Environment block, and asks for the task that
  writes those UI tests.
- **A React Native app is never taken for a native iOS one**, even with the `ios/`
  Xcode project React Native generates: a `package.json` that depends on
  `react-native` keeps it on the React Native path 0.12.4 added. A Flutter app is
  closed the same way, as is a screen drawn by Compose Multiplatform, and a Capacitor,
  Ionic or Cordova app is verified as the web UI it is.
- **A native iOS screen whose plan names only a Claude Design board is not judged
  against it.** The Claude Design path measures the app's DOM, which a native screen
  does not have: the gate asks for the Figma frame and, with none, closes the item as
  VERIFICATION NOT RUN so you check those screens by hand. Planning already asks for
  Figma, not a board, when a UI task on a native iOS screen has no design link.

### Fixed

- **A feature request loads `orchestrating-feature-implementation` before the
  codebase is explored.** The description said to load it "before the first file is
  edited", so on a feature request Claude often spent its first turn searching the
  repository without loading any skill, and once loaded the stack skill instead of the
  orchestrator. It now says to load it before exploring the codebase when the change
  clearly spans layers or files. Measured on Sonnet with the routing cases:
  `frontend-feature-orchestrated` went from 5 of 6 (Claude Code 2.1.335) to 12 of 12
  and leaves quarantine, and `ios-feature-orchestrated`, alongside `tsh-stack-ios`,
  from 8 of 12 (2.1.323) to 12 of 12; both "after" figures on 2.1.348.
  A one-file UI change, `one-file-ui-neither-orchestration-nor-plan`, still keeps the
  orchestrator out, 6 of 6; an unconditional "load it first" took it to 2 of 6.
  Re-measured on 2.1.353 with the descriptions merged with 0.14.0's Claude Design
  wording: both cases 12 of 12 again, and a single component built from Figma
  (`figma-component-not-orchestrated`) still stays out of the orchestrator, 6 of 6.

## [0.14.0] - 2026-12-17

### Added

- **Give a Claude Design board instead of a Figma link.** The plan records the board's
  local export; the board is rendered locally and measured against the running app with
  the same script at the same width, so the reviewer reads measured differences: text,
  controls, images by their box and alt text, and cards and other containers that paint
  a background, border or shadow or space their children with a gap. Image pixels and
  inline SVG icons are judged on the screenshots. Both sources share the UI verification
  gate. New deterministic scripts check the capture evidence and the reviewer's report
  for Figma and Claude Design alike; the gate and a standalone `/reviewing-ui` pass run
  them.
- **The plan reads the design and lists its gaps.** Each gap is answered in order: the
  project's UI decision register, then how the application already does it, and only a
  critical one (business rule, data, money, permissions, legal copy, irreversible
  action, a contradiction of the ticket) is asked. Every other gap gets a
  recommendation that is built and reported.
- **"Decisions taken without you" at the end of a task.** It lists each recommendation
  the implementers applied; you keep or change each one.
- **A UI decision register.** `.claude/rules/ui-behaviour.md` is the index; the details
  live in `docs/ui-decisions/`. Planning and `ui-engineer` read it before deciding.
- **A UI task with no design link asks once**: Figma, Claude Design, or no design. With
  no design the regular implementer builds it and the gate does not run.
- The downloaded Claude Design copy sits in `.claude-design/`, is never committed (a
  `.gitignore` of `*` inside the folder keeps it out of every clone), and is removed
  when the task closes. A local export folder is imported as such a copy, and the
  original is never changed or deleted.

### Fixed

- A request to build several screens from a Figma link or a Claude Design export now
  loads `orchestrating-feature-implementation` first, before any design file is read or
  fetched. A single
  component built from a design does not load it.
- The reference-only Figma prefetch no longer contradicts the capture worker's "no URL
  is a blocker" rule: a run that only exports the design reference needs no app URL.
- The documented command for `computed-styles.json` wrote a JSON-encoded string instead
  of JSON; it now writes an object or an array.
- The `.env` sign-in during UI capture no longer prints the typed values or leaves them
  in playwright-cli's snapshot files.

## [0.13.0] - 2026-12-17

### Fixed

- **`ui-reviewer` now preloads `verifying-ui`, its judging standard.** From 0.8.1 the
  skill carried `disable-model-invocation: true`, and Claude Code never preloads such a
  skill into an agent. The reviewer judged with only what its own prompt repeats, and
  its reports usually lacked the per-artifact status and artifact directory that `reviewing-ui`
  requires; it counts such a report as invalid, reruns the review once, and then stops
  the pass as `VERIFICATION NOT RUN`. With the flag gone the reviewer starts with the
  standard, reads its tolerance table and report skeleton, and writes those sections.
  Its verdicts on the same evidence did not change in testing: its prompt already holds
  the rules that decide them.

### Changed

- **A question about the rules a UI verdict follows now loads `verifying-ui`:** the
  tolerances, the PASS gate, the report format. The skill stays out of the `/` menu,
  and a request to check a page against its design still routes to `reviewing-ui`.

## [0.12.4] - 2026-12-10

### Fixed

- **A React Native screen in a planned feature no longer gets web guidance or a
  browser check.** `ui-engineer` loaded `implementing-frontend` and verified in a
  browser, so a Figma-backed React Native task was built to web conventions and its
  design check could not run. It now loads `implementing-react-native` and
  `ensuring-react-native-accessibility` by name when `tsh-stack-react-native` is
  installed, needs no dev server URL for such a screen, and reports its design
  fidelity as not verified, naming the platforms and states to check on a simulator.
  The UI verification gate, whose capture drives a browser, closes such a screen as
  `VERIFICATION NOT RUN` once the user acknowledges it instead of capturing it. It
  counts as React Native any app whose `package.json` depends on `react-native`, Expo
  included, even when the app also builds for the web.

## [0.12.3] - 2026-12-09

### Fixed

- **A question about which of two conflicting conventions a repository follows now
  loads `discovering-technical-context` before Claude searches the code.** Asked
  whether a new endpoint should copy the orders module's error shape or the payments
  module's, Claude sometimes searched the modules and never loaded the skill: 5 of 6
  runs locally, and it failed in CI on both Claude Code 2.1.280 and 2.1.326. The
  description now says to load it before searching, because the skill reads the
  project's instructions before its code. `convention-discovery-not-plan` passes 6 of
  6, and the skill was the first tool call in every run;
  `project-knowledge-not-technical-context` and `decision-record-not-claude-context`
  still pass 6 of 6.

## [0.12.2] - 2026-11-24

### Fixed

- **A plan for a feature that needs a schema change now loads the database skills.**
  A feature can need a new column without saying so ("show last seen on the users
  list"). `creating-implementation-plans` now decides whether the work changes the
  schema before writing tasks and, when skills for the project's database engine are
  installed, loads the ones that cover it (design, migration) and names them in the
  Technical Context for the tasks that change the schema. In a four-turn probe on
  Sonnet, a plan for such a feature loaded the PostgreSQL design and migration skills
  in 6 of 6 runs each, up from 0 of 6. Six runs is a small sample, the prompt named
  the engine, the probe had no repository, and `tsh-stack-postgresql` 0.2.0 changed
  its triggers in the same release, so the gain is not the plan rule's alone.
- **An "add X to Y" request whose change spans layers now reaches feature
  orchestration**, and through it the plan and the database skills.
  `orchestrating-feature-implementation` triggers on "add X to Y" or "show X on Y"
  when the change spans layers (a new field stored, served and shown), even when it
  sounds small; a migration asked for on its own stays with the database engine's
  skill. In a NestJS and PostgreSQL repository, "Add a 'last seen' timestamp to user
  profiles and show it on the admin users list, sortable" loaded no skill in 6 of 6
  runs before, and the code and migration were written at once. After, the
  orchestrator, the plan and both database skills loaded in 6 of 6, and every run
  stopped at a plan whose Technical Context names both database skills. In the same
  repository, a one-file change went to a single edit in 4 of 4 runs; that was not
  measured before the change. Two new routing cases keep the trigger off an explicit
  column migration and a one-file UI change, 6 of 6 each.

### Changed

- **A change that touches the schema is no longer trivial** for
  `orchestrating-feature-implementation`: it needs a plan, like any change with a
  design decision, and is not done inline.
- **Delegations forward the skills the plan's Technical Context names** for the
  task, and `software-engineer` loads them before writing code. When a task changes
  the schema and neither the plan nor the delegation names the database engine's
  skills, `software-engineer` loads the installed ones that cover it. With an
  approved plan that names the skills, the implementer loaded both before writing the
  migration in 6 of 6 runs, but so did 0.12.1: the plan's Technical Context is what
  carries them. The implementer's own fallback, for a plan written by hand without
  those names, was not measured. The probes are manual checks in `evals/README.md`.

## [0.12.1] - 2026-11-16

### Fixed

- **A review of a pull request with a migration now loads the database skill.**
  `reviewing-code` and `code-reviewer` loaded stack skills for frameworks but did not
  count the database engine as one. The rule now names it: a change with a schema
  migration or a new query shape also loads the engine's skill that covers it. In a four-turn probe
  on Sonnet, a review of a pull request with a PostgreSQL migration loaded both
  `reviewing-code` and `migrating-postgresql-schemas` in 3 of 6 runs before and 6 of 6
  after, with the matching rule in `tsh-stack-postgresql` 0.1.1; asked only about the
  migration, it did not load `reviewing-code` (6 of 6). Six runs is a small sample, and
  neither the query-shape case nor the `code-reviewer` path was measured. Both probes are manual checks in
  `evals/README.md`.

## [0.12.0] - 2026-11-16

### Added

- **`capturing-project-checks` — the project's own checks, written down where every
  session finds them.** Every skill here defers to "the project's own commands" and "the
  project's own security rules", but only a plan's Technical Context carried the
  commands, and the security rules had no home at all. A review, a fix or an audit
  without a plan re-derived the checks every time. This skill reads the repository — CI
  workflows first, then task runners, hooks, test configuration, `CLAUDE.md`, `Accepted`
  decision records, `SECURITY.md` — and writes two **project skills** into
  `.claude/skills/`: a verification skill (which checks each kind of change needs, the
  full gate as CI runs it, and the boundaries a check must respect) and a security
  invariants skill (the project's non-negotiables, each citing its source; a rule seen
  only in code is written only after the team confirms it). A short `tsh:project-checks`
  block in `CLAUDE.md` names both and says when to re-run. It reads every command before
  running it and runs it before writing it down, never against production, a paid
  service or a shared environment, and never in a form that writes to tracked files or a
  database holding data, revises existing project skills in place, and commits nothing.
  In a repository attached to a project knowledge base (`tsh-product-management`'s
  `<slug>-context`), it reads the decision records there and writes nothing in the
  knowledge base: every invariant stays in the repository's skill, the ones the team
  confirms as project-wide are marked, and a draft for the project's own `<slug>-shared`
  plugin goes in the report with the steps for a person to add it. In a client's
  repository (attached in local mode) it writes no tracked file and changes none,
  including in a linked worktree. `/tsh-core:init` now invokes it as its fourth step
  where this plugin is installed.

### Changed

- **The plugin's skills read those project skills.** `discovering-technical-context`
  treats them as project instructions, so plans carry their commands and debugging finds
  them. `reviewing-code` and `code-reviewer` take checks the plan does not state from
  the verification skill, and apply the security invariants before the baseline.
  `auditing-application-security` and `security-auditor` apply the invariants as the
  project rules that outrank the baseline.
## [0.11.1] - 2026-11-12

### Added

- **Behavioural eval cases** in `evals/`: `plan-written-not-implemented` checks that a plan lands under `specifications/<task-id>/`, names only commands the project has, and leaves every other file as it was; `audit-finds-idor-read-only` checks that a security audit finds a planted IDOR and stays read-only. They are repository tooling, run
  locally with `scripts/run-behaviour-evals.sh`; nothing an installer uses changes.

## [0.11.0] - 2026-11-09

### Added

- **`auditing-application-security` — a security audit of a whole service, not one
  change.** `reviewing-code` reads a diff and cannot see a vulnerability outside it; this
  skill reads a **surface**. It maps the attack surface entry point by entry point, runs
  only the security scanners the project already has (SAST, secret, dependency and
  filesystem scanners — never installing one), applies the universal baseline classes
  shared with `reviewing-code` plus any named standard (OWASP Top 10, ASVS, pen-test
  prep) and the installed stack skill's rows, and triages dependency advisories by
  reachability and exploitability before severity. It reports and never fixes. The
  companion `references/dependency-triage.md` carries the read-only audit command per
  ecosystem and the reachability → exploitability → severity → action model.
- **`security-auditor` agent** — a read-only delegate (`Write`/`Edit` denied) that runs
  the audit end to end and returns a severity-ranked report, keeping scanner output out
  of the main conversation, the same shape as `infrastructure-auditor` on the platform
  side.
- Two routing cases, `security-audit-not-review` and `review-not-security-audit`, fix
  the one real collision: a whole-service audit routes to the audit skill, a pre-merge
  review of one change — even a security-sensitive one — routes to `reviewing-code`. The
  split is scope, not subject.

## [0.10.1] - 2026-10-30

### Changed

- **A module move is finished only when the old path is gone.** `software-engineer`
  read "minimum code" and "touch only what your tasks require" as licence to leave a
  file at a moved module's old path that only re-exports the new one, rather than
  update its importers. Its principles now say such a file is a second path to the
  same code, not a minimal change. Two exceptions: the public API of a package other
  code consumes — published or workspace — kept and marked deprecated, and a
  re-export a plan explicitly stages as transitional, with the task that removes it
  named. `reviewing-code` checks for the same thing in step 5.
- **`software-engineer` names `context7` for library documentation.** The principle
  already said to consult the documentation for the pinned version; it now names the
  server, which `tsh-core` bundles, so the lookup goes there rather than to memory.

## [0.10.0] - 2026-10-28

### Changed

- **`reviewing-code`'s security step is now a real checklist, not a one-line reminder.**
  Step 6 said only "check OWASP Top 10 classes relevant to the change"; a reviewer had
  no shared definition of what that meant, so coverage depended entirely on the model's
  recall. The step now loads a new reference,
  [`references/security-review-checklist.md`](skills/reviewing-code/references/security-review-checklist.md):
  a small, framework-agnostic baseline of the security classes worth checking on any
  change — broken access control and object-level authz (IDOR) first, then injection,
  unsafe deserialization, mass assignment, sensitive-data exposure, hardcoded secrets,
  crypto and auth weaknesses, SSRF, vulnerable dependencies, and misconfiguration — each
  with what to look for in a diff and the minimum correction. A new non-negotiable rule
  makes running it mandatory. The checklist is explicitly a **floor**: a project's own
  security rules outrank it and apply first, the installed stack skill's security rows
  run on top (the same stack-load the 0.9.0 change introduced), and a named standard
  (full OWASP, ASVS, pentest prep) is a separate audit task. No routing surface changes —
  the reference loads inside the existing skill.

## [0.9.0] - 2026-10-28

### Changed

- **`reviewing-code` now applies the installed stack's own review checklist, not only the
  stack-agnostic one.** A pre-merge review of a pasted NestJS diff loaded `reviewing-code`
  but never pulled in `implementing-nestjs-api` — even across a multi-turn run the stack
  skill loaded zero times — so CQRS boundaries, TypeORM transaction and persistence
  semantics, and DTO validation went unchecked. The skill and the `code-reviewer` agent now
  load whichever stack skill is available for the framework under review (NestJS, Terraform,
  frontend, …) and run its checklist alongside the discipline review; a multi-turn probe
  loads `implementing-nestjs-api` in 6 of 6 runs after the change. The instruction names no
  plugin, so it works for any installed stack skill and stays silent when none is present.
  This resolves the limitation the `tsh-stack-nodejs` 0.1.2 changelog tracked — the stack
  layer dropping on a pasted diff — on the discipline side, by loading the stack skill
  during the review rather than by making two skills route together on a single turn. The
  routing case `nestjs-review-layers` is no longer quarantined: it asserts the turn-one
  decision (review, don't implement) that a one-turn routing eval can actually see.

## [0.8.3] - 2026-10-27

### Changed

- **`debugging-code` now claims the investigation, so it loads before Claude reads or
  searches the code.** Its description said to load it "before editing anything",
  which left reading and searching outside the claim: on a regression report with no
  known cause, Claude sometimes searched the code first and never routed to it (5 of
  6 runs; 6 of 6 after this change). The description now says to load it before
  reading, searching, or editing — locating the cause is the skill's own first step.
  A report that names files in a stack trace was not re-measured and may still pull
  Claude into reading those files first.

## [0.8.2] - 2026-10-27

### Changed

- **`reviewing-code` now routes on a pasted diff, not only a branch or PR.** Its
  description ended on "with its suites actually run, not read as a diff" — an
  anti-trigger: a "review this NestJS change before we merge" request with the diff
  pasted inline loaded no review skill and Claude reviewed it directly. The description
  now names a pasted diff as a valid review target and frames suite execution as
  running "when they are available"; the MUST rule to actually run the suites is
  unchanged.

## [0.8.1] - 2026-10-27

### Changed

- **`verifying-ui` no longer auto-loads from the main conversation.** It is the
  judging standard the `ui-reviewer` agent applies, not a request a user makes
  directly, yet its description competed with `reviewing-ui`, and a "does this page
  match the Figma design?" request loaded the standard instead of the pass that runs
  it. Marking it `disable-model-invocation: true` leaves it reachable where it is
  actually used — preloaded into `ui-reviewer` — and lets such requests route to
  `reviewing-ui`. The places that pointed at it as something to load —
  `reviewing-ui`'s reference table, `capturing-ui-evidence`'s routing text and
  related-skills list, `orchestrating-feature-implementation` — now say it is read
  as a file or applied by `ui-reviewer`, and the README no longer lists it as
  model-invoked.

## [0.8.0] - 2026-10-07

### Added

- **`debugging-code` — fix a bug at its cause, not at its symptom.** Until now a bug
  went through `orchestrating-feature-implementation`, which either demanded a plan
  or let a "trivial" fix through with nothing requiring the cause to be found. The
  new skill reproduces the failure, secures a test that fails for the
  reported reason — existing, corrected or new — names the root cause as a causal chain with evidence, measures how far the fix reaches before applying
  the minimal fix, and keeps the test as a regression guard. It forbids
  symptom-site patches — null guards, swallowed exceptions, retries, longer
  timeouts — unless they are labelled as mitigations and the user agrees, and it
  reports the same faulty pattern wherever else it occurs. Two references cover
  bugs that will not reproduce and the techniques for narrowing a cause, including
  `git bisect run` driven by the repro test — always in a throwaway worktree, so it
  never checks out old commits under uncommitted work or other agents.

### Changed

- `orchestrating-feature-implementation` routes a bug whose cause is not yet known
  to `debugging-code`, and takes it back as a plan when the fix outgrows a minimal
  change.
- `software-engineer` preloads `debugging-code` and follows it whenever a delegated
  task is a fix for a reported failure — a review or verification finding, a failing
  test, a stack trace. Until now those follow-ups were implemented with no
  requirement to reproduce the failure or find its cause first. As a subagent it
  cannot ask the user, so a failure it cannot reproduce, and any step that needs the
  user's agreement or a plan, comes back as a reported deviation with the skill's
  full report — never as a workaround that turns the Definition of Done green. It
  never runs `git bisect`; it reports the commit range instead.
- `creating-implementation-plans` persists an established root cause handed over by
  `debugging-code` in the plan's Technical Context — the causal chain, its evidence
  and the reach of the fix — so implementers fix that cause instead of
  re-investigating it.

## [0.7.2] - 2026-10-02

### Fixed

- **The local Playwright CLI fallback was wrong.** Seven files told Claude to run
  `npx playwright-cli`, which fetches the unscoped npm package of that name — a
  deprecated placeholder, not the CLI. The vendor's local form is
  `npx playwright cli` (the `playwright` package's `cli` subcommand); every
  occurrence now says so and names the trap.
- **One owner for `figma-expected.png`.** `verifying-ui` and `ui-reviewer` told the
  judge to export the Figma reference when missing, while the agent is barred from
  writing files and `capturing-ui-evidence` already assigns the export to the capture
  worker. The judge now returns `VERIFICATION NOT RUN` requesting the export instead.
- `report-format.md` defined `VERIFICATION NOT RUN` as "capture missing or blocked"
  only; `verifying-ui` also returns it for an unavailable Figma reference, a capture
  defect and an unmeasured element. The definition now matches the rules.
- `plan-building-blocks.md` still credited `ui-engineer` with per-component design
  verification; since 0.7.0 the UI verification gate does that.
- `plugin.json`'s description now matches the marketplace entry (it omitted the UI
  verification gate).

## [0.7.1] - 2026-09-21

### Changed

- **The Figma MCP server is no longer your problem to supply — `tsh-core` 0.10.0
  bundles it.** The README said design fetching was "deliberately left to the
  consuming project" because the server needed per-user authentication. That was
  true of Figma's older token-based setup; the official remote server authenticates
  through `/mcp` like Atlassian, so it is now bundled where every consumer can reach
  it. Install `tsh-core` alongside this plugin and sign in once per machine. Nothing
  in this plugin's agents or skills changed: they still discover whatever Figma tools
  the session exposes rather than naming one, which stays correct whether the server
  arrives from `tsh-core` or from your own `claude mcp add`.
- Without that sign-in the behaviour is unchanged — `ui-reviewer` reports
  `VERIFICATION NOT RUN` rather than guessing at a design.

## [0.7.0] - 2026-08-26

### Added

- **The frontend flow, migrated from `copilot-collections`: a UI verification gate
  with evidence-based Figma comparison.** Previously `ui-engineer` verified its own
  work by looking at screenshots inside its own context — implementer and judge were
  the same agent. Now every Figma-backed UI task closes through a per-item
  verify-fix loop owned by the orchestrator: a `ui-capture-worker` agent (Haiku,
  read-only) collects ACTUAL evidence with the **Playwright CLI** — `actual.png`,
  `computed-styles.json`, `a11y-snapshot.yml` under
  `specifications/<task-id>/ui-verification/iteration-<N>/` — and a `ui-reviewer`
  agent (Sonnet, read-only) judges it against EXPECTED taken **only from the Figma
  MCP** (a shared `figma-expected.png`, exported once per item and reused across
  iterations), returning PASS, FAIL, or VERIFICATION NOT RUN with a complete
  difference table. FAIL routes the full report back to `ui-engineer`, then fresh
  capture and fresh review — up to 5 iterations, then a structured user gate
  (continue with N more / accept as ESCALATED / custom instruction). Blockers
  (auth, wrong URL, missing artifacts) are VERIFICATION NOT RUN: they consume no
  iteration budget and never count as a pass. Code review starts only after every
  UI item is PASSED or user-acknowledged ESCALATED, and the UI Verification Summary
  is reported separately from code review.
- **Three skills behind the gate**: `reviewing-ui` (user-invocable — one
  capture-plus-comparison pass, the `/tsh-review-ui` equivalent), `verifying-ui`
  (the judging standard: categories, strict tolerances, PASS gate, report format;
  preloaded by `ui-reviewer`), and `capturing-ui-evidence` (the Playwright-CLI
  capture contract and the `TSH_UI_LOGIN_*` repo-root `.env` authentication
  contract; preloaded by `ui-capture-worker`).
- **Not migrated, on purpose**: the Copilot Human-Approval record machinery
  (approval tables, revision predicates, discussion boundaries) — this plugin's
  existing plan contract ("a plan file the user has read", material deviations stop
  the flow) already gates execution; and the engineering-manager agent — the main
  conversation orchestrates in Claude Code.

### Changed

- **`ui-engineer` under the gate implements only** — it skips its own in-browser
  comparison entirely (the gate owns all rendered-result verification, on the
  Playwright CLI and Figma MCP exclusively) and gains an explicit fix-application
  mode: fix ALL differences from a verification report in one pass, then hand back
  for fresh capture and review. Standalone delegations (no gate announced) keep the
  existing self-verifying behavior — examined screenshots per component and state —
  now driven by the Playwright CLI instead of the MCP server.
- **`feature-verifier` walks browser scenarios with the Playwright CLI** — named
  session, `snapshot` for element refs, `click`/`fill`/`press` for steps, per-step
  screenshots saved to explicit files and examined via Read, `console` and
  `requests` for log and network checks. The evidence rules themselves (examined
  screenshot per step, real API calls, verbatim queries and suite commands) are
  unchanged.
- **`orchestrating-feature-implementation`** routes UI verification capture to
  `ui-capture-worker` and verdicts to `ui-reviewer`, requires the exact full dev
  server URL to be user-confirmed (never inferred from config or port scans), and
  gains a Reference Loading table pointing at the new
  `references/ui-verification-gate.md`.
- **New machine prerequisite: the [Playwright CLI](https://www.npmjs.com/package/@playwright/cli)**
  (`playwright-cli`, or `npx playwright-cli`). Every browser-driving component in
  this plugin now runs on it — the gate's capture, `ui-engineer`'s standalone
  checks, and `feature-verifier`'s walkthroughs. Two reasons: capture artifacts are
  files on disk, which MCP screenshots don't provide, and the CLI is materially
  cheaper — only paths and measured values enter model context, instead of full
  screenshots and tool schemas streaming through as MCP traffic. The Figma MCP
  remains a consuming-project prerequisite.
- **Hardening after the first live benchmark run (OSH-410).** Four gaps the run
  exposed, closed: (1) the reviewer can no longer invent waiver states
  ("adjudicated", "accepted deviation") — a difference is excluded from a verdict
  only under an explicit user ruling forwarded in the delegation and cited verbatim;
  everything else beyond tolerance stays FAIL until the user closes it through the
  escalation gate. (2) Capture must measure the visible rendered box — found by asking
  which ancestor paints a border or background, not by naming any library's classes,
  and captured alongside the inner control — and the reviewer returns VERIFICATION
  NOT RUN requesting re-capture
  instead of arithmetically reconstructing dimensions from a wrongly-captured
  element. (3) A PASS verdict must be backed by the current iteration's
  measurements only — an unmeasured critical item cannot be discounted against a
  prior pass. (4) DX: the orchestrator and `reviewing-ui` run a Playwright-CLI
  preflight (`playwright-cli --version`, `npx` fallback) before the first capture
  and, when missing, ask the user whether to install it or wait — the blocker never
  surfaces first inside a subagent, which cannot ask. Also: `feature-verifier`
  saves its evidence screenshots under
  `specifications/<task-id>/verification-evidence/`, and the final verification
  phase may launch its two delegates as immediately consecutive background
  delegations (still concurrent), not only in a single message.
- **Second benchmark round (OSH-410, hardened build).** The hardening above held —
  zero invented waivers, zero arithmetic reconstruction, the CLI preflight ran, no
  Playwright MCP — and exposed five more gaps, all of them places where this
  plugin's own contract was silent: (1) the reviewer's report was never persisted,
  because the save rule lived in `reviewing-ui` while a full-flow orchestrator reads
  the gate reference — the rule is now stated there, so verdicts leave a reviewable
  trace instead of living only in a transcript. (2) Locale, language and text
  direction are now pinned inputs alongside the dev server URL: a bilingual app
  captured in the wrong language against an English design cost two extra capture
  rounds, and other locales or an RTL variant now get labeled sibling directories
  (`ui-verification/<label>/`) judged as their own items. (3) The orchestrator gates
  on what capture actually measured — the capture summary names its measured
  elements — because three present-but-thin artifacts still burn a reviewer round.
  (4) `ui-capture-worker` reports the locale it captured and the elements it
  measured. (5) A regression introduced by the previous round: telling `ui-engineer`
  to "skip steps 4–5 and hand back" under the gate also dropped step 6, so plan
  checkboxes stopped being ticked; the checkbox update is now explicit in both gate
  modes.

- **Third benchmark round (OSH-410).** Report persistence and plan checkboxes both
  held. Five further gaps closed, two of them in this plugin's own examples: (1) a
  verdict is now self-consistent by rule — FAIL with an empty `Recommended Fixes`,
  or a FAIL that blames the evidence, is `VERIFICATION NOT RUN`, so a capture defect
  can no longer be booked as an implementation failure (it cost a full iteration in
  this run). (2) A measurement whose label disagrees with the element it describes is
  a capture defect: capture must scope selectors to the component's own root and
  sanity-check it against text the component renders, and every entry now carries a
  `label` and a `textSample` so a mis-scoped measurement is visible on sight — the
  previous generic example selector (`[class*="card"]`) matched the page banner
  instead of the card under verification, which is what produced the defect. The
  example stays framework-agnostic: a discipline plugin must not encode one UI
  library's class names. (3) Capture runs from the
  repository root, so the CLI's scratch `.playwright-cli/` cannot land under
  `specifications/**`. (4) Exactly one design file per item: no second Figma export
  beside `figma-expected.png`, and `ui-engineer` no longer saves its own copy.
  (5) The orchestrator rejects a report missing the literal
  `## Verification Result:` heading or the `Blocker Resolution` section — one
  stricter rerun, then `VERIFICATION NOT RUN` — and may attach its own findings only
  as a marked `> **Orchestrator note.**` block above the verbatim report. Blocker
  passes keep their own iteration directory while not consuming budget; the reports
  state the divergence so the numbering stays auditable.

- **Fourth benchmark round (OSH-410).** Every fix from the previous rounds held:
  three reports saved in contract format, no stray `.playwright-cli/`, one design
  file, no empty-FAIL verdicts, locale recorded in the artifacts, and the loop ran
  FAIL → FAIL → PASS into a concurrent final phase. Three defects remained, all in
  measurement: (1) a PASS was issued while `computed-styles.json` carried
  `"error": "Element not found"` and a `null` entry for the card under
  verification — the reviewer now treats a `null` or `error` entry as an unmeasured
  element that blocks PASS, and the orchestrator reads the file rather than trusting
  its existence. (2) The measurement contract lived only in the on-demand reference,
  so the capture worker — which preloads the skill, not its references — improvised
  its own payload: generic `[class*="…"]` matching and a jQuery `:contains()`
  selector that `querySelector` silently never matches. The contract (object shape,
  `label`/`selector`/`textSample` per entry, prove the root before measuring, CSS
  selectors only, find-by-text in JavaScript) now sits in the skill's own rules
  table, with the worked example still in the reference. (3) Coverage gaps are fixed
  by re-measuring, never by a companion measurements file beside
  `computed-styles.json`, and the file is a JSON object rather than a string
  containing JSON.

- **Fifth benchmark round (OSH-410).** The measurement contract landed: `textSample`
  present in every iteration, no `error` entries, files as JSON objects, no companion
  measurements file — and, most importantly, a capture defect came back as
  `VERIFICATION NOT RUN` instead of a FAIL against the implementation, with the
  orchestrator reading `computed-styles.json` and sending capture back before the
  reviewer saw it. Four smaller gaps closed: (1) a plan can be authored with no task
  checkboxes at all, which silently disables the progress tracking three agents are
  required to perform — every task and Definition-of-Done item is now a `- [ ]`
  checkbox by rule. (2) When the pinned Figma node covers more than the component
  under verification, a cropped reference is now explicitly allowed as
  `figma-expected-<region>.png` at the verification root, exported once and reused —
  the run improvised one inside `iteration-4/`, which the contract forbade without
  offering the legitimate alternative. (3) A `null` optional field inside an
  otherwise measured entry (a control with no label) is not an unmeasured element;
  only a `null` or `error` *entry* blocks a verdict. (4) A capture round superseded
  before any reviewer saw it now leaves a one-line `report.md` explaining why, so an
  unjudged iteration directory is not indistinguishable from a skipped review.

- **Sixth benchmark round (OSH-410): wall-clock work, same quality.** The run was
  correct end to end (FAIL → FAIL → PASS, contract reports everywhere, superseded
  captures left their one-line trace, plan checkboxes present and ticked), so this
  round's changes target the 135-minute wall clock instead. Where the time went:
  six capture rounds (~33 min) because every round opened a fresh browser and
  logged in again, one capture existed only to discover the login screen, and the
  same two design-vs-ticket questions that stalled the two previous benchmarks
  stalled this one mid-loop (~13 min of user wait). Four rules added, none touching
  the judging standard: (1) auth is prepared before the first capture — check
  `.env` for `TSH_UI_LOGIN_*` upfront or ask alongside the URL — never discovered
  by burning a capture round; (2) URL, locale, auth and visible design-vs-ticket
  conflicts go to the user as one question round, not four round-trips; (3) the
  named browser session (and its login) survives iterations of an item and closes
  at PASS/ESCALATED, and the capture worker is resumed for iteration N+1 rather
  than respawned — the reviewer stays fresh per pass, always, so verdict
  independence is untouched; (4) design-vs-ticket conflicts visible at planning
  time are asked then, not mid-loop, where they stall the gate and can cost a FAIL
  iteration implementing the losing interpretation.

- **Three more wall-clock levers, quality untouched:** the shared
  `figma-expected.png` is prefetched in the background the moment the gate's inputs
  are pinned — EXPECTED depends on the design, not the code, so it runs in parallel
  with implementation and takes the export off the first capture's critical path;
  with several UI items, stages may pipeline (item B's capture during item A's
  review) while every verdict stays per-item on its own artifacts; and
  `ui-capture-worker` pins `effort: low` — it drives a CLI to a written recipe, and
  paying reasoning depth for mechanical work buys nothing.

- **The plan-approval gate must be an AskUserQuestion, never prose.** A benchmark
  run stalled invisibly: the orchestrator wrote "please read the plan before I
  start delegating" as plain text at the end of a turn, the user scrolled past it,
  and both sides waited for the other. The gate itself held — nothing was
  implemented without approval — but a gate nobody sees is a stall, not a gate.

- **Seventh benchmark round (OSH-410): the speed levers landed.** Planning with all
  upfront questions took 10 minutes, the Figma reference was prefetched during
  planning, the capture worker was resumed with "same recipe" between iterations,
  a defective capture was rejected before any reviewer saw it, and the item passed
  in four iteration directories with the final phase concurrent. Two fixes from the
  run: (1) `actual.png` is now captured with `fullPage: true` as the mandatory
  primary command and verified against the page's `scrollHeight` — the contract's
  `resize <width> 1080` height was honoured as an evidence boundary and every early
  screenshot came back clipped at 1080px, costing a `VERIFICATION NOT RUN` round;
  the height sizes the window, never the evidence. (2) The upfront design-vs-ticket
  scan now names two recurring conflict patterns to look for — a control styled
  differently from its siblings, and a dimension the ticket words contradict in
  pixels — because the Tax-number question, asked and answered in three previous
  benchmarks, still surfaced mid-loop instead of in the upfront round.

### Removed

- **The bundled Playwright MCP server (`.mcp.json`).** With `ui-engineer` and
  `feature-verifier` switched to the Playwright CLI, the server had no consumer
  left. No invocation handle breaks: plugin-MCP tool names were never safe to
  reference in `tools:` lists or hook matchers (the surviving namespace depends on
  plugin load order), so nothing configured can depend on them. A repository that
  used the bundled server for its own purposes should declare `@playwright/mcp` in
  its own project `.mcp.json`.

## [0.6.0] - 2026-08-21

### Added

- **A `feature-verifier` agent.** It executes a plan's verification document against
  the running application — committed E2E suites, browser walkthroughs with examined
  screenshots, real API calls, database and log checks — and reports per-scenario
  evidence. It uses the Playwright MCP server the plugin already bundles.
- **A verification-document reference** in `creating-implementation-plans`. Every
  non-trivial plan now ships a `specifications/<task-id>/<task-name>.verification.md`
  drafted at planning time, with the user choosing which functional checks it
  includes before implementation starts.

### Changed

- **Verification now follows a pyramid, so nothing runs twice.** Previously the same
  suites could execute a dozen times per feature: per task by the implementer, again
  by the orchestrator's spot-check, again per phase, again in the plan's own review
  phase, and once more in the closing code review. Now each task runs only checks
  scoped to its own files and is trusted from its report; each phase closes with one
  integration checkpoint; and the plan's final verification phase is the single full
  pass — `code-reviewer` (static checks, unit, integration, build) in parallel with
  `feature-verifier` (E2E suite plus the functional scenarios). After that phase
  passes, nothing re-reviews: findings route back as scoped fixes with scoped
  re-checks.
- **`code-reviewer` and `reviewing-code` honor caller-set suite scope.** When a
  delegation assigns functional and E2E verification to a parallel verifier, the
  review excludes those suites and says so; a standalone "review this PR" still runs
  everything. Plans from before 0.6.0 still work — a plan without a final
  verification phase gets the old single full-scope review.
- **The README now says where Jira access comes from.** `tsh-core` bundles the
  Atlassian MCP server, so a teammate reading only this plugin's README had no way to
  know Jira and Confluence were available at all. It sits in `tsh-core` rather than
  here for the same reason Git worktrees do: every discipline reads from Jira, so
  declaring the server in each discipline plugin would mean maintaining the same
  endpoint in five files. Playwright stays here — it exists for `ui-engineer` alone.
  (No longer true as of 0.7.0: the bundled Playwright MCP server was removed when
  the agents moved to the Playwright CLI.)

## [0.5.0] - 2026-08-20

### Changed

- **All four skills have new `description` and `when_to_use` text.** Claude Code routes
  on that text alone and never reads a skill's body to decide, so this is the only
  surface that determines whether a skill loads when nobody names it. The old text
  described mechanism ("delegates its tasks to implementer subagents"); the new text
  claims the words people actually use, and each pair now ends by naming the sibling
  that owns the adjacent job, so the four stop competing with each other.
- **`discovering-technical-context` no longer advertises itself for implementation.**
  It previously said "Use before implementing in an unfamiliar codebase" and listed
  "starting implementation or test-writing" as a trigger — competing with
  `orchestrating-feature-implementation` for exactly the requests that skill exists to
  handle, while being the cheapest of the four to load. It is now scoped to conventions
  questions. The three agents that preload it via `skills:` are unaffected; only
  main-conversation routing changes. **This is the behaviour most likely to be
  noticeable**: implementation requests should now reach the orchestrator instead.
- **`creating-implementation-plans` states why a committed plan beats a scratch one.**
  Its description now names the literal `specifications/<task-id>/<task-name>.plan.md`
  path and the three consequences of planning outside the repository — cannot be
  committed, reviewed in a PR, or read by an implementer subagent. Built-in plan mode
  writes to `~/.claude/plans/`, and the old description gave Claude no reason to prefer
  ours.
- **`reviewing-code` distinguishes itself from a diff-only review.** It now says what
  it does that a plain correctness pass does not: reads the plan first, and actually
  executes the project's suites rather than reading the diff. Near-identical
  descriptions are a coin flip, and the loser is silently never invoked.
- **The "Optional and may not be installed" hedge is gone from all four skills.** It
  was copy-pasted boilerplate meant for cross-plugin references, but every Related
  Skills link in this plugin is to a sibling that ships in the same plugin at the same
  version. In `orchestrating-feature-implementation` it directly contradicted the
  plan rule three sections above it — telling Claude that
  `creating-implementation-plans` was "never a prerequisite" while a MUST required it —
  which handed the model explicit permission to skip the plan. The genuine cross-plugin
  caveat is kept and now names the plugins it applies to.
- **`plugin.json` and the marketplace entry describe what actually ships.** Both
  advertised "refactoring, debugging and TDD workflows" with matching keywords; no
  component covers any of the three. A teammate who installed on that basis, asked for
  a TDD loop and got nothing had reason to conclude the plugin's skills do not fire.
- **Cost of the above:** the plugin's routing footprint — the combined `name`,
  `description` and `when_to_use` characters Claude Code preloads to route on — grows
  from 2,289 to 2,986 characters (+30%). No pair comes near the 1,536-character
  per-skill cap, but the increase is paid by every session that installs this plugin,
  including sessions that never implement anything. Always-on cost was ~989 tokens at
  0.4.1.
- **What this does not change.** Routing decides which skill loads; it does not survive
  the moment Claude has already judged a request to be a one-liner. Expect requests
  shaped like "implement this ticket" to reach `orchestrating-feature-implementation`
  and requests shaped like "just add a null check" to keep bypassing it. That case needs
  a hook, not more description text, and none ships here.

## [0.4.1] - 2026-08-18

### Changed

- `ui-engineer` must now verify each component by taking a browser screenshot at
  the design's breakpoint and examining the image — including design-defined
  states (hover, focus, error, empty). Previously "verify in a real browser"
  could be satisfied by accessibility snapshots and click-throughs, which are
  text-only and let visual defects (spacing, colors, typography) pass unnoticed;
  those now count as navigation, not verification.

## [0.4.0] - 2026-08-18

### Added

- The plugin now bundles the [Playwright MCP server](https://github.com/microsoft/playwright-mcp)
  (`.mcp.json`), so `ui-engineer`'s browser verification works out of the box —
  no per-project MCP setup. The server starts with each session, shows in `/mcp`
  as plugin-provided, and can be disabled there per project. It needs Node.js on
  the machine; context stays lean because Claude Code defers MCP tool schemas
  until a tool is used.

### Changed

- The `ui-engineer` prerequisites in the README no longer claim plugins cannot
  bundle MCP servers — only agent frontmatter is barred from `mcpServers`. Figma
  MCP remains a consuming-project prerequisite because it needs per-user
  authentication, not because bundling is impossible.

## [0.3.0] - 2026-08-18

### Changed

- The agents now pin their models instead of inheriting the session's:
  `software-engineer` and `ui-engineer` run on Sonnet, `code-reviewer` on Opus.
  Inheriting made delegation cost and quality depend on whatever model the session
  happened to use; now plan execution stays fast and cheap in parallel, and the
  pre-merge review always gets the stronger model. To override, set
  `CLAUDE_CODE_SUBAGENT_MODEL` or pass `model` when invoking an agent — both
  outrank the pinned value.

## [0.2.0] - 2026-08-18

### Added

- `creating-implementation-plans`, `orchestrating-feature-implementation`,
  `reviewing-code`, and `discovering-technical-context` skills — the product
  engineering workflow migrated from `copilot-collections` and redesigned for Claude
  Code. Plans are still committable markdown files that survive across sessions, but
  the structure is now a menu of building blocks the model assembles per task instead
  of a fixed template, and the Copilot-era Human Approval protocol (approval tables,
  revision predicates, two-gate separation) is gone — the user approves by reading
  the plan and saying so.
- `software-engineer`, `ui-engineer`, and `code-reviewer` agents — the first agents
  in this marketplace. The main conversation orchestrates; these subagents implement
  and review, keeping file churn and MCP traffic out of your context. Plans now mark
  independent tasks as parallel groups, and the orchestration skill launches one
  implementer per task in the group concurrently.
- Not migrated, on purpose: the engineering-manager agent (the main conversation is
  the orchestrator in Claude Code), the plan-reviewer agent and approval gates (they
  slowed delivery), and the architect model bands (Claude Code picks a model per
  invocation). `ui-engineer` requires the Figma MCP server to be connected in the
  consuming project — it stops and says so when it is not.
