---
title: Exploring Apps with e2e.com
sidebar_label: exploring-apps-with-e2e-com
sidebar_position: 3
description: Exploratory testing and bug bashes with e2e.com's explore command, with a safe environment, an agreed budget and triage that reports as a bug only what a repro test or manual reproduction confirms.
sources:
  - plugins/tsh-product-testing/skills/exploring-apps-with-e2e-com/SKILL.md
sources_hash: "1ec96f431c16ad7d7ddedf93a6fed4fbbe97e57cacf98ec6518d1f0172866d0b"
---

# Exploring Apps with e2e.com

**Plugin:** [`tsh-product-testing`](/docs/plugins/tsh-product-testing/)  
**Invoke:** `/tsh-product-testing:exploring-apps-with-e2e-com` (Claude also loads it when the work matches its description)  
**Used by:** no agent preloads it and no skill delegates to it. [`writing-e2e-com-tests`](/docs/plugins/tsh-product-testing/skills/writing-e2e-com-tests) points to it as a related skill.

TSH's rules for exploratory testing with e2e.com's `e2e explore`, on top of e2e.com's own explore and bug-bash guides: a safe environment, a small announced scope, and triage that reports as a bug only what a failing repro test or a manual reproduction confirms. The skill's premise is that an explorer's finding is a lead, not a bug. In the December 2026 benchmark it cites, one exploration of an admin area reported 7 findings: 3 were real bugs, all low severity, 3 were intended behavior that the app's tests or conventions pinned, and 1 did not reproduce. Both findings the explorer rated "medium" were not bugs.

## Applicability and precedence

- Checked against `e2e` 0.26.1; the skill stops below 0.26. The mechanics come from e2e.com's own guides for the installed version: `npx e2e guide explore` for one run, `npx e2e guide bug-bash` for several. The skill adds only TSH's rules.
- e2e.com must already run in the project with an agent that can explore: one on the `claudeCode()` executor explores on the developer's Claude Code login, a built-in agent needs a model; see [`writing-e2e-com-tests`](/docs/plugins/tsh-product-testing/skills/writing-e2e-com-tests). On a mobile target the target needs `app.bundleId`, because explore installs nothing.
- The project's bug-report format and tracker conventions outrank the skill's output format.

## Non-negotiable rules

| Severity | Rule |
| :-- | :-- |
| NEVER | Explore production or a shared environment, because the explorer creates, edits and deletes data. Outbound email, SMS and payments are stubbed or sandboxed first |
| MUST | Default to one explorer with `--max-steps 6`, and say so before starting. Each step can take up to 40 actions and 40 model calls on the developer's subscription, and the run stops at `--timeout`, 10 minutes by default: in the benchmark, 6 steps took 7.8 min and USD 3.95 at API prices. Anything larger needs the user's go-ahead |
| MUST | Start signed in: `--session <name>` from a setup test on web; on mobile, which has no sessions, an account declared under `credentials`. Never a password in the goal |
| MUST | Treat a finding as a bug only after a repro test fails at its closing check on the reported defect, or a manual reproduction with evidence |
| MUST | Re-assess severity against the requirement, the app's tests and the code. Behavior a test or a decision pins is "by design" |
| MUST | Tag each repro test `bugbash` and run `npx e2e run --tag bugbash` before reporting, so each reported bug still fails. CI excludes the tag; after the fix, the tag is removed once the test passes the done gate |
| MUST | Look through screenshots and videos before sharing them, because videos are not masked. An `--output` directory outside the default `.e2e/` paths is not gitignored, so it is added to `.gitignore` or deleted after triage |
| NEVER | Drop a finding silently. Every finding appears in the report with its verdict |
| NEVER | Put dismissed findings in the `context` of the agent the tests use, because that makes every recording it made miss. They go on a separate `agents.explorer`, run with `--agent explorer`; entries do not inherit from `default`, so it repeats the executor or model and shared context, with `maxSteps` and `maxModelCalls` of 40 or more |

## How it works

1. **Scope.** One area or one change, with the goal written as one sentence with a posture (first-time user, numbers and copy, edge input, state after reload, error paths) and a limit.
2. **Run.** `npx e2e explore '<goal>' --session admin --max-steps 6` for one area, or `npx e2e explore --changed-since origin/main --session admin --max-steps 6` for a branch's change.
3. **Triage every finding** into one verdict.
4. **Write repro tests** under [`writing-e2e-com-tests`](/docs/plugins/tsh-product-testing/skills/writing-e2e-com-tests): the steps as `agent.act`, the expected behavior as the closing `expect`, the `bugbash` tag and no `test.fixme`.
5. **Report.**

### Verdicts

| Verdict | Meaning |
| :-- | :-- |
| Confirmed bug | A repro test fails on the defect, or a manual reproduction with evidence |
| By design | A requirement, decision record or existing test pins this behavior |
| Not reproduced | Two attempts failed; the report says what was tried |
| Environment | Local setup, seed data or a service outside the product |
| Explorer limit | The agent could not do what a user can, such as a new tab or a native dialog |

### Output

An `Exploration Report` that leads with confirmed bugs (re-assessed severity, repro test or evidence), then the other findings with their verdicts, then what the explorer did not reach and why. Bugs are filed in a tracker only when the user asks.

## Related skills

- [`writing-e2e-com-tests`](/docs/plugins/tsh-product-testing/skills/writing-e2e-com-tests): repro tests for confirmed findings, and the regression tests they become after the fix.

## Source

[`plugins/tsh-product-testing/skills/exploring-apps-with-e2e-com/SKILL.md`](https://github.com/TheSoftwareHouse/agentic-collections/blob/main/plugins/tsh-product-testing/skills/exploring-apps-with-e2e-com/SKILL.md)
