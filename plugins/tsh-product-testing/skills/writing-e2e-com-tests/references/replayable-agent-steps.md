# Replayable agent steps

The traps below are the ones TSH's December 2026 benchmark hit, where agent sessions
wrote the same web and mobile scenarios and each suite ran repeatedly. How the cache records
and replays a step is in e2e.com's own skill (`npx e2e guide agent`); this file covers
only what went wrong anyway. The examples use a neutral product list.

## A locator guard stops healing

An `agent.act` step heals a renamed control only if it reaches it first. A `screen`
action or a `locator.waitFor()` on the same control fails before the agent runs, with
`LOCATOR_NOT_FOUND`, and the step can no longer re-record without a code edit.

In the benchmark a renamed create button failed every e2e.com suite whose author had
put a `.tap()` or a `.waitFor()` on it next to the agent step. The suite written under
these rules re-recorded in one local run.

```ts
// Wrong: the guard fails on a rename, so the step never re-records.
await screen.getByRole('button', 'Add product').waitFor();
await agent.act('create a product named {name}', { params: { name: unique(name) } });

// Right: the agent finds the control; the outcome is checked at the end.
await agent.act('create a product named {name}', { params: { name: unique(name) } });
await expect(screen.getByRole('row', name)).toBeVisible();
```

## Healing also hides a rename made by mistake

A healed step reaches the goal through whatever control it finds. If "Delete account"
becomes "Remove account" by mistake, the step re-records and the test stays green.
Where the requirement fixes the wording (a legal notice, a call to action named in the
design, an error message in the acceptance criteria), check it with `expect`:

```ts
await expect(screen.getByRole('button', 'Delete account')).toBeVisible();
```

## `unique()` traps

- **One value in two params, or inside another.** A step passed one value as both a
  name and its translation: `param-collision`, never recorded, a model call on every
  run. A second value built from the first (`${name} (copy)`) contains it and is not
  recorded either. Give each param its own independent value.
- **A run-unique value inside a recorded control name.** A row button labelled
  "Edit <name> <run id>" stopped replay on the next run (`target-not-found`). Pass the
  value as a `unique()` param and let the step find the row.
- **A run-unique value on the screen where a later step ends.** A record's
  description was a `unique()` param of the step that created it. The next step,
  "open the record", recorded that description as its proof of being done. Every
  later run had a new description, so replay stopped with `end-mismatch` on every
  later Android run; iOS passed only because its recording picked a different proof. Keep
  one run-unique value per record, the one the test checks, and make the rest fixed.

## A step that is never recorded

The reason is in `.e2e/report.json`: `step.cache.write` (`unconfirmed`, `no-change`),
`step.cache.notRecorded` (`param-collision`), or `step.cache.reason` (`gap`,
`truncated`: recorded, but the recording never replays). A trace page states it in prose, but
by default only a failed test gets one; run with `--trace on` to keep it for passing
tests.

| Report says | Cause | Fix |
| --- | --- | --- |
| `unconfirmed` | No check after the step passed | End the test with an `expect` on what the step changed |
| `no-change` | The step changed nothing visible, such as a field filled before submit | Merge it into the step whose result shows, or drive it with `screen` |
| `param-collision` | See `unique()` traps | Independent values |
| `gap` | The step typed a value read off the screen or worked out from the date, or used a project tool that changes data | Pass the value in `params`, `unique()` if it changes per run, or drive that part with `screen` |
| `truncated` | More than 50 actions, a typed string over 4,096 characters, a registered secret typed directly, or a control with no usable description (common on mobile) | Split the goal; pass secrets as `Secret` handles from `credentials` or `secrets`; give the control an accessible name |

What counts as a check: locator matchers, engine matchers such as `toHaveURL`,
`locator.waitFor()` and `browser.waitForURL()`. A plain-value `expect(x).toBe()`,
`expect.poll` or a read such as `textContent()` does not.

## What replaces `agent.assert`, `agent.waitFor` and `agent.extract`

In the benchmark one session used `agent.waitFor` for intermediate states and agent
steps for cleanup: those steps called the model on every run, and the session
reported success. CI has no model, so each of these fails there.

| Need | Use |
| --- | --- |
| Wait for a known control or text | `locator.waitFor()` or a locator matcher |
| Check an exact value, count or label | `expect(locator)…` |
| An outcome several wordings satisfy | `expect` on the fixed part, or a regular expression; if nothing is fixed, ask which wording the requirement means |
| Content that loads after a replayed step | `locator.waitFor()` on it before the check; a replayed step ends as soon as its recorded changes appear |
| Read data | `locator.textContent()`, or the app's API through the `request` fixture |

## A deterministic environment

A recorded step replays one path. Anything that changes between runs breaks it.

- **Data through fixtures.** Create and remove data in `test.extend` fixtures with the
  `request` fixture against the app's API; teardown after `await use()` runs even when
  the test fails. Never clean up at the end of a test body: a failed check skips it,
  and leftovers stop the next replay with `end-mismatch` or `target-ambiguous`.
- **No date or time of day.** A mobile test picked an item tied to a fixed hour and
  failed after that hour on both platforms. Compute dates in code and pass them in
  `params`; for a date picker, pass the computed date, never "tomorrow".
- **No dialog that shows only sometimes.** A promo popup or a cookie banner that
  appears on some runs cannot be recorded. Switch it off, or on for good, in the test
  environment (a flag, a seeded preference, a fixture), or report it as `BLOCKED`.
- **No simulated events and no first-run screens.** A mock that answers on a timer, a
  system prompt that shows only on first use, or onboarding after install each end
  a step on a screen the recording did not see. Switch the events off in the test
  build, and record on a device in the state CI starts from. Never write "dismiss any
  alert" into a goal: the agent records the tap, and a run with no alert fails.

## Changes that make every recording miss

A recording belongs to one test, target, instruction, set of params and agent, and
sits under a cache key. Two kinds of change make it miss, and a strict run treats
them differently (see the triage in [verification-and-ci.md](./verification-and-ci.md)):

- **A new step.** Renaming the test, its `describe` or the target, moving the file,
  rewording the instruction or a normal param, or switching agent. The step counts
  as never recorded and runs live (from `e2e` 0.27.0 a strict run fails it with
  `REPLAY_MISSING`).
- **A new cache key.** Changing the agent's `context`, the engine or platform,
  `projectId`, the app's identity (by default the URL's origin and base path, or
  the `bundleId` on mobile) or its `environment`, or upgrading `e2e` to a version
  that changes the cache key. A strict run fails every such step with `REPLAY_STALE`. With a custom
  `cache.store` it cannot tell, and the step runs live instead. Do not reword a passing goal,
rename a test or change `context` while fixing another test. Keep exploration notes on a
separate agent (see `exploring-apps-with-e2e-com`).
