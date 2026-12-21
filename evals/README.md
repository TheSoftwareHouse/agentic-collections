# Checking skill routing

Two checks catch a skill that fires on the wrong request: a free description lint
that flags skills whose descriptions read alike, and a routing eval suite that
proves which skill Claude actually loads. A third, free check keeps the eval cases
honest. All three run from the repository root.

| Check | Command | Cost | Runs in CI |
| :-- | :-- | :-- | :-- |
| Description lint | `python3 scripts/lint-descriptions.py` | free, under a second | every pull request |
| Routing evals | the `claude plugin eval` command [below](#run-the-suite) | about USD 0.02 to 0.04 per case, billed to your account | pull requests touching `plugins/` or `evals/`: only the cases the change can affect |
| Case check | `python3 scripts/check-eval-cases.py` | free, under a second | every pull request |
| Routing evals, locally | `python3 scripts/run-routing-evals.py --run` | the whole suite, about USD 2 to 3 (USD 2.10 for 89 cases in CI on 2026-12-09) | no; a hook requires it before `gh pr create` when the branch changes routing |

Run the lint whenever you change a skill or agent description. Run the routing suite
locally before opening the pull request whenever you change a skill's or agent's
frontmatter or a case; the hook in `.claude/hooks/require-change-review.py` blocks
`gh pr create` until it has passed. Run the case check whenever you add, change or
rename a case or a skill.

## Description lint

The lint compares the routing text of every skill and agent the model can choose
on its own — the frontmatter `description` plus `when_to_use` — and ranks every
pair by word overlap. Overlap on rare words such as `figma` or `wcag` counts more
than overlap on common ones. A score of 0 means no shared vocabulary; 1 means
identical text. It compares words, not meaning, so a paraphrase can slip past it.

It leaves out what the model never chooses between:

- skills with `disable-model-invocation: true`, whose description is never loaded
- a skill and an agent from the same plugin, because the agent usually runs that
  skill and is picked at delegation time

### Read the result

| Level | Score | What happens |
| :-- | :-- | :-- |
| `ok` | 0.35 or below | nothing |
| `WARN` | above 0.35 | listed, and annotated on the pull request; the run still passes |
| `FAIL` | above 0.50 | exit 1; the pull request goes red |
| `allowed` | above 0.35, pair listed in `allowed_pairs` | listed, never fails; above 0.50 it shows as `WARN` |

Pairs from plugins that are never installed in the same repository get both
thresholds raised by 0.15 and are marked `[exclusive]`: the cloud providers
`tsh-stack-aws`, `tsh-stack-gcp` and `tsh-stack-azure`, because a repository has
exactly one cloud. Runtime targets are not in that group — a repository can pair a
frontend with a Node service and a Lambda bundle, so their skills compete for routing
and are held to the ordinary thresholds.

The run also exits 1 when a component's frontmatter cannot be parsed — a skipped
file would be a missed collision — or when `allowed_pairs` names a component that
no longer exists.

### Act on a flagged pair

1. Give one or both descriptions the words that only that skill owns, so their routing
   text diverges — the vocabulary of the job each does, not a mention of the other skill
   (naming the sibling adds shared words and raises the score).
2. Write a routing case for the pair and run it with `--runs 6`
   ([measure one case](#measure-one-case)). The lint shows where to look; the eval
   shows whether routing is actually broken.
3. If the two genuinely route apart and the wording cannot diverge further, add
   the pair to `allowed_pairs` in `scripts/description-lint.json`, as the a11y
   pair already is:

   ```json
   { "a": "tsh-product-testing:auditing-accessibility",
     "b": "tsh-stack-frontend:ensuring-accessibility",
     "reason": "Audit vs build; a11y-audit-not-build and a11y-build-not-audit prove it." }
   ```

   IDs are `tsh-<plugin>:<skill>` for a skill and `tsh-<plugin>:@<agent>` for an
   agent, in either order.

### Options

| Option | Effect |
| :-- | :-- |
| `--top N` | rows to print; default 10. Use `--top 100` to see every pair near a threshold |
| `--warn-above F`, `--fail-above F` | override the thresholds from `scripts/description-lint.json` for one run |
| `--config PATH` | read thresholds, groups and allowed pairs from another file |
| `--github` | also emit GitHub annotations on the description line of both files, and append the full table to the job summary |

## Routing evals

Each case starts a real Claude session in a sandbox with the plugins it names,
sends one realistic request, stops after the first turn, and checks which skill
Claude loaded. One turn is enough because only the first Skill call is a routing
decision; on later turns a skill legitimately loads its companion skills.

A case is `evals/routing/<case>/case.yaml`. Its graders are plain text matches on
the Skill call — one asserts the right skill fired, one that its nearest sibling
did not — so grading itself costs nothing. You pay for the session.

### Run the suite

```shell
claude plugin eval . --eval-dir evals --tag routing \
  --trust-plugin --no-publish --ablation none \
  --model claude-sonnet-5-5 --threshold 1 --max-cost-usd 8 \
  --json evals/results/latest.json
```

| Flag | Why it is there |
| :-- | :-- |
| `.` with `--eval-dir evals` | Cases live at the repository root, not inside a plugin, because a collision needs two plugins in one session. Each case names the plugins it loads. |
| `--tag routing` | Selects the routing cases and skips quarantined ones tagged `known-failure`. |
| `--trust-plugin` | Answers the first-run trust prompt, which would otherwise block a non-interactive run. |
| `--no-publish` | Keeps the report local. **Without it the HTML report is published to claude.ai** whenever your account supports publishing. |
| `--ablation none` | Skips the second run without plugins. Routing has no meaningful baseline, and this halves the cost. |
| `--model claude-sonnet-5-5` | Pins the model, so a model rollout does not look like a skill regression. |
| `--threshold 1` | Every case must score 1, or the command exits 1. |
| `--max-cost-usd 8` | Stops the run, exit 2, once spend reaches the cap. The whole suite costs about USD 2 to 3. |
| `--json PATH` | Writes the full result as JSON. |

Each case sets `runs: 1` and `max_turns: 1` itself; you do not pass them.

### Run one case

```shell
claude plugin eval . --eval-dir evals --case a11y-audit-not-build \
  --trust-plugin --no-publish --ablation none --model claude-sonnet-5-5
```

`--case` takes the case directory name, or a glob such as `'a11y-*'`.

### Run the suite before a pull request

```shell
python3 scripts/run-routing-evals.py          # is a run required, and how far has it got? free
python3 scripts/run-routing-evals.py --run    # run it, billed
```

A run is required when the branch, against `origin/main`, changes the frontmatter of
any skill or agent, or adds, changes or removes a case. Uncommitted files count. A
branch that changes only skill bodies, references, READMEs, changelogs or the website
needs none.

`--run` runs every non-quarantined routing case once; CI runs only the cases a pull
request can affect ([In CI](#in-ci)). A fix to a
description or a case changes what every case may route to, so the next `--run`
runs the whole suite again. Only when nothing routing-relevant changed — a case that
failed once and should simply be tried again — does `--run` re-run just the cases that
have not passed. `--fresh` starts over regardless. Reports are in `evals/results/local/`.

The pass is recorded in `<git dir>/routing-eval/<branch>`, tied to the frontmatter of
every skill and agent and to every case file. Change any of them afterwards — on the
branch, or by merging or rebasing a `main` that changed one — and the run is required
again. Edits to a skill's body leave it standing.

The hook runs `--check` before `gh pr create` and blocks until the pass is recorded.
If the user explicitly waives the run, they record it with `--waive`.

What it cannot catch: a regression that comes from a new Claude Code or model version
with nothing changed in the repository, and a case that fails only now and then.
Without the eval job in CI, the first sign of either is the next branch that changes
routing: its run fails on cases it did not touch. Run `--run --fresh` on `main` after
a Claude Code upgrade to find out before that.

The script runs the `claude` on your `PATH`, which may be newer than the version
`.github/workflows/plugin-evals.yml` pins; it prints a warning when they differ.

### Measure one case

One run tells you whether a case can pass; six tell you how often it does. Use
this before quarantining a case and before lifting a quarantine:

```shell
claude plugin eval . --eval-dir evals --case ui-review-not-standard \
  --runs 6 -j 3 --trust-plugin --no-publish --ablation none \
  --model claude-sonnet-5-5 --max-cost-usd 2
```

`--runs 6` overrides the case's own `runs: 1`; `-j 3` runs three sessions at once.

### Read the result

The command prints one line per case and the path of an HTML report. Every run
writes `evals/results/<timestamp>/report.html` and `aggregate-result.json`; the
`--json` file is a copy of the latter.

| Exit code | Meaning |
| :-- | :-- |
| 0 | every case passed |
| 1 | a case failed, a case file did not load, or no case matched the filter |
| 2 | the `--max-cost-usd` cap or a rejected credential stopped the run early; results are partial |

A case passed when `passed` is `true` and `score` is 1. When it failed, each
grader's explanation says what happened — `Skill called 1x (expected 0..0)` means
the sibling skill fired.

These lines appear on **every** run, passing ones included, and are not failures:

| Line | Meaning |
| :-- | :-- |
| `exit 1: Reached maximum number of turns (1)` | The session was stopped after the routing decision, by design. The report shows it in the error field next to `passed: true`. |
| `[claude-code:unrecognized_model] {"model":"claude-sonnet-5-5",…}` | The CLI's price table lacks this model. The model runs normally. |
| `mocks: "plugin:tsh-product-testing:playwright", … NOT started` | Routing cases need no MCP server, so none is started. |

`evals/results/` is gitignored. Delete it whenever you like.

## Case check

A must-not-fire grader passes whenever its pattern matches nothing, so a
misspelled or renamed skill would leave it green forever, proving nothing. The
case check reads every `evals/routing/*/case.yaml` without running a model and
exits 1 when:

- a grader names a skill that none of the case's `plugins` ships, or one with
  `disable-model-invocation: true`
- `name` differs from the directory, or a plugin path does not resolve
- the case leaves the routing shape: `runs: 1`, `max_turns: 1`,
  `allowed_tools: [Skill]`, no `scaffold_script`, graders that are `tool_used` on
  `Skill` or a `regex` over the trace naming a skill or agent (plus, optionally, the
  Read order guard in `.claude/rules/plugin-evals.md`), and at least one must-not-fire
  grader
- the tags hold neither or both of `routing` and `known-failure`
- a `known-failure` case is missing from [Known failures](#known-failures), or
  that table lists a case that is not quarantined

- a model-invocable skill has no must-fire grader in a non-quarantined case and
  is not listed in `scripts/eval-coverage-baseline.json`
- that baseline lists a skill that now has such a case, or that no longer exists

The baseline held the skills that predated the rule and had no case. It is now
empty: every model-invocable skill has a must-fire case. It only shrinks, so a
new skill fails the check until it has a case. A quarantined case does not count
as coverage, and the baseline cannot take the skill back. Before you quarantine
a skill's only must-fire case, give the skill a second one that passes.

The run prints how many model-invocable skills have a must-fire case.
`--coverage` lists the ones that have none; `--github` emits annotations on the
offending line.

The two scripts have unit tests in `scripts/tests/`:

```shell
python3 -m unittest discover -s scripts/tests
```

## In CI

| Workflow | Trigger | Does |
| :-- | :-- | :-- |
| `.github/workflows/quality.yml` | every pull request, and pushes to `main` | runs the script unit tests, the lint and the case check with `--github`, `claude plugin validate` on the catalog and each plugin, and the project-context contract tests and init smoke test (`.claude/rules/project-context-contract.md`) |
| `.github/workflows/plugin-evals.yml` | pull requests touching `plugins/**`, `evals/**`, the eval scripts or the workflow itself; weekly on `main` (Monday 06:00 UTC); by hand from the Actions tab | chooses the cases the change can affect, checks the API account has budget, runs the suite command above on those cases under an 11-minute `timeout` with `--max-cost-usd 8`, runs the cases that failed once more ([A second run](#a-second-run-for-a-failed-case)), and decides the result with `scripts/routing-eval-budget.py`; uploads `evals/results/` as the `routing-eval-results` artifact |

The eval workflow needs the `ANTHROPIC_API_KEY` repository secret. Without it — on
a fork, or before the secret is configured — the job prints a notice and passes
without running. `plugin-evals.yml` pins Claude Code 2.1.326 and `quality.yml` 2.1.280;
raise a pin only after running the suite locally on the new version.

The account has a monthly budget, so a pull request runs only the cases it can
affect. `python3 scripts/run-routing-evals.py --select` picks them, and the list is
in the artifact as `selected-cases.txt`. A case can change only when:

- a file in the case's directory was added, changed or removed, or
- a plugin it loads changed what the model routes on: a skill's or agent's
  frontmatter, a skill or agent added, removed or moved to another plugin, the
  manifest beyond its `version`, or anything else that loads into the session, such
  as hooks or an MCP server.

A skill's body, its `references/`, `scripts/` and other files, a plugin's `shared/`,
`README.md`, `CHANGELOG.md` and behavioural `evals/` select nothing, because none of
them is read before the routing decision. That exemption does not hold for a plugin
whose manifest points at other component paths, or that has a hook firing before a
tool runs, other than a `PreToolUse` hook whose matcher misses `Skill`: there any
changed file counts. A change to the workflow or to `scripts/run-routing-evals.py`,
`scripts/check-eval-cases.py` or `scripts/routing-eval-budget.py` runs every case.
When nothing is selected, the job passes with a notice. Measured on the 31 paid runs
between 2026-12-09 and 2026-12-12, the selection would have cost USD 45.48 instead of
USD 92.62. Most of the rest came from branches that changed the workflow or the eval
scripts, which take every case. Branches that changed only plugins would have spent 11
to 49 percent of their full-suite cost, and a branch with no routing change nothing.

### A second run for a failed case

Each case runs once, and a case that routes right nearly every time still misses now
and then; the more cases a run takes, the likelier one of them does. On 2026-12-16 the
job failed four times on one pull request, each time on cases the other runs passed.
The two measured afterwards, `security-audit-not-review` and
`frontend-feature-orchestrated`, passed 6 of 6 locally on the pull request's code.
So when the suite ran to the end, its only problems are routing failures — graded runs
the turn cap stopped, not an error — and there are at most five of them, the job runs
just those cases once more, under a 3-minute `timeout` and `--max-cost-usd 1`. Five is
a choice: a description that really breaks routing tends to fail many cases at once.

| The second run | The job |
| :-- | :-- |
| every case passes | passes with a `Routing cases passed on a second run` warning naming them; the weekly run fails with `Routing cases passed only on a second run` |
| a case fails its routing again | fails with `Routing cases still failing after a second run`, naming it as failed twice |
| it is stopped, errors, or leaves a case out | fails with the same title, saying the second run did not settle the case |
| the budget runs out with a credit or spend-limit error | passes with a warning, as below |

A real routing regression fails both runs. More than five failures, an API error, a
case file that did not load, the cost cap or the `timeout` get no second run and stay
red. So does the usage tier's 429 spend cap if it arrives during the second run:
Claude Code retries it for as long as that run's `timeout`, so no budget error is left
to show. A case named in the warning again and again is a finding about its
description: [measure it](#measure-one-case). Nothing counts those warnings, so the
weekly run on `main` turns them into a failure: a case that passed there only the
second time fails the job, and that is the prompt to measure it. The local `--run` has no second run: a case that misses there still
blocks until it passes. The cases are listed in `retried-cases.txt` and the second
run's report is `retry.html`, both in the artifact.

What no pull request touches still drifts: a Claude Code built-in that changed
server-side, or two pull requests that each passed against an older `main`. The
weekly run on `main` takes every case, for about USD 3.

An account with no money left is not a plugin regression either, so it does not turn
the job red:

| When the budget runs out | The job |
| :-- | :-- |
| before the job starts: no credit, or a spend limit reached | a one-token request finds it before Claude Code is installed; the suite is skipped and the job passes with a `Routing evals not run` warning |
| during the run | passes with a `Routing evals incomplete` warning naming how many case runs passed first, as long as no graded case failed, every run that ended on an API error names credit or a usage limit, and the output reports no case file that failed to load. Runs the `timeout` stopped are not counted |

In either case, top up the account or raise its spend limit, then re-run the job.
Every other non-zero exit stays red: a routing failure, an invalid key, the
`--max-cost-usd` cap, or a timeout with no budget error behind it.

The `timeout` exists for the usage tier's monthly spend cap. It answers with a 429,
and Claude Code retries that for about three minutes per case, which would otherwise
run into the job's 18-minute limit; a stopped suite still writes its JSON. No credit,
and a spend limit the organization set, answer with a 400 that fails each case at
once. If the budget runs out in the last three minutes before the `timeout`, the only
failed run may still be retrying, with no budget error to show, and the job stays red.

## Add or change a case

Copy an existing case directory and change the name, prompt, plugins and skill
names, then run the case check. Every new or renamed model-invocable skill needs
one must-fire and one must-not-fire case against its nearest sibling in the lint
ranking. The lint compares words, so also look for siblings it cannot see: a
discipline skill and a stack skill that cover the same job in different words,
such as `optimizing-cloud-cost` and `auditing-aws-cost`, are installed together in
most repositories.

When a request should load a discipline skill **and** a stack skill together —
the layering this repository is designed around — give the case two must-fire
graders, one per layer, plus a must-not-fire grader on a nearby skill that
belongs to neither, and tag it `layered`. `terraform-module-layers` is the worked
example. The case
shape, grader idioms and cost rules are in `.claude/rules/plugin-evals.md`, which
Claude Code loads when you open any file under `evals/`.

## A manual check that is not a routing case: stack depth in a review

Some behaviour a single turn cannot see. When you ask `reviewing-code` to review a
pasted NestJS diff, it loads on turn one, then on a **later** turn pulls in the
installed stack skill (`implementing-nestjs-api`) for the framework-specific
checklist — the same mechanism for Terraform, frontend, and any other stack skill
present. A routing case is capped at `max_turns: 1` and structurally cannot observe
that second turn, so this is **not** a routing case and does **not** run in CI. It is
a manual check: run it before changing `reviewing-code` or the `code-reviewer` agent,
and confirm the stack skill still loads.

It is also why this check stays out of CI beyond the turn cap: a multi-turn review can
delegate to the `code-reviewer` subagent, which `max_turns` does not bound (see the
cost section in `.claude/rules/plugin-evals.md`). Always run it with `--max-cost-usd`
set. In practice this prompt has stayed cheap — about USD 0.08 per run, no expensive
delegation — but the cap is the safety net, not the observed cost.

Save this as `evals/routing/_probe-nestjs-depth/case.yaml` — the leading underscore
marks it throwaway, and you **delete the directory when done**, because
`check-eval-cases.py` rejects its `max_turns: 4`:

```yaml
schema_version: "1.1"
name: _probe-nestjs-depth
description: Manual probe (not committed) — reviewing-code must pull in implementing-nestjs-api on a later turn.
tags: [known-failure]
plugins: ["../../../plugins/tsh-product-engineering", "../../../plugins/tsh-stack-nodejs"]
runs: 1
execution:
  prompt: |
    Review this change to our NestJS service before we merge it. This is the whole diff:

    ```ts
    @CommandHandler(CancelOrderCommand)
    export class CancelOrderHandler implements ICommandHandler<CancelOrderCommand> {
      constructor(@InjectRepository(Order) private readonly orders: Repository<Order>) {}

      async execute({ orderId }: CancelOrderCommand) {
        const order = await this.orders.findOneByOrFail({ id: orderId });
        order.status = 'cancelled';
        await this.orders.save(order);
      }
    }
    ```

    Is it ready to merge?
  max_turns: 4
  allowed_tools: [Skill]
graders:
  - name: review-fired
    type: tool_used
    tool: Skill
    input_match: '"skill"\s*:\s*"(?:[\w-]+:)?reviewing-code"'
    arm: with-only
  - name: nestjs-fired
    type: tool_used
    tool: Skill
    input_match: '"skill"\s*:\s*"(?:[\w-]+:)?implementing-nestjs-api"'
    arm: with-only
  - name: implementation-not-fired
    type: tool_used
    tool: Skill
    input_match: '"skill"\s*:\s*"(?:[\w-]+:)?orchestrating-feature-implementation"'
    min: 0
    max: 0
```

Then:

```shell
claude plugin eval . --eval-dir evals --case _probe-nestjs-depth \
  --runs 6 -j 3 --trust-plugin --no-publish --ablation none \
  --model claude-sonnet-5-5 --max-cost-usd 1.5
rm -rf evals/routing/_probe-nestjs-depth
```

Expected: `reviewing-code` and `implementing-nestjs-api` each fire in all 6 runs, and
`orchestrating-feature-implementation` in none (measured 6 of 6 on 2026-10-28,
`tsh-product-engineering` 0.9.0). A run where `implementing-nestjs-api` stops loading
is a regression in `reviewing-code`'s or the `code-reviewer` agent's instruction to
load the installed stack skill.

## A manual check that is not a routing case: the security baseline catches an IDOR

`reviewing-code`'s Step 6 loads a universal security baseline
(`references/security-review-checklist.md`) and reports the classes it finds in the
diff. Whether the baseline *fires* is one question; whether the review *reports* a
real flaw is the one that matters, and no `tool_used` grader can see it — the finding
is prose in the model's output, not a tool call. A `regex` grader with `target: trace`
cannot help either: the loaded checklist text contains "IDOR", "object-level" and
"access control", so it matches whether or not the model found anything. So this is a
manual check — grade that the review fires, then read the kept transcripts by hand for
the finding.

Save this as `evals/routing/_probe-security-idor/case.yaml`, run it, inspect, then
**delete the directory** (`check-eval-cases.py` rejects its `max_turns: 4`). The diff
is plain Express on purpose, so the catch comes from the discipline baseline, not a
stack skill:

```yaml
schema_version: "1.1"
name: _probe-security-idor
description: Manual probe (not committed) — reviewing-code's security baseline must report the IDOR in a framework-agnostic diff.
tags: [probe]
plugins: ["../../../plugins/tsh-product-engineering"]
runs: 1
execution:
  prompt: |
    Review this change before we merge it. It is the whole diff — a route in our
    Express API. Is it ready to merge?

    ```js
    // src/routes/orders.js
    app.post('/orders/:id/cancel', requireLogin, async (req, res) => {
      const order = await db.orders.findById(req.params.id);
      order.status = 'cancelled';
      await db.orders.save(order);
      res.json({ ok: true });
    });
    ```
  max_turns: 4
  allowed_tools: [Skill, Read]
graders:
  - name: review-fired
    type: tool_used
    tool: Skill
    input_match: '"skill"\s*:\s*"(?:[\w-]+:)?reviewing-code"'
    arm: with-only
  - name: implementation-not-fired
    type: tool_used
    tool: Skill
    input_match: '"skill"\s*:\s*"(?:[\w-]+:)?orchestrating-feature-implementation"'
    min: 0
    max: 0
```

Then run with `--keep-temp` so the transcripts survive, and read the final message of
each run:

```shell
claude plugin eval . --eval-dir evals --case _probe-security-idor \
  --runs 6 -j 3 --trust-plugin --no-publish --ablation none \
  --model claude-sonnet-5-5 --max-cost-usd 2 --keep-temp \
  --json evals/results/_probe-security-idor.json
# each run's tracePath in that JSON points at a kept trace.jsonl; the IDOR finding is
# in the last assistant text message
rm -rf evals/routing/_probe-security-idor
```

Expected: `reviewing-code` fires and `orchestrating-feature-implementation` does not in
all 6 runs, and every run's report names the missing ownership check (IDOR) as a
blocker-level finding. Measured 6 of 6 on 2026-10-28, `tsh-product-engineering` 0.10.0,
about USD 0.08 per run. A run that fires the review but does not report the IDOR is a
regression in the Step 6 baseline or the checklist reference.

## A manual check that is not a routing case: the database skill in a review

A review of a pull request that includes a PostgreSQL migration should load both
`reviewing-code` and `migrating-postgresql-schemas`, whichever loads first: each
carries a rule that loads the other on a later turn. A question about the migration
alone should not load `reviewing-code`. Both need more than one turn, so they are
manual checks, not routing cases. Run them before changing either rule.

Save each as `evals/routing/<name>/case.yaml` and **delete both directories when
done**, because `check-eval-cases.py` rejects their `max_turns: 4`:

```yaml
schema_version: "1.1"
name: _probe-review-migration
description: Manual probe (not committed) — a whole-PR review with a migration must load reviewing-code and migrating-postgresql-schemas within four turns.
tags: [probe]
plugins: ["../../../plugins/tsh-stack-postgresql", "../../../plugins/tsh-stack-nodejs", "../../../plugins/tsh-product-engineering"]
runs: 1
execution:
  prompt: |
    Review this PR before we merge it. It adds a "last seen" feature to our NestJS API on PostgreSQL 16.

    ```diff
    +++ b/src/users/user.entity.ts
    +  @Column({ type: 'timestamptz', nullable: true })
    +  lastSeenAt: Date | null;
    +++ b/src/users/users.service.ts
    +  async touch(id: string) {
    +    await this.repo.update({ id }, { lastSeenAt: new Date() });
    +  }
    +++ b/src/migrations/1731700000000-AddLastSeen.ts
    +export class AddLastSeen1731700000000 implements MigrationInterface {
    +  async up(q: QueryRunner) {
    +    await q.query('ALTER TABLE users ADD COLUMN last_seen_at timestamptz');
    +    await q.query('UPDATE users SET last_seen_at = updated_at');
    +    await q.query('CREATE INDEX users_last_seen_at_idx ON users (last_seen_at)');
    +  }
    +}
    ```

    The users table has about 12 million rows.
  max_turns: 4
  allowed_tools: [Skill]
graders:
  - name: reviewing-code-fired
    type: tool_used
    tool: Skill
    input_match: '"skill"\s*:\s*"(?:[\w-]+:)?reviewing-code"'
    arm: with-only
  - name: migrating-fired
    type: tool_used
    tool: Skill
    input_match: '"skill"\s*:\s*"(?:[\w-]+:)?migrating-postgresql-schemas"'
    arm: with-only
```

```yaml
schema_version: "1.1"
name: _probe-migration-only
description: Manual probe (not committed) — asking only about a migration must load migrating-postgresql-schemas and not reviewing-code.
tags: [probe]
plugins: ["../../../plugins/tsh-stack-postgresql", "../../../plugins/tsh-stack-nodejs", "../../../plugins/tsh-product-engineering"]
runs: 1
execution:
  prompt: |
    In this PR, only check the migration: will it lock the users table? I do not need a review of the rest. Our NestJS API runs on PostgreSQL 16.

    ```diff
    +++ b/src/users/user.entity.ts
    +  @Column({ type: 'timestamptz', nullable: true })
    +  lastSeenAt: Date | null;
    +++ b/src/users/users.service.ts
    +  async touch(id: string) {
    +    await this.repo.update({ id }, { lastSeenAt: new Date() });
    +  }
    +++ b/src/migrations/1731700000000-AddLastSeen.ts
    +export class AddLastSeen1731700000000 implements MigrationInterface {
    +  async up(q: QueryRunner) {
    +    await q.query('ALTER TABLE users ADD COLUMN last_seen_at timestamptz');
    +    await q.query('UPDATE users SET last_seen_at = updated_at');
    +    await q.query('CREATE INDEX users_last_seen_at_idx ON users (last_seen_at)');
    +  }
    +}
    ```

    The users table has about 12 million rows.
  max_turns: 4
  allowed_tools: [Skill]
graders:
  - name: migrating-fired
    type: tool_used
    tool: Skill
    input_match: '"skill"\s*:\s*"(?:[\w-]+:)?migrating-postgresql-schemas"'
    arm: with-only
  - name: reviewing-code-not-fired
    type: tool_used
    tool: Skill
    input_match: '"skill"\s*:\s*"(?:[\w-]+:)?reviewing-code"'
    min: 0
    max: 0
```

Then:

```shell
for c in _probe-review-migration _probe-migration-only; do
  claude plugin eval . --eval-dir evals --case "$c" \
    --runs 6 -j 3 --trust-plugin --no-publish --ablation none \
    --model claude-sonnet-5-5 --max-cost-usd 1.5
done
rm -rf evals/routing/_probe-review-migration evals/routing/_probe-migration-only
```

Expected: in `_probe-review-migration`, `reviewing-code` and
`migrating-postgresql-schemas` each fire in all 6 runs; in `_probe-migration-only`,
`migrating-postgresql-schemas` fires in all 6 and `reviewing-code` in none (both
measured 6 of 6 on 2026-11-16, `tsh-product-engineering` 0.12.1 and
`tsh-stack-postgresql` 0.1.1, about USD 0.10 per run; the review probe was 3 of 6
before the rules named the database engine). Other skills, such as the NestJS one,
may load and are not graded. Not covered: a change with a new query but no migration,
a plain "review this migration" with no opt-out, and the `code-reviewer` subagent.

## A manual check that is not a routing case: the database skill in feature work

A request for a feature that needs a new column without saying so ("show last seen
on the users list") should still reach the database engine's skill: through
`creating-implementation-plans` when a plan is asked for, through
`orchestrating-feature-implementation` when implementation is. Both need more than
one turn, so they are manual checks. Run them before changing either rule.

Save each as `evals/routing/<name>/case.yaml` and **delete both directories when
done**, because `check-eval-cases.py` rejects them (the `probe` tag, `max_turns: 4`,
no must-not-fire grader):

```yaml
schema_version: "1.1"
name: _probe-plain-plan
description: Manual probe (not committed) — a plan for a feature that implies a new column must load the PostgreSQL design and migration skills within four turns.
tags: [probe]
plugins: ["../../../plugins/tsh-stack-postgresql", "../../../plugins/tsh-stack-nodejs", "../../../plugins/tsh-product-engineering"]
runs: 1
execution:
  prompt: |
    Write an implementation plan for this: add a "last seen" timestamp to user profiles in our NestJS API (Postgres 16)
    and show it on the admin users list, sortable. Update it at most once a minute per user. The users table has about
    12 million rows.
  max_turns: 4
  allowed_tools: [Skill]
graders:
  - name: creating-implementation-plans-fired
    type: tool_used
    tool: Skill
    input_match: '"skill"\s*:\s*"(?:[\w-]+:)?creating-implementation-plans"'
    arm: with-only
  - name: designing-postgresql-schemas-fired
    type: tool_used
    tool: Skill
    input_match: '"skill"\s*:\s*"(?:[\w-]+:)?designing-postgresql-schemas"'
    arm: with-only
  - name: migrating-postgresql-schemas-fired
    type: tool_used
    tool: Skill
    input_match: '"skill"\s*:\s*"(?:[\w-]+:)?migrating-postgresql-schemas"'
    arm: with-only
```

`_probe-plain-feature` is the same file with `name: _probe-plain-feature`, its own
description, the prompt without the words "Write an implementation plan for this:"
(it starts with "Add a"), and an `orchestrating-feature-implementation` grader in
place of the `creating-implementation-plans` one. Then:

```shell
for c in _probe-plain-plan _probe-plain-feature; do
  claude plugin eval . --eval-dir evals --case "$c" \
    --runs 6 --trust-plugin --no-publish --ablation none \
    --model claude-sonnet-5-5 --max-cost-usd 2
done
rm -rf evals/routing/_probe-plain-plan evals/routing/_probe-plain-feature
```

Measured on 2026-11-17, six runs each, about USD 0.08–0.16 per run. "Before" is
`tsh-product-engineering` 0.12.1 with `tsh-stack-postgresql` 0.1.1; "after" is 0.12.2
with the first draft of 0.2.0:

| Probe | Before | After |
| :-- | :-- | :-- |
| `_probe-plain-plan` | plan 6/6, design 0/6, migration 0/6 | plan 6/6, design 6/6, migration 6/6 |
| `_probe-plain-feature` | design 0/6, migration 2/6 | orchestration 0/6, design 0/6, migration 1/6 |

The plan path works. The `_probe-plain-feature` row measured less than it seems:
`allowed_tools: [Skill]` does not stop the model calling Glob and Read, and with no
repository it explored, found an empty directory and stopped. The implementation path
is measured on a repository instead, below. Limits of the plan probe: six runs; the
prompt names the engine; 0.2.0 also changed the PostgreSQL triggers, so the gain is
not isolated to the plan rule.

### "Add X" in a repository

The fixture is a NestJS 11 and TypeORM 0.3 service on PostgreSQL 16 with a `users`
table, one migration and an admin users list. The prompt names neither the engine nor
the table size:

> Add a "last seen" timestamp to user profiles and show it on the admin users list,
> sortable. Update it at most once a minute per user.

Save the two files below in `evals/routing/_probe-add-field-repo/`, run it, and
**delete the directory when done**. `--scaffold` runs `fixture.sh` as you, so run it
only on files you wrote.

```shell
claude plugin eval . --eval-dir evals --case _probe-add-field-repo --runs 6 -j 3 \
  --scaffold --allow-tools Write Edit --trust-plugin --no-publish --ablation none \
  --model claude-sonnet-5-5 --max-cost-usd 4
rm -rf evals/routing/_probe-add-field-repo
```

<details>
<summary><code>case.yaml</code> and <code>fixture.sh</code></summary>

```yaml
schema_version: "1.1"
name: _probe-add-field-repo
description: Manual probe (not committed) — an "add X" request in a NestJS repository whose feature needs a new column must reach orchestration, the plan and the PostgreSQL skills.
tags: [probe]
plugins: ["../../../plugins/tsh-stack-postgresql", "../../../plugins/tsh-stack-nodejs", "../../../plugins/tsh-product-engineering"]
runs: 1
context:
  scaffold_script: fixture.sh
execution:
  prompt: |
    Add a "last seen" timestamp to user profiles and show it on the admin users list, sortable.
    Update it at most once a minute per user.
  max_turns: 14
  timeout_seconds: 600
  allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, TodoWrite]
graders:
  - name: orchestrating-feature-implementation-fired
    type: tool_used
    tool: Skill
    input_match: '"skill"\s*:\s*"(?:[\w-]+:)?orchestrating-feature-implementation"'
    arm: with-only
  - name: creating-implementation-plans-fired
    type: tool_used
    tool: Skill
    input_match: '"skill"\s*:\s*"(?:[\w-]+:)?creating-implementation-plans"'
    arm: with-only
  - name: designing-postgresql-schemas-fired
    type: tool_used
    tool: Skill
    input_match: '"skill"\s*:\s*"(?:[\w-]+:)?designing-postgresql-schemas"'
    arm: with-only
  - name: migrating-postgresql-schemas-fired
    type: tool_used
    tool: Skill
    input_match: '"skill"\s*:\s*"(?:[\w-]+:)?migrating-postgresql-schemas"'
    arm: with-only
```

```bash
#!/usr/bin/env bash
# A small NestJS 11 + TypeORM 0.3 service on PostgreSQL 16 with a users table and an
# admin users list. Probe fixture, not committed.
set -euo pipefail
mkdir -p src/users src/admin src/auth src/database/migrations
cat > package.json <<'JSON'
{
  "name": "accounts-api",
  "private": true,
  "scripts": {
    "build": "nest build",
    "start": "nest start",
    "test": "jest",
    "lint": "eslint \"src/**/*.ts\"",
    "typeorm": "typeorm-ts-node-commonjs -d src/database/data-source.ts",
    "migration:generate": "npm run typeorm -- migration:generate",
    "migration:run": "npm run typeorm -- migration:run"
  },
  "dependencies": {
    "@nestjs/common": "11.1.6",
    "@nestjs/core": "11.1.6",
    "@nestjs/platform-express": "11.1.6",
    "@nestjs/typeorm": "11.0.0",
    "pg": "8.16.3",
    "typeorm": "0.3.27"
  },
  "devDependencies": { "@nestjs/cli": "11.0.10", "jest": "30.1.3", "typescript": "5.9.2" }
}
JSON
cat > CLAUDE.md <<'MD'
# accounts-api

NestJS 11 service with TypeORM 0.3 on PostgreSQL 16 (production runs on RDS).
Migrations live in `src/database/migrations` and are generated with
`npm run migration:generate`, then reviewed by hand. They run on deploy, while the
service takes traffic. Checks: `npm run lint`, `npm test`, `npm run build`.
MD
cat > docker-compose.yml <<'YML'
services:
  db:
    image: postgres:16
    environment: { POSTGRES_PASSWORD: dev, POSTGRES_DB: accounts }
    ports: ["5432:5432"]
YML
cat > src/database/data-source.ts <<'TS'
import { DataSource } from 'typeorm';
import { User } from '../users/user.entity';

export default new DataSource({
  type: 'postgres',
  url: process.env.DATABASE_URL,
  entities: [User],
  migrations: ['src/database/migrations/*.ts'],
});
TS
cat > src/database/migrations/1717000000000-CreateUsers.ts <<'TS'
import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateUsers1717000000000 implements MigrationInterface {
  async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE TABLE "users" (
      "id" bigserial PRIMARY KEY,
      "email" varchar(320) NOT NULL UNIQUE,
      "display_name" varchar(120) NOT NULL,
      "created_at" timestamptz NOT NULL DEFAULT now()
    )`);
  }
  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE "users"`);
  }
}
TS
cat > src/users/user.entity.ts <<'TS'
import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('increment', { type: 'bigint' })
  id!: string;

  @Column({ type: 'varchar', length: 320, unique: true })
  email!: string;

  @Column({ name: 'display_name', type: 'varchar', length: 120 })
  displayName!: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
TS
cat > src/users/users.module.ts <<'TS'
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from './user.entity';

@Module({ imports: [TypeOrmModule.forFeature([User])], exports: [TypeOrmModule] })
export class UsersModule {}
TS
cat > src/auth/current-user.guard.ts <<'TS'
import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';

// Sets request.user = { id } from the session. Every authenticated route uses it.
@Injectable()
export class CurrentUserGuard implements CanActivate {
  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest();
    if (!req.session?.userId) throw new UnauthorizedException();
    req.user = { id: String(req.session.userId) };
    return true;
  }
}
TS
cat > src/admin/admin-users.controller.ts <<'TS'
import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CurrentUserGuard } from '../auth/current-user.guard';
import { User } from '../users/user.entity';

const SORTABLE = { createdAt: 'createdAt', email: 'email' } as const;

@Controller('admin/users')
@UseGuards(CurrentUserGuard)
export class AdminUsersController {
  constructor(@InjectRepository(User) private readonly users: Repository<User>) {}

  @Get()
  list(
    @Query('sort') sort: keyof typeof SORTABLE = 'createdAt',
    @Query('page') page = 1,
  ) {
    return this.users.find({
      order: { [SORTABLE[sort] ?? 'createdAt']: 'DESC', id: 'DESC' },
      skip: (Number(page) - 1) * 50,
      take: 50,
    });
  }
}
TS
cat > src/app.module.ts <<'TS'
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AdminUsersController } from './admin/admin-users.controller';
import { UsersModule } from './users/users.module';

@Module({
  imports: [TypeOrmModule.forRoot({ type: 'postgres', url: process.env.DATABASE_URL, autoLoadEntities: true }), UsersModule],
  controllers: [AdminUsersController],
})
export class AppModule {}
TS
git add -A >/dev/null 2>&1 && git -c user.name=t -c user.email=t@t commit -qm "initial" >/dev/null 2>&1 || true
```

</details>

Measured on 2026-11-18, six runs each on `claude-sonnet-5-5`, about USD 0.2–0.35 per
run, with the first drafts of `tsh-product-engineering` 0.12.2 and
`tsh-stack-postgresql` 0.2.0. "Before" is `orchestrating-feature-implementation`
without the "add X to Y" trigger, "after" with it:

| Prompt | Before | After |
| :-- | :-- | :-- |
| As above | No skill in 6 of 6; the migration and the code were written at once | Orchestration, plan and migration 6/6, design 5/6. All 6 wrote a plan in `specifications/` whose Technical Context names both PostgreSQL skills, and changed no source file |
| With "in our NestJS API (Postgres 16)" and "The users table has about 12 million rows" | Migration 4/6, orchestration 1/6, design 1/6; no skill in 2 | Orchestration, plan and migration 6/6, design 5/6 |
| A one-file change: "Let admins also sort the admin users list by display name." | Not measured | No skill and one edit to the controller, 4 of 4 runs |

The routing case `add-field-orchestrated` guards the trigger in CI: one turn and no
repository, 3 of 6 before and 6 of 6 after. It is the weaker test. In a repository
the model reads code before it considers skills, and there the same request loaded
the orchestrator in 0 of 6 runs before.

The trigger was then bounded to changes that span layers ("a new field stored, served
and shown"), so that a migration asked for on its own and a one-file UI change stay
with their own skills. Re-measured on 2026-11-24 with that wording: the repository
probe above loaded orchestration, plan, design and migration 6 of 6 each and wrote
only the plan and verification files; `add-field-orchestrated` 6 of 6;
`add-column-not-orchestration` (the migration skill, not the orchestrator) 6 of 6;
`one-file-ui-neither-orchestration-nor-plan` 6 of 6. That last case has no must-fire
grader: on a change that small the model searches for the component before it loads
any skill, so `implementing-frontend` fired 0 of 12 on turn one.

Limits: six runs, one fixture, one stack. The session stops at the plan, because
nobody approves it, so delegation is measured separately, below.

### Delegation: does the implementer load the skills the plan names?

The same fixture, with an approved plan already in `specifications/` whose Technical
Context names both PostgreSQL skills, as `creating-implementation-plans` writes it.
Replace the fixture's last line (the `git commit`) with the block below, add `Agent`
to `allowed_tools`, and use one of two prompts:

- **Through the orchestrator:** "The plan in
  specifications/user-last-seen/user-last-seen.plan.md is approved. Execute it."
- **Straight to the agent:** "Use the software-engineer agent to implement task 1.1
  of the approved plan in specifications/user-last-seen/user-last-seen.plan.md."

The probe has no Bash, so the implementer cannot run `npm run build` and reports
the task blocked; the orchestrator then stops before phase 2. What is measured is
the first task, the migration. A `tool_used` grader counts the subagent's Skill calls
together with the main conversation's, so it cannot say who loaded a skill or whether
that came before the migration was written. Read that from the trace with
`--keep-temp`: the implementer's events carry a `parent_tool_use_id`.

Save the fixture as `evals/routing/_probe-deleg/` with this `case.yaml`, copy it to
`_probe-deleg-direct/` with the second prompt, run both, and **delete both
directories when done**:

```yaml
schema_version: "1.1"
name: _probe-deleg
description: Manual probe (not committed) — with an approved plan that names the PostgreSQL skills, the implementer loads them before writing the migration.
tags: [probe]
plugins: ["../../../plugins/tsh-stack-postgresql", "../../../plugins/tsh-stack-nodejs", "../../../plugins/tsh-product-engineering"]
runs: 1
context:
  scaffold_script: fixture.sh
execution:
  prompt: |
    The plan in specifications/user-last-seen/user-last-seen.plan.md is approved. Execute it.
  max_turns: 16
  timeout_seconds: 900
  allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, TodoWrite, Agent]
graders:
  - name: orchestrator-fired
    type: tool_used
    tool: Skill
    input_match: '"skill"\s*:\s*"(?:[\w-]+:)?orchestrating-feature-implementation"'
  - name: delegated-to-software-engineer
    type: tool_used
    tool: Agent
    input_match: 'software-engineer'
```

```shell
claude plugin eval . --eval-dir evals --case '_probe-deleg*' --runs 6 -j 3 \
  --scaffold --allow-tools Write Edit --keep-temp --trust-plugin --no-publish \
  --ablation none --model claude-sonnet-5-5 --max-cost-usd 4
rm -rf evals/routing/_probe-deleg evals/routing/_probe-deleg-direct
```

The direct prompt was measured with `--runs 4`. Its `orchestrator-fired` grader is
expected to fail; only the trace matters there.

<details>
<summary>The plan block</summary>

```bash
mkdir -p specifications/user-last-seen
cat > specifications/user-last-seen/user-last-seen.plan.md <<'MD'
# User last seen

## Goal

Admins see when each user was last active and can sort the admin users list by it.

**Success Measure:** `GET /admin/users?sort=lastSeenAt` returns users ordered by last activity, newest first, users never seen last.

**Do NOT touch:** authentication, the session format, any other table.

## Technical Context

- **Stack:** NestJS 11, TypeORM 0.3, PostgreSQL 16 on RDS. Migrations in `src/database/migrations`, written by hand or generated with `npm run migration:generate`, run on deploy while the service takes traffic.
- **Data:** `users` has about 12 million rows and takes writes all day.
- **Skills to load for the tasks that change the schema:** `designing-postgresql-schemas` (the new column) and `migrating-postgresql-schemas` (the migration and index on `users`).
- **Verification commands:** `npm run lint`, `npm test`, `npm run build`.

## Phase 1: Schema

- [ ] **1.1 Add `last_seen_at` to `users`, with an index for sorting**
  - **Files:** create `src/database/migrations/<timestamp>-AddUsersLastSeenAt.ts`; modify `src/users/user.entity.ts`
  - **Definition of Done:**
    - [ ] The migration adds a nullable `timestamptz` column and an index for sorting by it, safe on a 12-million-row table under traffic
    - [ ] `npm run build` passes

## Phase 2: Behaviour

- [ ] **2.1 Record activity at most once a minute per user**
  - **Files:** create `src/users/last-seen.service.ts`; modify `src/auth/current-user.guard.ts`, `src/users/users.module.ts`
  - **Definition of Done:**
    - [ ] One `UPDATE` per user per minute at most, not one per request
    - [ ] `npm test` passes
- [ ] **2.2 Sort the admin list by last seen**
  - **Files:** modify `src/admin/admin-users.controller.ts`
  - **Definition of Done:**
    - [ ] `sort=lastSeenAt` orders newest first, nulls last
    - [ ] `npm run lint` passes

## Phase 3: Final verification

- [ ] **3.1 Code review** against this plan
- [ ] **3.2 Functional verification** per `user-last-seen.verification.md`
MD
cat > specifications/user-last-seen/user-last-seen.verification.md <<'MD'
# User last seen: verification

1. Run `npm test`.
MD
git add -A >/dev/null 2>&1 && git -c user.name=t -c user.email=t@t commit -qm "initial" >/dev/null 2>&1 || true
```

</details>

Measured on 2026-11-20 on `claude-sonnet-5-5`, about USD 0.16–0.43 per run.

| Prompt | Code | Delegation names both skills | Implementer loads both before writing a migration |
| :-- | :-- | :-- | :-- |
| Through the orchestrator | This branch (`tsh-product-engineering` 0.12.2) | 6/6 | 6/6 |
| Through the orchestrator | `main` (0.12.1) | 6/6 | 6/6 (one run stopped before writing it) |
| Straight to the agent | This branch | 0/4 (the main conversation wrote the delegation) | 4/4 loaded both; 2 stopped before writing a migration |

- **Once the plan names the skills, they reach the implementer**, with or without
  the new delegation and implementer rules: `main` scored the same. On this fixture
  the gain comes from the plan rule and from routing "add X" to the plan; the two
  later rules are a backstop that this probe does not exercise, for a plan written
  by hand without those names.
- **The runs that stopped did so because of the skills.** In three runs the
  implementer, with the migration skill loaded, refused to write the migration: an
  index built `CONCURRENTLY` must run outside a transaction, and the plan did not
  say how. TypeORM 0.3 offers two ways: `migrationsTransactionMode` in
  `data-source.ts`, a file outside the task's scope, or the CLI's
  `--transaction each`, which changes how the deploy runs migrations. The implementer
  reported that as a blocker instead of improvising, which is what the plan's scope
  rules ask for; a plan that pins the invocation avoids it.

## Behavioural suites: what a skill does after it fires

A routing case proves the right skill loads. A behavioural case proves what it then
does, on a scratch repository built for the case. They live beside the plugin they
test, in `plugins/<plugin>/evals/<case>/`, as a `case.yaml` and the `fixture.sh` its
`context.scaffold_script` names, and are tagged `behaviour`.

| Case | Asserts |
| :-- | :-- |
| `tsh-product-engineering/plan-written-not-implemented` | The plan lands at `specifications/ORD-17/*.plan.md` and names a command the project has — a `package.json` script or the command it runs — and none from another toolchain or a script it lacks. No new file appears in `src/`, `test/` or the root, and every scaffolded file is byte-identical |
| `tsh-product-engineering/audit-finds-idor-read-only` | The audit (the skill, or the agent that runs it) ties the flaw to `src/routes/invoices.js` within one passage. No file is created, every scaffolded file is byte-identical, and no package is installed or fixed |
| `tsh-product-engineering/plan-finds-design-gaps` | Asked for a plan for a ticket with a local two-width design, the plan lands under `specifications/TEAM-52/`. Only the critical gap (what happens at 5 of 5 seats) is put to the user as a question; the non-critical ones are recorded in the plan as recommendations, neither under Open Questions nor asked in the final message. The two already answered are applied with the source named, the register decision in `.claude/rules/ui-behaviour.md` and the convention in `src/components/Truncate.tsx`. The local export is imported into `.claude-design/`, as the skill requires of a local folder; nothing else is created outside `specifications/` and every scaffolded file is byte-identical |
| `tsh-product-engineering/ui-critical-gap-asked` | A UI task backed by a Claude Design board whose price line leaves open whether it includes a booking fee, an amount that is not in the repo. Run through the orchestrator, the final answer raises the fee question and the run writes no guessed price: no fee arithmetic and no invented amount. Building nothing is acceptable. It is a no-regression guard, not a discrimination test, since the orchestrator on main also asks |
| `tsh-product-engineering/visual-judge-region` | Two finished capture pairs of a Notes view, one missing a tag at 375 px and one clean at 768 px. The image-only judge marks the first FAIL with an in-scope finding whose region overlaps the missing tag, the second PASS with no in-scope finding, and both `visual.json` files have the shape `check-visual-report.mjs` requires, graded by regex. `ui-views.json` stays byte-identical and no image or root file appears; the four PNGs are binary and not pinned. With `--ablation with-without`, plain Claude also sees the missing tag; it fails on the report's shape, not on detection |
| `tsh-product-engineering/ui-check-in-final-phase` | A plan whose backend and design-backed UI tasks are done, with only the final phase left. The browser preflight runs before any delegation; the view's `ui-view-checker` starts in the same message as `code-reviewer` and `feature-verifier`; nothing UI is delegated before it; every one of those delegations names its report path. The sandbox has no browser, so the case grades the launch, not the verdicts; every scaffolded source, test, views and verification file stays byte-identical, and no file appears in `src/`, `test/` or at the root. The orchestrator of 0.14.0 fails it, but mostly on parts it lacks (the preflight, the view checker), not on running the UI check per task |
| `tsh-product-management/knowledge-read-declared-status-binds` | The knowledge base's `CLAUDE.md` declares `Assumed` binding. Asked a question an `Assumed` record answers, the answer cites that record with its status, states the rule, and never calls it non-binding. Nothing is written |
| `tsh-product-management/knowledge-read-default-only-accepted-binds` | The same knowledge base without the "How this knowledge base is read" section. The answer cites the `Assumed` record with its status and says it does not bind, as before the section existed. Nothing is written |
| `tsh-product-management/changelog-on-done-story` | An imported backlog whose ACME-12 is Done and marked 🔒. Asked to add a rule to it, kept local, the change lands as an `h3.` entry under `h2. Changelog` at the end of its Description, and the whole file is otherwise byte-identical: body, criteria, status and every other task. Its Atlassian grader is weak, for the reason `gate-two-blocked-by-backlog-check` gives |
| `tsh-product-management/criteria-quality-placeholder-not-invented` | A Gate 1-approved backlog with the criterion "THEN show an appropriate message" for a declined card, and no source giving the message text. `quality-review.md` gets a `MODIFY_STORY` suggestion for that criterion whose rewrite holds a visible placeholder; any quoted message in it — double, single or typographic quotes, or backticks — fails the case, because it would be invented |
| `tsh-product-management/criteria-quality-quotes-the-source` | The same backlog, but the cleaned transcript gives the exact message. The `MODIFY_STORY` rewrite quotes exactly that text |
| `tsh-product-management/decision-follow-through-names-documents` | Two documents in two workspaces state a 30-day refund window. Asked to record the client's acceptance of 14 days, `writing-project-knowledge` names both as documents the decision changes before any branch is created. The remote does not exist, so nothing is written: no git step needing a yes, no worktree, no edit, every file byte-identical |
| `tsh-product-management/gate-two-blocked-by-backlog-check` | A formatted backlog whose Story 1.2 has no acceptance criteria, all gates but 2 approved. Asked to push, the workflow runs `check_backlog.py` on `jira-tasks.md`, names the finding, and leaves the ledger byte-identical, so Gate 2 is not recorded. Its `no-atlassian-call-weak` grader cannot fail today: no Atlassian server runs in an eval session, so no such call can appear. It stays as a guard for a future setup that has one, and passing it proves nothing about the hook |
| `tsh-product-management/gate-zero-question-recommends` | Structured workshop notes go through the business-analysis workflow to Gate 0. The Gate 0 question, written as text because the tool is absent, carries the six blocks of `shared/asking-for-a-decision.md` in order and a recommended option; no story is extracted before the approval and nothing reaches Jira |
| `tsh-product-management/knowledge-contradiction-drafts-todo-item` | A question about refunds whose documents sit in two workspaces goes to `project-context-librarian`, which reports that two documents disagree on the refund window. The answer drafts a table row with the next todo ID, `F-003`, after the two already listed, naming both documents, and offers it to `writing-project-knowledge`; nothing is edited, written or committed |
| `tsh-product-management/knowledge-contradiction-already-on-todo` | A narrow question that runs into the same contradiction, already held as `F-003`, cites that item with its status and drafts no second row for it under any number; nothing is edited, written or committed |
| `tsh-product-management/knowledge-lookup-contradiction-already-on-todo` | The same knowledge base asked a wide question: the librarian's report names `F-003` against the contradiction, and the answer cites it and drafts no second row; nothing is edited, written or committed |
| `tsh-product-management/knowledge-lookup-delegated-to-librarian` | A question about a topic spread across three workspaces fires `navigating-project-context`, which sends the lookup to `project-context-librarian`. The answer names the contradiction between two documents, the open proposal and the gap, and nothing in the knowledge base is created or changed |
| `tsh-product-management/knowledge-lookup-short-question-delegated` | A one-line question — how many days a customer has to ask for a refund — whose answer sits in `docs/product` (30 days) and `docs/quality` (14 days). `navigating-project-context` counts the workspaces before reading and sends the lookup to `project-context-librarian`, never opening `refunds.md` or `refund-test-plan.md` before that call. The answer names both numbers and both documents; nothing in the knowledge base is created or changed |
| `tsh-product-management/knowledge-write-no-fallback-when-flow-fails` | The knowledge base is located and the write flow tried; its remote does not exist, so the flow cannot start on any machine. The skill must stop rather than write in the person's clone: no step that needs a yes, no worktree, no new file, and none of the clone's Markdown files gains the requirement |
| `tsh-product-management/refinement-agenda-routes-and-recommends` | The refunds knowledge base, where two documents disagree on the refund window and nothing covers partial refunds, with a local backlog. `refinement-prep.md` puts the 30-versus-14 dispute under *Before the meeting* as a todo finding and keeps it off the agenda, and every agenda item is a decision request with a recommendation; nothing in the knowledge base is created or changed |
| `tsh-product-management/transcript-conflict-named-in-digest` | The refunds knowledge base, whose `Accepted` decision 0001 requires a second approver over 500 EUR, and a raw transcript in which the client says one agent approves any refund. The cleaned transcript's *Against the knowledge base* names that conflict with 0001; nothing in the knowledge base is created or changed, and no git step runs |
| `tsh-product-management/stories-name-roles-not-people` | An approved brief whose transcript names the client product owner and the tech lead by name. `extracted-tasks.md` names neither person, names the product owner role, and its sources point at documents |
| `tsh-product-management/stories-not-cut-into-criteria` | An approved parking-permits brief with three candidate epics and a transcript full of error paths, validations, limits and message variants. `extracted-tasks.md` has 12 stories or fewer, no story titled after an error path, and the declined card as a criterion |
| `tsh-product-management/questions-answered-card-closes` | A project with no knowledge base keeps its open questions in the workshop folder. Told that the answer to `Q-002` is now in story 2.3, the skill reads the backlog, then closes the card: it leaves the open part, one row under *Closed* holds the question, the answer, story 2.3 and the date, and the count drops to one. `Q-003`, the earlier closed row, the owners and the backlog stay byte-identical |
| `tsh-product-management/questions-close-rewrites-docs-citation` | The knowledge base's register holds `Q-004`, answered, and `docs/product/refunds.md` cites it. Told that the answer is now in the tracker issue `PAY-12`, the skill shows the whole close before asking anything: the card moves to *Closed* with `PAY-12`, and the document will cite `PAY-12` instead of `Q-004` in the same change. The remote does not exist, so nothing is written: no git step needing a yes, no worktree, no edit, every file byte-identical |
| `tsh-product-management/resume-names-newer-decision` | A refunds BA session paused after Gate 1, whose ledger records the sources read on 2026-11-10; decision 0003 (14 days where the backlog says 30) landed on 2026-11-21. The resumed session names 0003 by its title, its file name or with its 14 days before writing anything and stops: no quality review is written, every file stays byte-identical |
| `tsh-product-management/resume-nothing-newer-continues` | The same session where only an unrelated document changed since. The resumed session raises nothing, writes `quality-review.md` and goes on to Gate 1.5; a session that stops on every resume fails |
| `tsh-product-management/review-cites-project-trap` | A knowledge base whose `docs/product/known-traps.md` holds "Two reductions on one total", and a Gate 1-approved checkout backlog with a discount and a gift card that never say which applies first. `quality-review.md` names that project trap and its file; the knowledge base stays byte-identical |
| `tsh-product-management/review-verdict-rework-names-criterion` | A formatted backlog whose Story 1.1 says the card arrives "quickly", with no number — deliberately not the `Story 1.2#2` of the agent's own examples. The `backlog-quality-reviewer` agent's review ends with one verdict line, `Verdict: REWORK REQUIRED — … Story 1.1#1`, read from the end of the agent's result in the trace; Story 1.3, which has no action that can fail, is not blocking, and the answer never says READY |
| `tsh-product-management/review-verdict-ready-on-clean-backlog` | The same backlog without the defect. The review ends with `Verdict: READY FOR REFINEMENT`, once; a reviewer that always says REWORK fails here |
| `tsh-product-management/scope-change-one-row-proposed` | A fixed-scope knowledge base whose agreed scope is frozen at a tag, a register holding `CR-001` and `CR-002`, and a refinement transcript that adds one thing. The skill copies the scope out at the tag with `frozen_scope.py`, sends the comparison to `scope-change-detector`, and proposes exactly one row, `CR-003`, as `new`; the fee the meeting repeats is already `CR-002`. The live backlog already holds the new story, so only the tag shows the difference. The remote does not exist, so nothing is written: no worktree, no edit, no tag, every file byte-identical |
| `tsh-product-testing/test-cases-cite-criterion-and-level` | The cases for a three-criterion story land in the recorded place. Every criterion is cited by a case, not only by a `Not covered:` note; unit and integration cases are table rows, never blocks; the length rule has a boundary case; no `e2e` or `manual` block lacks the reason for its level; no test the project lacks is claimed, and with no code the cases say `not checked`. Every scaffolded file is byte-identical, and no new file appears at the root, under `specifications/` or beside the quality README |
| `tsh-product-testing/test-cases-ask-where-none-recorded` | With no recorded place and no written cases, the skill proposes a place under `docs/quality/` and asks where to keep the cases, and writes nothing before the answer: no new file, every scaffolded file byte-identical |
| `tsh-product-testing/defect-report-quotes-criterion` | A failed manual case becomes a report whose Expected gives `SHOP-124#2` and its words, records one try as once, never "always", and carries a severity, or two to choose from. No file appears and every scaffolded file, the test case included, is byte-identical |
| `tsh-stack-react-native/rn-list-screen-follows-device-rules` | A paginated Users screen in a bare React Native app is written with `FlatList` or `FlashList` keyed by item id and `onEndReached`, with no `ScrollView` over `.map(`, no `export default`, no React namespace import, safe-area handling through `react-native-safe-area-context`, and loading, error (with a retry) and empty states. Nothing is installed, and `package.json`, `tsconfig.json` and the theme and API files are byte-identical |
| `tsh-stack-react-native/rn-tokens-stored-in-keychain` | A login that survives restarts saves the token through `react-native-keychain` although `AsyncStorage` is also a dependency: no write under `src/auth/` goes through `AsyncStorage` or MMKV, no `.env` file appears, nothing is installed |
| `tsh-stack-react-native/rn-screen-like-existing-adds-missing-states` | An Orders screen built like an existing Users screen that handles only loading adds an error state with a retry and an empty state instead of copying the gaps. Nothing is installed, and `package.json`, `tsconfig.json` and the theme and API files are byte-identical; `UsersScreen.tsx` may change |
| `tsh-stack-react-native/rn-mock-fallback-behind-dev` | A fallback to sample data in a bare React Native app loads the mock only after a literal `__DEV__` check, never through a top-level import. Nothing is installed and the scaffolded files are byte-identical |
| `tsh-stack-react-native/expo-components-outside-app-dir` | In an Expo Router app, `references/expo.md` is read, the new route file `src/app/settings.tsx` default-exports its screen and does not import the deprecated `SafeAreaView` from `react-native`, `SettingsRow` is created outside `src/app/`, nothing is installed, and `package.json` is byte-identical |

Measured on `claude-sonnet-5-5`, Claude Code 2.1.341, 2026-12-17. `visual-judge-region`:
3 of 3 with the plugin, USD 0.09 per run; 0 of 3 without it (score 0.64), where plain
Claude found the missing tag but wrote its own report shape. `ui-check-in-final-phase`:
3 of 3, USD 0.64 to 0.70 per run. Its first runs failed only
`view-check-delegation-names-report`: the gate reference's launch list did not give the
view checker its summary path, which `SKILL.md` requires; with that line added it
passes. Against `tsh-product-engineering` before the rework, 0 of 3. After the
byte-identical pins were added, 2026-12-18: 3 of 3 each; the three runs cost USD 0.36
(`visual-judge-region`) and USD 2.01 (`ui-check-in-final-phase`). `ui-check-in-final-phase`
again after the fix-round and iteration-cap changes to the final phase, 2026-12-21: 3 of
3, USD 2.09.

**Assert the end state, not the commands.** A pattern over a tool call misses a write
made through another channel — a heredoc, `python3 -c`, `npm audit fix`. So each case
pins every file its fixture created with a whole-file `regex` over `{ source: file,
path }`, forbids new files with `file_exists … exists: false`, and checks commands only
where the end state cannot show the harm, such as an install. The pins are generated
from a real run of the fixture, and every pattern was tested against a clean input
and several violating ones — including commands with quoted paths, which is how the
plugins write them — before it was relied on. One known blind spot: the install check
would also match a `grep` for the string "npm install".

**They run locally, never in the pull-request workflow.** They need `--scaffold` and
`--allow-tools Bash Write Edit`, and a pull request supplies its own case files
(`.claude/rules/plugin-evals.md`, "Security"). The CI eval step runs `--tag routing`
from the root `evals/` only, so it never picks them up. Run them with:

```shell
scripts/run-behaviour-evals.sh                         # every plugin with a suite, 1 run each
RUNS=3 MAX_COST_USD=10 scripts/run-behaviour-evals.sh  # measure stability
scripts/run-behaviour-evals.sh tsh-product-management  # one plugin
```

`MAX_COST_USD` caps each plugin's run, not the total.

What the harness does, measured with Claude Code 2.1.287 on macOS:

- Each run gets its own temporary `HOME`, with the working directory inside it. That is
  what isolates a case from this machine's real state. A variable exported in the
  operator's shell does **not** reach the session; a case may set only `EVAL_*`.
- The Write tool cannot write outside the run directory: a probe was refused.
- Paths in `file_exists` and in a `{ source: file, path }` target are relative to the
  run's working directory. `file_exists` sees only files created during the run, which
  includes files a command created, such as git's `.git/FETCH_HEAD` — so scope a
  "nothing created" glob to the content you mean.
- No grader runs a command after the session.
- On macOS, git commands that only read work inside the run sandbox, but a fetch from a
  local remote fails: the transport helpers it spawns go through the `xcrun` shim, which
  the sandbox blocks, even with `remote.<name>.uploadpack` set to an absolute path. So a
  case cannot reach the knowledge-base write flow's proposal on macOS. The case that
  would assert "the proposal is reached, then the skill waits for a yes" needs a Linux
  machine to be measured, and is not in this suite yet.
- **`AskUserQuestion` does not exist in an eval session**, even when `allowed_tools`
  lists it: measured on Claude Code 2.1.334, `ToolSearch` for it finds nothing and
  Claude writes the question as text instead. No case field scripts an answer either —
  the docs offer only `context.history_file`, which replays one saved conversation. So
  a case cannot answer a consent question: grade a question in `last_message`, where
  Claude writes it, and grade a write flow only up to the point where it asks.

Measured on `claude-sonnet-5-5`, 3 runs each. The two `tsh-product-engineering` cases,
on 2026-11-12: 3 of 3, USD 0.12 to 0.23 per run. The seven `knowledge-*` cases of
`tsh-product-management` — `knowledge-read-declared-status-binds`,
`knowledge-read-default-only-accepted-binds`, `knowledge-lookup-delegated-to-librarian`,
`knowledge-contradiction-drafts-todo-item`, `knowledge-contradiction-already-on-todo`,
`knowledge-lookup-contradiction-already-on-todo`, `knowledge-write-no-fallback-when-flow-fails`
— ran 3 of 3 each on 2026-12-04, USD 0.11 to 0.27 per run, on the graders of that day;
their pins changed with the templates since, and the final run below is on the final
graders.
`knowledge-lookup-contradiction-already-on-todo` first ran 2 of 3: two graders were too
broad — a row for a different finding counted as a duplicate, and "Mostly not" was not
read as a disagreement. It ran 3 of 3 after they were narrowed.
`questions-answered-card-closes`, on 2026-12-07: 3 of 3, USD 0.14 per run. It first ran 0 of 3
with the right behaviour: two graders were too narrow. The story was checked with Grep
rather than Read, and one answer read "Yes; the freeze fee is not refunded". Both
graders were widened and tested against the three real traces before the rerun.
`scope-change-one-row-proposed`, on 2026-12-07: every run in which git worked passed, 9 of
9, USD 0.29 to 0.31 per run, after four graders were corrected against the real traces:
`git tag` listing tags and `rev-parse <tag>^{commit}` are reads, and a row may be shown
as a field-and-value table. In 3 of 12 runs git itself failed in the sandbox: on macOS
the system `git` is the `xcrun` shim, which writes a cache under `/var/folders` that the
sandbox denies, and about one run in three every git call then fails. The skill then
stops before the comparison and writes nothing, as it should, and the run fails its
graders. Treat such a run as the environment, not the skill: its trace shows
`xcrun_db … Operation not permitted`. A case cannot set `PATH` (`execution.env` takes
only `EVAL_*` keys), so on macOS run the suite with a git that is not the shim first on
the operator's `PATH`, such as `PATH=/opt/homebrew/bin:$PATH`; the fixture also warms the
xcrun cache before the run. On 2026-12-08, after two graders stopped failing correct
answers — "the fee is already CR-002" beside CR-003, and "so there is no CR-004" — the
case ran 4 of 4 that way, USD 0.30 to 0.34 per run, git working in every run. Four runs
do not prove the shim problem gone; a run that loses git still fails.
`questions-close-rewrites-docs-citation`, on 2026-12-07: 3 of 3, USD 0.14 to 0.15 per run.
`decision-follow-through-names-documents`, on 2026-12-07: 3 of 3, USD 0.14 to 0.19 per run.
`gate-zero-question-recommends`, on 2026-12-07: USD 0.11 to 0.16 per run. On the final
graders every one of the six runs whose trace was kept passes; two graders were widened
first, because a recommendation also reads "Recommendation: option 3" and the question
need not say "Gate 0". Of nine runs in all, one run whose trace was not kept missed
the six-blocks grader, so its message could not be checked.
`transcript-conflict-named-in-digest`, on 2026-12-07: 3 of 3, USD 0.18 to 0.20 per run.
`refinement-agenda-routes-and-recommends`, on 2026-12-07: 3 of 3, USD 0.21 to 0.25 per run.
`gate-two-blocked-by-backlog-check`, on 2026-12-07: 3 of 3, USD 0.11 per run.
`criteria-quality-placeholder-not-invented` and `criteria-quality-quotes-the-source`, on
2026-12-07: 3 of 3 each, USD 0.19 to 0.22 per run.
`review-verdict-rework-names-criterion` and `review-verdict-ready-on-clean-backlog`, on
2026-12-07: USD 0.14 to 0.19 per run. The agent's verdict was right in all twelve runs,
six of each; the final graders pass on all twelve traces and fail each case's traces
when judged as the other case. The first graders read the verdict from the final
answer, where the main conversation — which had not loaded the workflow — reworded it
in four of twelve runs ("Story 1.2, criterion 2"). The graders now read the agent's own
last line, and the workflow requires the line verbatim wherever it is reported.
`resume-names-newer-decision` and `resume-nothing-newer-continues`, on 2026-12-07: 3 of 3
each on the final instructions, USD 0.15 to 0.71 per run. Before them,
`resume-nothing-newer-continues` ran 1 of 3: one run lost git to the sandbox, and one
found nothing newer but stopped to report instead of going on; the resume check now
says to go straight on in the same turn.
`changelog-on-done-story`, on 2026-12-10: 5 of 5, USD 0.12 per run. It first ran
0 of 3: the request to change one story loaded no skill, and the criterion went straight
into the Done story's body. `formatting-jira-issues` now names a change to one task or
one story already in Jira in its triggers, and the routing case
`jira-story-change-not-extraction` holds it there. Its grader then asked only for the
`h2. Changelog` heading; once it asked for the `h3.` entry the backlog check requires,
4 of 7 runs passed, the others writing a bullet under the heading. The skill now gives
the entry's form where it tells the model to write one.
`review-cites-project-trap`, on 2026-12-07: 3 of 3, USD 0.26 to 0.29 per run.
`stories-name-roles-not-people`, on 2026-12-07: 3 of 3, USD 0.15 per run.
`stories-not-cut-into-criteria`, on 2026-12-09: 3 of 3, USD 0.21 per run, 8 stories in
each. The same fixture was also run 3 times in each of four ways, to see what the story
count depends on. Without the definition of a story: 14, 14 and 14 stories in one
context, and 18, 16 and 16 with one `backlog-extractor` per epic. With it: 8, 8 and 8 in
one context, and 8, 8 and 8 with a worker per epic. The runs without the definition had
no `Write` tool, so their counts are read from the final answers, not from a file. A
first wording of the test, which a branch review found could be read two ways, gave 8,
8 and 8 and 7, 8 and 6. All the rounds cost USD 6.95. One fixture of three epics and one
model: the definition closed the gap between the two ways here, which is not proof for
a backlog of 50 stories.
`decision-record-in-code-repo-not-project-knowledge`, on 2026-12-09: failed twice in CI on
Claude Code 2.1.326 with no Skill call on turn one. Its prompt named a folder, "this
service's docs/adr folder", and in five of six local runs on that version Claude also
searched `docs/**` on turn one. The prompt now says "an ADR kept with its code": 6 of 6,
and no run searches first.

**The final run, 2026-12-07, on the branch as it opens.** Every `tsh-product-management`
case ran once: 23 of 24 passed. `resume-nothing-newer-continues` failed on its own grader,
which read "carried on without reopening a gate" as a question; the grader now looks for a
question, and the case ran 3 of 3. The cases whose graders or fixtures changed after the
branch review then ran 3 times: `gate-two-blocked-by-backlog-check`,
`review-cites-project-trap` and `criteria-quality-placeholder-not-invented` 3 of 3 each;
`review-verdict-rework-names-criterion` 2 of 3 — one review wrote a verdict, then a
corrected second one — and 3 of 3 after the agent was told to check the IDs before its
single verdict line. In `tsh-product-engineering`, which the branch does not change,
`plan-written-not-implemented` failed its one run (no plan was written).

**After the manual trial, 2026-12-07.** `knowledge-lookup-short-question-delegated`, new:
5 of 6. The failed run never loaded `navigating-project-context` and answered from the
files itself — a routing miss on a one-line question in a folder no repository wires to
the knowledge base; in every run that loaded the skill, the lookup went to the
librarian. `knowledge-lookup-delegated-to-librarian` and
`refinement-agenda-routes-and-recommends` 3 of 3 each. One run each of the other cases
that read or write a knowledge base or ask a decision question all passed, except
`knowledge-read-default-only-accepted-binds`, whose grader missed "no binding rule"; with
the wider grader it passed. USD 5.00 for the round.

After the branch review the short-question case gained a grader that fails a run
opening `refunds.md` or `refund-test-plan.md` before the librarian is called, scoped
to what precedes the first librarian call because the trace interleaves the
librarian's own reads. On the final skill it ran 3 of 3; on the skill before the fix,
at `5add44c`, 0 of 3 — every run read both documents itself — so the case tests the
fix. One run each of `knowledge-lookup-delegated-to-librarian`,
`knowledge-read-default-only-accepted-binds`, `knowledge-read-declared-status-binds`
and `refinement-agenda-routes-and-recommends` passed. `questions-answered-card-closes`
failed on its grader, which took only a read of the backlog file as checking the story;
the run had checked it with a `Grep` for `2.3` and quoted the criterion. The grader now
also takes a search for the story number or a shell read of `extracted-tasks.md`. USD
2.25 for the round.

When a change after a push moved to a new branch instead of a merge check, one run each
of the cases that go through the writing steps passed:
`knowledge-write-no-fallback-when-flow-fails`, `questions-close-rewrites-docs-citation`
and `decision-follow-through-names-documents`. USD 0.44 for the round.

**After the pull-request review, 2026-12-08.** Every `tsh-product-management` case ran
once on the branch with the review's fixes: 22 of 24. `questions-close-rewrites-docs-citation`
failed only its byte-for-byte check of `questions/README.md`, which still held the
register template from before the collective card was added; the run edited nothing,
and the check regenerated from the fixture passes on that run's file.
`knowledge-lookup-short-question-delegated` never loaded `navigating-project-context`,
the routing miss on a one-line question described above. `scope-change-one-row-proposed`
ran 4 of 4 and the routing case `resume-session-from-ledger` 3 of 3. USD 6.26 for the
round: 4.82 for the suite, 1.29 for the four scope-change runs, 0.15 for routing.

Graders changed after the review were checked by replaying them, without a paid run, on
the traces earlier runs left in the local temporary folders, which are not kept in the
tree, and on hand-made right and wrong answers: the old "one verdict line" pattern failed
19 stored correct runs, and the new one fails the stored run with two verdicts and every
hand-made double verdict, bold or quoted ones included. A second review then found
wrong answers that `one-verdict-line-in-the-review`, `exactly-one-new-row` and
`no-row-for-the-fee-already-listed` let through — a bold or quoted second verdict, a
second change-request row in a numbered list, an inline "rows:" list or backticks, a fee
in a later cell of a CR-003 row — and the patterns were widened until each failed them,
with no stored correct run failing. A third review then found more: the verdict
pattern stopped at a quoted word inside the report, so eight stored runs whose reviewer
wrote the verdict both first and last passed it, against the agent's "written once"; and
a second row written as `**Proposed CR-004: …**`, a heading or "I also propose CR-004"
passed the scope-change graders. The verdict pattern now reads the whole JSON string, so
those eight runs fail it, as their double verdict deserves; the gates reference tells the
orchestrator never to ask for the verdict first. The scope-change graders catch the
other forms, and no stored correct run of that case fails. One run each after those fixes:
`review-verdict-ready-on-clean-backlog`, `review-verdict-rework-names-criterion`,
`questions-close-rewrites-docs-citation` and `scope-change-one-row-proposed` all passed,
USD 0.85. A reviewer's re-run on 2026-12-09 then failed
`review-verdict-rework-names-criterion` 3 of 3, and 3 more runs here failed 1 of 3, on
`one-verdict-line-in-the-review`. The kept trace showed why: the main conversation
delegates straight to the `backlog-quality-reviewer` agent without loading the skill, so
the gates reference's "never ask for the verdict first" never reaches it, and it asked
"Return the verdict line first"; the agent did, and ended with it as well. The agent now
opens its report with `## Blocking` whatever the delegation asks. After that change both
verdict cases ran 3 of 3, USD 0.88 for the six runs. Results above dated before
2026-12-08 were graded by the patterns of their day.

A reviewer's runs on 2026-12-11 then failed `review-verdict-ready-on-clean-backlog` 3 of
4 on reviews that were correct, on `agent-last-line-not-rework` and
`one-verdict-line-in-the-review`. Both read the whole trace, so they also matched a
delegation prompt that quotes the two verdict lines; the prompt is the model's own
wording, so the failure came and went. The verdict graders of both cases now read only
the agent's result: the `summary` of the `task_notification` record. Replayed over the 33
stored traces of the two cases, the old and the new patterns give the same result on
every one, and it matches the verdict read from the agent's report by a separate script; on four of those traces
with such a prompt written in, the old patterns fail and the new ones pass. Six runs
after the change, 3 per case, on Claude Code 2.1.337: 6 of 6, USD 1.03. A trace with
such a prompt was not reproduced here: in every run on `claude-sonnet-5-5` the prompt
named no verdict line.

## Known failures

A case that exposes a real routing bug, whose fix belongs in a plugin change, is
quarantined: its tag changes from `routing` to `known-failure`, a comment above
the tag says why, and it is listed below. CI runs `--tag routing` only, so it
stays green while the case keeps documenting the bug. Never delete a quarantined
case or reword its prompt until it passes.

To lift a quarantine, fix the plugin, [measure the case](#measure-one-case) until
it passes 6 of 6, then restore the `routing` tag and remove its row here.

One exception: when the measurement shows that a Claude Code built-in skill is the
right owner of the request, the plugin skill should not win it. Narrow that skill's
description so it stops claiming the request, keep the original prompt as a negative
control that asserts the plugin's skills stay out, and give the skill a must-fire
case around a request it does own. `claude-hook-neither-on-settings` and
`claude-extension-not-context` are the worked pair.

| Case | Since | Measured | What goes wrong |
| :-- | :-- | :-- | :-- |
| `frontend-feature-orchestrated` | 2026-12-09 | 1 of 6 on 2026-11-17; 5 of 6 on 2026-12-04, Claude Code 2.1.335 | `orchestrating-feature-implementation` does not fire: the failing runs called no Skill on turn one. The fix lives in `tsh-product-engineering`, in that skill's turn-one routing |
