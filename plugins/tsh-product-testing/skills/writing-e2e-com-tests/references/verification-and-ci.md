# Done gate and CI

TSH's decisions on top of e2e.com's own skill: how long to iterate, what proves a test
is done, and how CI runs. The run flags, trace format and error codes are in
`npx e2e guide running` and `npx e2e guide debugging`.

## Iteration limits

An unbounded fix loop is the main way E2E work uses up a day. On e2e.com it is also
the main cost: most of an authoring session is the agent's own test runs, because
each new or changed agent step runs live, with a model call per action.

Run only the test you are editing, by line, with `--retries 0`, and read
`.e2e/results/<test>/trace.md` before changing anything.

| Limit | Threshold | On reaching it |
| :-- | :-- | :-- |
| Per test | 5 iterations | `test.fixme('NOT DONE: <what was tried>')` as the first line of the test body, move on |
| Per suite | 15 iterations | Stop and report |
| Flake | 3 runs with mixed results | Stop fixing, investigate the race |

Gate runs do not count toward these limits. A limit reported honestly surfaces a real
problem; a longer chase hides it.

## Triage before re-recording

A red run is a wrong test, a broken app or a broken environment. Deciding which is the
job; re-recording until green is not.

| What the run shows | Response |
| :-- | :-- |
| `REPLAY_STALE`, and the branch changed that UI on purpose | Re-record with a normal run, read the cache diff, commit it |
| `REPLAY_STALE`, and nothing on the branch explains it | A regression, a changed environment, or a new cache key (another app URL, `context`, engine, `projectId` or `e2e` version; see [replayable-agent-steps.md](./replayable-agent-steps.md)): find which before touching the cache |
| A check fails | Compare with the acceptance criterion, not current behavior. If the app is wrong, `test.fixme` with `BUG:` |
| Blocked, exit 2 or 3 (`ENVIRONMENT_UNAVAILABLE`, `AUTH_CREDENTIAL_*`, `SEED_DATA_MISSING`, `APP_ALREADY_RUNNING`) | The environment, not the test: fix it or report `BLOCKED` |
| Under `--strict-cache` with no model: `MODEL_PROVIDER_FAILED` (exit 3) whose message says the agent is not signed in or `Authentication required`; from `e2e` 0.27.0 `REPLAY_MISSING` | A step has no recording that replays: never recorded (a new step, see [replayable-agent-steps.md](./replayable-agent-steps.md)), `gap`, `truncated`, or the cache store could not be read. Not the environment: record it locally; never add a key |

## The done gate

When the target sets `app.command`, stop the dev server, and Metro on mobile, first:
with `CI=1` the runner ignores `reuseExisting` and exits with `APP_ALREADY_RUNNING`.
If the user started it, ask before stopping it. A target with only a URL starts
nothing, so its server keeps running.

```shell
npx e2e run tests/products.e2e.ts --retries 0                # records new or changed steps
npx e2e run tests/products.e2e.ts:12 --no-cache --retries 0  # each new or reworded test, by line
( NO_MODEL="$(mktemp -d)"   # an empty Claude Code config: signed out for these runs only
  for i in 1 2 3; do
    env -u E2E_CACHE_DIR ANTHROPIC_API_KEY= ANTHROPIC_AUTH_TOKEN= AI_GATEWAY_API_KEY= \
      CLAUDE_CODE_OAUTH_TOKEN= CLAUDE_CONFIG_DIR="$NO_MODEL" CI=1 \
      npx e2e run tests/products.e2e.ts --strict-cache --retries 0 || exit $?
    jq -e '[.run.results[].attempts[]?.steps[]? | .cache.mode? // empty]
           | length > 0 and all(. == "self-finalized")' .e2e/report.json > /dev/null || exit 1
  done )
```

1. **A passing local run** records every new or changed step on the developer's
   Claude Code login.
2. **One `--no-cache` run per new or reworded test**: the live agent must still reach
   the goal without a recording.
3. **3 consecutive strict runs with no model**, each a new process, as CI runs them:
   model keys blanked, Claude Code signed out through an empty `CLAUDE_CONFIG_DIR`,
   `CI=1` (read-only cache, `.only` rejected), retries off, and `E2E_CACHE_DIR` unset:
   while it is set, the committed cache is not read. After each run, `report.json`
   must show every agent step's `cache.mode` as `self-finalized`, replayed with no
   model call.

**Why the gate signs Claude Code out.** On `e2e` 0.26.x, as its cache docs say, a step
that was never recorded, hit a store read failure, or has a `gap` or `truncated`
recording still runs live under `--strict-cache`, and a developer's login answers it,
and the run passes while calling the model. Signed
out, the same step fails with `MODEL_PROVIDER_FAILED`, as it does in CI. An empty
`CLAUDE_CONFIG_DIR` is Claude Code's own behaviour, not an e2e.com option; it signed
Claude Code out on macOS and in a Linux container on 2026-12-08. From `e2e` 0.27.0
`--strict-cache` alone fails such a step with `REPLAY_MISSING`, and the sign-out
stays as a second layer. If the project's agent uses another provider, blank that
provider's key instead. The proof is `report.json`, not the console and not the
author's claim: an agent can report a strict run as passed while some of its steps
call the model on every run. Copy the last run's `Cache` line, with no `AI`
line, into the report.

Checked on 2026-12-08 in a Linux container with no credentials, as a CI job runs: the
recorded tests passed with `Cache 2 replayed` and no model call; a never-recorded step
failed with `Authentication required` and cost nothing; a renamed button failed with
`REPLAY_STALE` instead of healing; the cache files were unchanged.

Three runs reduce the chance that a replay fails at random, they do not exclude it. A
step whose recorded action fails now and then (`action-uncertain` in the trace) is a
flake to fix, not to rerun.

## The cache in git

`e2e init` adds `.e2e/cache/` to `.gitignore`: remove that line. Before committing,
read the cache diff:

- typed values are stored verbatim, so a password typed as a plain string would be in
  it;
- a deleted entry means a local run evicted a recording; find out why before
  committing the deletion.

## CI

CI is a release gate, so its result depends only on the code and the committed cache.

```shell
ANTHROPIC_API_KEY= ANTHROPIC_AUTH_TOKEN= AI_GATEWAY_API_KEY= CLAUDE_CODE_OAUTH_TOKEN= CI=1 \
  npx e2e run --strict-cache --retries 0 --exclude-tag bugbash
```

e2e.com's default CI passes a model key, so a step that no longer replays heals live
and CI pays for it on every run until someone updates the cache. TSH opts out with
`--strict-cache`, which e2e.com provides for exactly this: CI never heals.

- **Telemetry off.** Add `E2E_TELEMETRY_DISABLED: '1'` to the job's `env`, as e2e.com's
  CI docs describe; the CLI sends usage data by default.
- **No model credentials in the CI job.** Define no model key, Claude Code token,
  or AWS Bedrock or Google Vertex access for the e2e job: with nothing to sign in
  with, a step that does not replay fails instead of calling a paid model. Blanking
  the variables in the command is a second layer for credentials the job inherits:
  `claudeCode()` starts Claude Code with the job's environment, and Claude Code signs
  in with `ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN`, `CLAUDE_CODE_OAUTH_TOKEN` or a
  stored login. Leave `E2E_CACHE_DIR` unset, so the job reads the committed cache. Recorded steps replay without a model and tests hold no
  `agent.assert`, `agent.waitFor` or `agent.extract`, so a run calls no model and
  costs nothing.
- **A step that does not replay fails the job.** CI never heals. The fix is
  re-recorded locally and committed. A failure for lack of a model does not evict the
  committed recordings.
- **The same app URL locally and in CI.** A recording is keyed to the app's identity,
  by default the URL's origin and base path, and to its environment. An app served
  on `localhost:3000` in CI after recording on `localhost:5173` fails every step with
  `REPLAY_STALE`. Keep the URL identical, or set a fixed `app.identity` and
  `app.environment: 'test'` in the config: a host other than loopback, `.localhost` or
  `.test` defaults to `production`, which changes the key too.
- **`https://` off loopback.** Plain `http://` loads only on `localhost`, `*.localhost`,
  `127.x.x.x` and `::1`. Any other host, `.test` and a compose service name like `web`
  included, needs `https://`, or the config fails to load with `INVALID_APP_URL`.
- **Retries off.** CI defaults to one retry, which turns a random failure into a pass.
- **Install devDependencies.** The config loads the executor's adapter
  (`@agentclientprotocol/claude-agent-acp`) even when no step needs it, and fails with
  `INVALID_CONFIG` without it.
- **The flag, not the config.** Keep `cache.strict` off in `e2e.config.ts`: with it
  on, a local run cannot re-record.
- **Run the whole suite in the gating job.** `--changed-since` narrows the run only
  through filters in the config (with none it runs every test); it then runs only the
  tests they judge affected, so it can skip a test whose recording another change made
  stale, and e2e.com's decision filter is itself a model call.
- **Repro tests stay out.** Bug-bash repro tests carry the `bugbash` tag and are
  excluded until their bug is fixed.
- **Secrets only for trusted code.** Never run e2e with secrets on code from a fork or
  on `pull_request_target`.
- **Pipeline.** `npx e2e init --ci github-actions` or `--ci gitlab` writes a job per
  platform: add `--strict-cache --retries 0`, blank the model keys, and remove any
  model secret it asks for. Upload `.e2e/` even when tests fail. Bitbucket has no
  `--ci` option: write the step below by hand.

For iOS and Android jobs, see [mobile-targets.md](./mobile-targets.md).

### Bitbucket Pipelines

A web step built from e2e.com's GitLab job with the rules above. It assumes a config
`command` that starts the app, and the same app URL the cache was recorded on.
Built from both vendors' docs and valid against Bitbucket's schema; not yet run on
Bitbucket.

```yaml
image: node:24   # the project's Node version

definitions:
  caches:
    browsers:
      key:
        files:
          - package-lock.json
      path: .cache/ms-playwright

pipelines:
  pull-requests:
    '**':
      - step:
          name: e2e
          max-time: 30
          caches:
            - browsers
          script:
            - export CI=1 E2E_TELEMETRY_DISABLED=1 PLAYWRIGHT_BROWSERS_PATH="$BITBUCKET_CLONE_DIR/.cache/ms-playwright"
            - npm ci
            - npx @e2e-dev/web install chromium --with-deps
            - ANTHROPIC_API_KEY= ANTHROPIC_AUTH_TOKEN= AI_GATEWAY_API_KEY= CLAUDE_CODE_OAUTH_TOKEN= npx e2e run --strict-cache --retries 0 --exclude-tag bugbash --reporter list,junit
          artifacts:
            upload:
              - name: e2e-results
                paths:
                  - .e2e/report.json
                  - .e2e/results/**
                capture-on: always
              - name: e2e-junit
                type: test-reports
                paths:
                  - .e2e/junit.xml
```

Define no model key among the repository or workspace variables. With
`type: test-reports`, failed tests appear on the pipeline's **Tests** tab.

## Web: an app on a self-signed certificate

`@e2e-dev/web` 0.17.2 has no option to ignore certificate errors. A local service on a
self-signed certificate works by starting Chromium with
`--ignore-certificate-errors --remote-debugging-port=9222` and connecting to it:

```ts
engine: web({ connect: { cdpEndpoint: async () => 'http://127.0.0.1:9222' } }),
```

`cdpEndpoint` must be a function; a string fails at config load. Return the HTTP
address: against Chromium, `ws://127.0.0.1:9222` fails with `404 Not Found`, because
Chromium serves its WebSocket only at `/devtools/browser/<id>` and Playwright looks
that up from the HTTP address. The `ws://` example in e2e.com's web reference works only
where the server accepts a WebSocket at the root, such as Lightpanda. Prefer trusting the
certificate on the machine, for example with `mkcert`.

## What it costs

CI calls no model. The model runs only on the developer's Claude Code login: writing
tests, recording, re-recording after a UI change. On a subscription that is time and
usage limits, not an invoice. Writing a test takes longer than in a runner without
agent steps, because each new step runs live; a recorded run calls no model. Running
one test by line is the main lever on writing time.
