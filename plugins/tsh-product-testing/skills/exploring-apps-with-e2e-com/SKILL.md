---
name: exploring-apps-with-e2e-com
description: "TSH's rules for exploratory testing with e2e.com's `e2e explore` (`e2e` 0.26+), on top of e2e.com's own explore and bug-bash guides: a safe environment, a small announced scope, and triage that reports as a bug only what a failing repro test or a manual reproduction confirms. Use when asked to explore an app or a pull request's change for bugs, run a bug bash or a QA pass, or check what an explore run reported."
when_to_use: "Trigger on: exploratory testing, a bug bash, 'find bugs in', 'poke around the checkout', a QA pass before release, exploring what a branch or pull request changed, `e2e explore` output or findings to triage, or deciding whether an explorer's finding is a real bug. Writing regression tests for known behavior is writing-e2e-com-tests."
---

# Exploring Apps with e2e.com

An explorer's finding is a lead, not a bug. In TSH's December 2026 benchmark fewer than
half of one exploration's findings were real bugs; the rest were intended behavior the
app's tests or conventions pinned, or did not reproduce, and the findings the explorer
rated highest were not bugs.
e2e.com's own model benchmark (https://e2e.com/bench, December 2026) points the same
way: Claude Sonnet 5.5 failed 22–34% of its decoy runs, on screens that only looked
broken, depending on effort.

## Version Baseline and the Vendor's Guides

Checked against `e2e` 0.26.1. Read the installed version from the lockfile; below
0.26, stop and tell the user these rules were not checked against that version. The
mechanics are in e2e.com's own guides for that version: `npx e2e guide explore` for
one run, `npx e2e guide bug-bash` for several. This skill adds only TSH's rules.

e2e.com must already run in the project with an agent that can explore: one on the
`claudeCode()` executor explores on the developer's Claude Code login, as TSH's tests
do (see `writing-e2e-com-tests`); a built-in agent needs a `model`. On a mobile
target explore installs nothing, so the target needs `app.bundleId`. The project's
bug-report format and tracker conventions outrank the output below.

## Non-negotiable Rules

| Severity | Rule |
| --- | --- |
| NEVER | Explore production or a shared environment. The explorer creates, edits and deletes data. Stub or sandbox outbound email, SMS and payments first. |
| MUST | Default to one explorer with `--max-steps 6` (the runner's default is 8), and say so before starting. Each step can take up to 40 actions and 40 model calls on the developer's subscription. The run stops at `--timeout`, 10 minutes by default. Ask before anything larger. |
| MUST | Start signed in: `--session <name>` from a setup test on web. Mobile has no sessions: sign in with an account declared under `credentials` in the config. Never put a password in the goal. |
| MUST | Treat a finding as a bug only after a repro test fails at its closing check on the reported defect, or a manual reproduction with evidence. |
| MUST | Re-assess severity yourself against the requirement, the app's tests and the code. Behavior a test or a decision pins is "by design". |
| MUST | Tag each repro test `bugbash` (`{ tags: ['bugbash'] }`) and run `npx e2e run --tag bugbash` before reporting, so each reported bug still fails. CI excludes the tag. After the fix, remove the tag once the test passes the done gate. |
| MUST | Look through screenshots and videos before sharing them. Videos are not masked. Give each explore run its own `--output` outside `.e2e/results/`, which every `e2e run` clears, so the repro tests do not delete the findings. Add it to `.gitignore`, because `e2e init` ignores only named `.e2e/` paths, or delete it after triage. |
| NEVER | Drop a finding silently. Every finding appears in the report with its verdict. |
| NEVER | Put dismissed findings in the `context` of the agent the tests use: that makes every recording it made miss. Use a separate `agents.explorer` and `--agent explorer`. Entries do not inherit from `default`, so repeat its executor or `model` and shared context there, and keep `maxSteps` and `maxModelCalls` at 40 or more. |

## Procedure

1. **Scope.** One area or one change. Write the goal as one sentence with a posture
   (first-time user, numbers and copy, edge input, state after reload, error paths)
   and a limit ("stop before placing the order").
2. **Run.**

   ```shell
   npx e2e explore 'Explore product search and editing like a careful first-time admin; report anything off' \
     --session admin --max-steps 6 --output .e2e/explore-products
   npx e2e explore --changed-since origin/main --session admin --max-steps 6 \
     --output .e2e/explore-changed
   ```

3. **Triage every finding** into one verdict:

   | Verdict | Meaning |
   | :-- | :-- |
   | Confirmed bug | A repro test fails on the defect, or a manual reproduction with evidence |
   | By design | A requirement, decision record or existing test pins this behavior |
   | Not reproduced | Two attempts failed; say what was tried |
   | Environment | Local setup, seed data or a service outside the product |
   | Explorer limit | The agent could not do what a user can (a new tab, a native dialog) |

4. **Write repro tests** under `writing-e2e-com-tests`: the steps as `agent.act`, the
   expected behavior as the closing `expect`, the `bugbash` tag and no `test.fixme`.
5. **Report.**

## Output

```markdown
## Exploration Report

Scope: <goals run> · Environment: <where> · Steps and time: <from report.json>

### Confirmed bugs
| # | Bug | Severity (re-assessed) | Repro test or evidence |
|---|---|---|---|

### Other findings
| # | Finding | Explorer severity | Verdict | Reason |
|---|---|---|---|---|

### Not covered
- <areas the explorer did not reach, and why>
```

File bugs in the tracker only when the user asks.

## Related skills in this plugin

- [Writing e2e.com tests](../writing-e2e-com-tests/SKILL.md) — repro tests for
  confirmed findings, and the regression tests they become after the fix
