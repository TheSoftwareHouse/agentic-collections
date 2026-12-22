# TSH Product Engineering

Spec-driven feature implementation: committed plan files, delegated implementer subagents, root-cause bug fixing guarded by a regression test, and TSH's structured pre-merge code review.

Install at **user scope** — this plugin travels with you, not with a repository. It
carries TSH's spec-driven implementation workflow: a plan file the team can read and
commit, implementer subagents that keep file churn and MCP traffic out of your
conversation, and a delegated review gate at the end.

## Install

```shell
/plugin marketplace add TheSoftwareHouse/agentic-collections
/plugin install tsh-product-engineering@tsh-agentic-collections
```

## What's in it

| Component | Invoke | Covers |
| :-- | :-- | :-- |
| `orchestrating-feature-implementation` | `/tsh-product-engineering:orchestrating-feature-implementation` | Drives implementation end to end: plan readiness, delegation to the agents below (parallel where the plan allows), and a verification pyramid — scoped task checks, one checkpoint per phase, one final full pass. Design fidelity is checked there, once per view, in parallel with code review and functional verification; the task closes with a `final-results/` folder for the pull request and "Decisions taken without you", the recommendations applied in place of a question |
| `creating-implementation-plans` | `/tsh-product-engineering:creating-implementation-plans` | Authors `*.plan.md` files from a menu of building blocks — verifiable tasks, persisted technical context, parallel groups. For a UI task it reads the design (Figma or Claude Design), lists its gaps and answers them from the UI decision register, then the existing code, asking only when a gap is critical |
| `debugging-code` | `/tsh-product-engineering:debugging-code` | Fixes a bug at its root cause: assess, reproduce, secure a failing test — existing, corrected or new — name the causal chain with evidence, measure the reach of the fix, apply it minimally, keep the test as a regression guard, report sibling occurrences |
| `reviewing-code` | `/tsh-product-engineering:reviewing-code` | TSH's structured review: plan comparison, executed test suites, anti-patterns, a universal security baseline (framework-agnostic OWASP classes, applied on top of the project's own rules and the installed stack skill's checks), and scalability |
| `auditing-application-security` | `/tsh-product-engineering:auditing-application-security` | A security audit of a whole service or a named surface — maps the attack surface, runs only the scanners the project already has, applies the baseline plus any named standard (OWASP, ASVS, pen-test prep), triages dependency advisories by reachability, and reports ranked by severity. Reviewing one change is `reviewing-code`; cloud and IaC posture is platform's `infrastructure-auditor` |
| `reviewing-ui` | `/tsh-product-engineering:reviewing-ui` | One UI verification pass: fresh Playwright-CLI capture judged against the Figma design or the Claude Design board by two judges in parallel, one on measurements and one on the images — PASS, FAIL, or VERIFICATION NOT RUN with a complete difference table. A native iOS screen is captured on the iOS Simulator and judged by the measurements judge alone |
| `verifying-ui` | model-invoked only — preloaded by `ui-reviewer` | The judging standard behind UI verification: categories, strict tolerances, PASS gate, report format |
| `capturing-ui-evidence` | model-invoked only | The capture contract: Playwright CLI for a web app, with artifact directory rules, stabilization, and authentication that reuses the project's own login path before proposing one; the iOS Simulator capture test and its exported screenshots and view hierarchies for a native iOS app — preloaded by `ui-capture-worker`. Runs with or without a design reference; for a Claude Design board it renders the board locally and measures it and the app with the same scripts |
| `discovering-technical-context` | `/tsh-product-engineering:discovering-technical-context` | Project conventions in priority order: plan context → instructions → codebase patterns → external docs |
| `capturing-project-checks` | `/tsh-product-engineering:capturing-project-checks` | Writes the project's own verification and security-invariant skills into `.claude/skills/` — checks per kind of change, the full gate as CI runs it, boundaries, and security rules traced to their sources — and names them in `CLAUDE.md`, so reviews, plans, fixes and audits apply the project's bar without a plan |
| `software-engineer` (agent) | `@tsh-product-engineering:software-engineer` | Implements delegated plan tasks — code, tests, config — and verifies with the plan's commands |
| `ui-engineer` (agent) | `@tsh-product-engineering:ui-engineer` | Implements UI from a design reference — a Figma node, a Claude Design board from its local export, or an exported reference image when Figma is not connected; a UI task with no design reference at all is implemented from the plan and stays outside the verification gate. Under the gate it implements and fixes — on a native iOS app it also writes the screen's capture test — while capture and judgment run in the agents below |
| `ui-capture-worker` (agent) | `@tsh-product-engineering:ui-capture-worker` | Mechanical evidence collector: Playwright-CLI screenshot, computed styles, and a11y snapshot — or, for a native iOS app, a screenshot and view hierarchy per state from the capture test on the iOS Simulator — into the iteration directory, plus the shared design reference export when a Figma URL is supplied; for a Claude Design board, the board rendered locally and the app measured by the same script |
| `ui-reviewer` (agent) | `@tsh-product-engineering:ui-reviewer` | Read-only numeric design judge: compares capture artifacts and measurements against the Figma design or the Claude Design board and returns PASS / FAIL / VERIFICATION NOT RUN with recommended fixes |
| `ui-visual-reviewer` (agent) | `@tsh-product-engineering:ui-visual-reviewer` | Read-only image judge: looks only at each pair's design image and app screenshot and writes every visible difference with its region. A pair passes only when both judges pass |
| `ui-view-checker` (agent) | `@tsh-product-engineering:ui-view-checker` | Runs one view's design check in the final verification phase — capture, both judges, a fix by `ui-engineer` in the view's own files, again, stopping when an iteration makes no progress — through nested agents, and returns the view's verdict and summary path. A changed shared component is re-checked once per width, as an ordinary re-check of the views chosen for it |
| `code-reviewer` (agent) | `@tsh-product-engineering:code-reviewer` | Read-only reviewer: runs the checks itself and returns a structured findings report |
| `security-auditor` (agent) | `@tsh-product-engineering:security-auditor` | Read-only security auditor: maps the surface, runs the installed scanners, triages dependencies, and returns a severity-ranked audit report |
| `feature-verifier` (agent) | `@tsh-product-engineering:feature-verifier` | Executes a plan's verification document against the running app — E2E suites, browser walkthroughs or, on a native iOS app, UI test runs and Simulator screens with examined screenshots, API/DB/log checks — with per-scenario evidence |

Every skill is model-invocable, and their descriptions are written
to route on the work you describe rather than on the skill's name — "implement this
ticket", "plan this feature", "is this ready to merge", "does this page match the
design". Each one also names the sibling that owns the adjacent job, so they do not
compete for the same request. `verifying-ui` and `capturing-ui-evidence` stay out of
the `/` menu: they are contracts the two UI agents preload, not commands worth
typing. Both stay model-invocable, because Claude Code preloads only skills Claude
can invoke; `verifying-ui`'s description sends "does this page match the design?" to
`reviewing-ui`, the pass that applies the standard, not to the standard itself.

The plugin installs one hook, a `PreToolUse` guard on `Write`: the four read-only
reviewers — `ui-reviewer`, `ui-visual-reviewer`, `code-reviewer` and `feature-verifier`
— may write only their own report under the repository root's `specifications/`, also
when the session stands in a subfolder. Every other caller passes through untouched.

Release notes live in [`CHANGELOG.md`](CHANGELOG.md).

### Prerequisites: the Playwright CLI, and a design source

**All browser evidence in this plugin runs on the
[Playwright CLI](https://www.npmjs.com/package/@playwright/cli)** — the UI
verification gate's capture (`ui-capture-worker`), `ui-engineer`'s standalone
screenshot checks, and `feature-verifier`'s browser walkthroughs. Its evidence is
files on disk — `actual.png`, `computed-styles.json`, `a11y-snapshot.yml` under
`specifications/<task-id>/ui-verification/`, per-step screenshots for functional
scenarios — and only paths and measured values enter model context, which is why it
replaced the Playwright MCP server this plugin bundled through 0.6.0. Have
`playwright-cli` on the machine: `npm install -g @playwright/cli@latest`, or a
project-local install reached via `npx playwright cli` (Node.js required either
way). Version 0.1.26 or newer is required. You do not have to remember this: before the first
browser delegation, the workflow runs a preflight script that checks the version, each
command the flow uses and a short recording, and when the CLI is missing or too old,
asks whether to install it for you or wait while you do it yourself.

**Design fetching needs the Figma MCP server, and `tsh-core` bundles it.** Install
`tsh-core` alongside this plugin and run `/mcp` once to authenticate; every call then
runs under your own Figma account. This plugin deliberately does not ship a second
copy — plugin MCP servers deduplicate by endpoint, and one home per server is what
keeps its tool names predictable. Until that sign-in happens, agents stop and report
what is missing rather than guessing at a design; the `ui-reviewer` reports
`VERIFICATION NOT RUN`. This applies to the
*judgment* side only: capture itself needs no design reference, and a UI task with
no design at all is implemented from the plan and never enters the gate.

**A Claude Design board needs no Figma.** The plan downloads the board's export into
`.claude-design/` through the Claude Design (artifacts) connector. When the
connector is unavailable, the workflow asks for a local folder holding the export; it
is imported as a copy under `.claude-design/` and the original is never changed. The
board is a web page rendered locally, so Node.js is required for the scripts that
serve it and measure it against the app. The copy is never committed (a
`.claude-design/.gitignore` of `*` keeps it out of every clone) and is removed when
the task closes. Figma and Claude Design are the two design sources; a task names one
of them, or "no design".
A native iOS screen needs a Figma frame: the board is measured against the app's
DOM, so with only a board the gate closes the screen as VERIFICATION NOT RUN.

**Authentication, when the page needs it,** reuses whatever the project already has
— a documented auth recipe, an existing E2E setup (`global.setup`, storage state),
existing `.env` variables that match the login form, or a seeded development
account. Only when none of those exists does the flow derive `TSH_UI_LOGIN_*` names
and ask you to add them. The browser session opens with the secrets file in its
environment and fills each field by the variable's name, so no value is typed, read
back or printed, and a secrets file that git tracks is refused. Nothing is ever
bypassed, and credentials never travel through the chat.

Have the target app already running and know the exact dev server URL: the
workflow asks you to confirm it once and pins it for the whole loop. A native iOS
app needs none of this — no Playwright CLI and no dev server — but a Mac with Xcode,
a scheme whose Test action includes the UI test target (the first iOS task adds it)
and a Simulator device whose width matches the Figma frame, which the workflow pins
in the same way.

## Not covered yet

E2E test suites (`tsh-product-testing`), infrastructure and CI (`tsh-platform-engineering`),
and discovery/BA work (`tsh-product-management`) are other plugins' ground. Deeper
analysis skills (codebase analysis, gap analysis) are candidates for a later wave.

Git worktree lifecycle lives in `tsh-core`, not here — it doesn't change with your
discipline. **Jira and Confluence access is there too:** `tsh-core` bundles the
Atlassian MCP server, because every discipline reads from Jira, not just this one.
Install it alongside this one and authenticate once with `/mcp`.

## Contributing

Add an agent as `agents/<agent-name>.md`, a skill as `skills/<skill-name>/SKILL.md`.
Start from [`templates/agent.md`](../../templates/agent.md) or
[`templates/SKILL.md`](../../templates/SKILL.md), and read
[`CLAUDE.md`](../../CLAUDE.md) for the conventions and the local test loop.

Once installed, components from this plugin are invoked as
`@tsh-product-engineering:<agent>` and `/tsh-product-engineering:<skill>`.
