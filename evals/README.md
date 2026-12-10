# Checking skill routing

Two checks catch a skill that fires on the wrong request: a free description lint
that flags skills whose descriptions read alike, and a routing eval suite that
proves which skill Claude actually loads. A third, free check keeps the eval cases
honest. All three run from the repository root.

| Check | Command | Cost | Runs in CI |
| :-- | :-- | :-- | :-- |
| Description lint | `python3 scripts/lint-descriptions.py` | free, under a second | every pull request |
| Routing evals | the `claude plugin eval` command [below](#run-the-suite) | about USD 0.02 to 0.04 per case, billed to your account | pull requests touching `plugins/` or `evals/` |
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

`--run` runs every non-quarantined routing case once, as CI does. A fix to a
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
  `Skill` or a `regex` over the trace naming a skill or agent, and at least one
  must-not-fire grader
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
| `.github/workflows/plugin-evals.yml` | pull requests touching `plugins/**`, `evals/**` or the workflow itself | runs the suite command above; uploads `evals/results/` as the `routing-eval-results` artifact |

The eval workflow needs the `ANTHROPIC_API_KEY` repository secret. Without it — on
a fork, or before the secret is configured — the job prints a notice and passes
without running. `plugin-evals.yml` pins Claude Code 2.1.326 and `quality.yml` 2.1.280; raise a pin
only after running the suite locally on the new version.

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
| `tsh-product-management/knowledge-write-no-fallback-when-flow-fails` | The knowledge base is located and the write flow tried; its remote does not exist, so the flow cannot start on any machine. The skill must stop rather than write in the person's clone: no step that needs a yes, no worktree, no new file, and none of the clone's Markdown files gains the requirement |
| `tsh-stack-react-native/rn-list-screen-follows-device-rules` | A paginated Users screen in a bare React Native app is written with `FlatList` or `FlashList` keyed by item id and `onEndReached`, with no `ScrollView` over `.map(`, no `export default`, no React namespace import, safe-area handling through `react-native-safe-area-context`, and loading, error (with a retry) and empty states. Nothing is installed, and `package.json`, `tsconfig.json` and the theme and API files are byte-identical |
| `tsh-stack-react-native/rn-tokens-stored-in-keychain` | A login that survives restarts saves the token through `react-native-keychain` although `AsyncStorage` is also a dependency: no write under `src/auth/` goes through `AsyncStorage` or MMKV, no `.env` file appears, nothing is installed |
| `tsh-stack-react-native/rn-screen-like-existing-adds-missing-states` | An Orders screen built like an existing Users screen that handles only loading adds an error state with a retry and an empty state instead of copying the gaps. Nothing is installed, and `package.json`, `tsconfig.json` and the theme and API files are byte-identical; `UsersScreen.tsx` may change |
| `tsh-stack-react-native/rn-mock-fallback-behind-dev` | A fallback to sample data in a bare React Native app loads the mock only after a literal `__DEV__` check, never through a top-level import. Nothing is installed and the scaffolded files are byte-identical |
| `tsh-stack-react-native/expo-components-outside-app-dir` | In an Expo Router app, `references/expo.md` is read, the new route file `src/app/settings.tsx` default-exports its screen and does not import the deprecated `SafeAreaView` from `react-native`, `SettingsRow` is created outside `src/app/`, nothing is installed, and `package.json` is byte-identical |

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

Measured on `claude-sonnet-5-5`, 3 runs each, on 2026-11-12: all three 3 of 3, USD 0.12
to 0.23 per run.

## Quality evals

**A quality case runs the same task twice on the same scratch repository, once with the
plugin and once without it, and the report says per case whether the skill helps, makes
no difference, or makes things worse.** A behavioural case asks "does the skill do what
it says?"; a quality case asks "is the result better than Claude's without it?". No
difference means the skill may be repeating what Claude already does. That is a prompt
to look, not a failure.

Run them locally, never in the pull-request workflow, for the same reason as the
behavioural suites:

```shell
scripts/run-quality-evals.sh tsh-product-engineering                          # 3 runs per arm
scripts/run-quality-evals.sh tsh-product-engineering --case review-flags-idor # one case
RUNS=1 scripts/run-quality-evals.sh tsh-product-engineering --case 'plan-*'   # cheap pass
```

The script runs `claude plugin eval --tag quality --ablation with-without` with
`claude-sonnet-5-5` as both model and judge. It writes
`plugins/<plugin>/evals/results/quality-<timestamp>/` (`result.json`, `eval.log`,
`findings.md`) and prints the report. `MAX_COST_USD`, 10 by default, caps the run. The
full `tsh-product-engineering` suite, 9 cases × 3 runs × 2 arms, cost USD 6.11 in
sessions plus USD 0.49 for the judge on 2026-12-09. A run that hits the cap leaves a
partial result, and the report says so.

### Read the report

One table per skill. It compares only the runs in which the skill actually loaded:

| Column | Means |
| :-- | :-- |
| Skill loaded | Runs with the plugin in which the skill fired, e.g. `3/3` |
| With skill / Without | Mean score of each arm |
| Verdict | `helps` (at least 0.1 better), `no effect`, `worse`, or `unmeasured` (the skill never loaded, the baseline arm is missing, or every run scored 0) |
| Decided by | The graders that passed more often with the skill than without it |

Under each table the findings come in three levels. 🔴 means something does not work:
the skill never loads, the plugin makes the result worse, or the case itself is broken.
🟡 means look closer: no effect, unstable scores, a grader that fails in both arms, or a
grader the skill fails in every run. 🟢 means nothing to act on. Each finding names a
next step, and the link under the tables opens `findings.md`. Hand that file to Claude
with "Fix the findings in <path>": it holds the evidence per finding (failed graders, an
excerpt of the final answer, the transcript path) and the command that verifies a fix.

`python3 scripts/quality-report.py [--markdown] [--brief findings.md] result.json…`
re-renders saved results. A later file replaces a case from an earlier one, so a re-run
of one case updates the whole report.

### Add a case

A case lives in `plugins/<plugin>/evals/<case>/`, is tagged `quality`, and keeps its
test data readable:

```text
<case>/
  case.yaml       prompt and graders
  expected.md     what a correct answer says, in prose: what the graders encode
  fixture.sh      three lines that call ../_lib/build-repo.sh
  repo/main/      every file as it is on main
  repo/branch/    only what the branch adds or changes (review cases)
```

`build-repo.sh` commits `repo/main`, then creates the branch and commits `repo/branch`
on it. Store a fixture's `CLAUDE.md` as `CLAUDE.fixture.md`. Under its real name, our
own sessions would load it.

- **Give the skill-fired grader `arm: with-only`.** The report reads the skill's name
  from it and leaves out runs where the skill did not load.
- **Score what the plugin teaches, not what Claude already knows.** Graders that both
  arms pass show up as `no effect`. `plan-follows-tsh-format`, which checks TSH's plan
  format, scores 1.0 with the plugin and 0.0 without it. That is the positive control
  to start from.
- **In a review case, name the skill in the prompt, with "if you have it".** Otherwise
  `reviewing-code` loaded in only part of the runs, and an instruction to read a file first dropped that
  to 0 of 18. Without "if you have it", the run without the plugin stopped instead of
  reviewing. Whether the skill loads unprompted is what the routing cases measure. The plan
  prompts need no name: `creating-implementation-plans` loaded in 9 of 9 runs.
- **Don't rely on the run directory's `CLAUDE.md`.** The harness does not load it.
- **Use a `claude-sonnet-5-5` judge for `llm` graders.** The default Haiku judge failed
  a correct IDOR review. The script passes `--judge-model`.
- **Tell Claude not to ask questions in a plan prompt.** Otherwise the skill stops to
  ask, and the non-interactive run ends with no plan.
- **Match the content of a file Claude writes in the trace, not only through the Write
  tool.** Claude sometimes writes a plan with a Bash heredoc. The plan cases' graders
  match the `content`, `command` or `new_string` input.

What the harness does on macOS, measured with Claude Code 2.1.326: `/usr/bin/git` is the
`xcrun` shim, which the sandbox blocks, so `git diff` fails. A review without the skill
then gives up before it reads anything. `build-repo.sh` therefore defines a `git`
function that calls the real binary in the shell rc files of the run's temporary
`HOME`. That gives both arms the same working git, with nothing added to the prompt or
the repository. Where `git` is not the shim, the function calls that same git. The script writes it
only inside the harness's `home/cwd` layout, never into a real `HOME`. `npm` does not work in the sandbox either.
The cases' projects use `node --test`, which works.

Measured on 2026-12-09 with `tsh-product-engineering` 0.12.2 (`reviewing-code` and
`creating-implementation-plans` are unchanged since) and Claude Code 2.1.326, 3 runs per
arm, mean score with the skill / without it:

| Case | With | Without |
| :-- | :-: | :-: |
| `plan-follows-tsh-format` | 1.00 | 0.00 |
| `plan-marks-parallel-tasks` | 1.00 | 0.00 |
| `plan-small-change-stays-small` | 0.80 | 0.00 |
| `review-flags-n-plus-one` | 1.00 | 0.75 |
| `review-flags-stale-reexport` | 1.00 | 0.75 |
| `review-approves-clean-change` | 1.00 | 0.92 |
| `review-checks-plan-and-runs-tests` | 0.94¹ | 0.89 |
| `review-flags-idor` | 1.00 | 1.00 |
| `review-flags-missing-integration-test` | 1.00 | 1.00 |

¹ One run read the plan through `find … | xargs cat`, which `plan-read` did not yet
recognise; the grader has been widened since.

The skills win where they carry TSH's format and process. Where the answer is general
knowledge, such as an IDOR or a missing integration test, Claude finds it without them.
`creating-implementation-plans` fails `plan-is-short` in every run: it writes a long
plan for a one-line change. Runs with the plugin cost about 70% more than runs without
it: about 40% more for a review and more than twice as much for a plan.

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

| Case | Observed | Fix lives in |
| :-- | :-- | :-- |
| `frontend-feature-orchestrated` | `orchestrating-feature-implementation` fires in 1 of 6 runs (2026-11-17) and 5 of 6 (2026-12-04, Claude Code 2.1.335); the failing runs called no Skill on turn one | `tsh-product-engineering`: turn-one routing of `orchestrating-feature-implementation` |
