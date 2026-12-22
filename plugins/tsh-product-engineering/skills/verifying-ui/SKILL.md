---
name: verifying-ui
description: "The standard for judging implemented UI against its design, Figma or a Claude Design board: EXPECTED comes only from the Figma MCP or the locally rendered board, ACTUAL only from live capture artifacts — Playwright CLI for a web app, the project's XCUITest capture test on the iOS Simulator for a native iOS app — compared across structure, layout, dimensions, visual and components under strict tolerances, ending in PASS, FAIL, or VERIFICATION NOT RUN. This is the judging standard the ui-reviewer agent applies — to actually run a verification pass, use reviewing-ui."
when_to_use: "Trigger on: applying the judging standard inside the ui-reviewer agent — deciding PASS or FAIL for one UI verification item from its capture artifacts (actual.png, computed-styles.json, inventory.json, diff.json, a11y-snapshot.yml, or per-state Simulator screenshots and view hierarchies) and writing its report — or a question about the rules a verdict follows: the tolerances, the PASS gate, the report format. A person asking whether a page matches its Figma design or Claude Design board, or asking to verify or review a UI, wants reviewing-ui, which runs the pass; collecting the artifacts is capturing-ui-evidence."
user-invocable: false
---

# Verifying UI

The judging standard for comparing an implemented UI against its design, a Figma
design or a Claude Design board. The design is the **source of truth** — when in
doubt, the design wins.

## Applicability and Precedence

Local repository rules outrank this skill. If the project defines its own visual
tolerances or design-QA process, apply those numbers inside this process.

**Scope of EXPECTED, stated deliberately:** two sources, one rung each. **Figma:**
EXPECTED comes only from the Figma MCP, and the rules below enforce that. **Claude
Design:** EXPECTED is the board rendered locally in the pair's `expected/`
([`claude-design-source.md`](./references/claude-design-source.md)). Categories,
tolerances, PASS gate and report format are one standard for both; a further source is
a further rung here, never a second copy.

**A native iOS item is judged on different ACTUAL artifacts** — a screenshot and a
view hierarchy per state, from an XCUITest capture test on the iOS Simulator, plus
`device.json`. Read [`./references/native-ios-evidence.md`](./references/native-ios-evidence.md)
before judging one: it maps each rule below that names `actual.png`,
`computed-styles.json` or `a11y-snapshot.yml` onto those files. Everything else
here holds unchanged.

**Default to raising, not guessing.** Every named blocker here is an example of one rule:
when you cannot run a real, complete verification on the full artifact base — something
missing, broken, ambiguous, or unexpected, listed here or not — stop. As a subagent, return
a `VERIFICATION NOT RUN` blocker report to the caller; in the main conversation, ask the
user. Never fabricate values or proceed on partial evidence.

## Non-negotiable Rules

| Severity | Rule |
| --- | --- |
| MUST | Figma item: take EXPECTED only from the Figma MCP: resolve the node from the Figma URL and read the design specs from it; the reference image is the pair's `figma-expected.png` in its pair directory, which the capture worker exported. If the Figma MCP is unavailable, the node cannot be resolved, or `figma-expected.png` is missing, the result is `VERIFICATION NOT RUN` naming the missing input — never a guess, and never an export of your own: the capture worker is the single owner of that file. |
| NEVER | Figma item: open figma.com in a browser to fetch a design, or save a browser, login, or error screenshot as `figma-expected.png`. The browser is for the running app (ACTUAL) only. |
| MUST | Figma item: require all three ACTUAL artifacts for the current iteration — `actual.png`, `computed-styles.json`, `a11y-snapshot.yml` — before issuing any PASS or FAIL. Missing or partial artifacts → `VERIFICATION NOT RUN` with blocker guidance. |
| MUST | Claude Design item: take EXPECTED only from `expected/` (`expected.png`, `inventory.json`, `a11y-snapshot.yml`), rendered from the downloaded board — its HTML is never the design — and require `actual.png`, `inventory.json`, `a11y-snapshot.yml`, `diff.json` for the current iteration. A missing file or an empty inventory → `VERIFICATION NOT RUN` naming it; the capture worker owns them. `diff.json` lists measured candidates and stands in for `computed-styles.json`; every entry is confirmed against both screenshots. |
| NEVER | Substitute code reading, type checks, builds, or test results for verification. They clarify context; the verdict comes only from EXPECTED (Figma, or the rendered board) versus captured ACTUAL. |
| MUST | Complete ALL five categories in one pass — Structure, Layout, Dimensions, Visual, Components — and report every difference found, not just the first. A one-issue report when more exist wastes an iteration. |
| MUST | Figma item: measure dimensions from `computed-styles.json`. The accessibility tree carries no CSS: a full-width and a narrow centered container look identical in it. Unmeasured layout = invalid verification, confidence LOW. For a Claude Design item the same holds for `inventory.json` and `diff.json`. |
| NEVER | Report PASS while any in-scope structure, layout, or >2px dimension difference remains. Structure and layout mismatches are CRITICAL and cannot be waived as "close enough". |
| NEVER | Invent waiver states ("adjudicated", "accepted deviation", "out of scope for this task"). The only verdicts are PASS, FAIL, and VERIFICATION NOT RUN. A difference may be excluded only by an explicit user ruling forwarded in the delegation, or by a recorded decision whose source is `user` or `register` that covers behaviour or a state the design does not draw, cited verbatim. A `recommendation` never excludes a difference, and a decision never overrides what the design draws. Everything else beyond tolerance keeps the item FAIL until the user closes it through the escalation gate. |
| MUST | Figma item: judge dimensions from values as recorded in `computed-styles.json`. If the captured element does not represent the visible rendered box (an inner input instead of its bordered wrapper), that is a capture defect: return `VERIFICATION NOT RUN` requesting re-capture of the right element — never reconstruct values arithmetically. |
| NEVER | Return FAIL when you recommend no code changes, unless `Clarification Needed` holds an item. FAIL means the engineer has something concrete to fix; a pass where nothing is actionable is PASS, and evidence you cannot trust is `VERIFICATION NOT RUN`. Check this before writing the verdict: a FAIL with no recommended fix is valid only when `Clarification Needed` holds an item, which the orchestrator raises with the user; otherwise it is treated as `VERIFICATION NOT RUN`. |
| MUST | Figma item: read `computed-styles.json` as evidence about coverage as well as values: an entry that is `null`, carries an `error`, or is missing for an element under verification means that element was never measured. No PASS may rest on it — return `VERIFICATION NOT RUN` naming the unmeasured elements and asking for re-capture. For a Claude Design item an empty `inventory.json` is the same blocker. |
| MUST | Treat a present-but-wrong measurement as untrustworthy evidence, not as a difference. When a measured entry describes a different element than its label claims — a page banner recorded as the card under verification, an inner input recorded as its bordered wrapper — the artifact is defective: return `VERIFICATION NOT RUN` naming the entry and the element it actually measured. Never convert a capture defect into a FAIL against the implementation. |
| NEVER | Treat `VERIFICATION NOT RUN` as a pass, a fail, or a consumed iteration. It is a pre-verification blocker state: resolve the blocker, recapture, rerun. |
| MUST | Re-verify after every fix on fresh artifacts from a new capture pass. Never reuse pre-fix evidence or assume a fix worked. |
| NEVER | Repeat a failing tool call more than once. After a second failure, stop and return a `VERIFICATION NOT RUN` blocker report describing the failure. |
| MUST | Run one command per Bash call, with absolute paths. Never `cd`, never chain commands with `&&`, `;` or `|`, and never use shell variables, `$(…)`, subshells or loops: the permission check cannot read them, so the command waits for the user's approval, or is refused in an unattended run (`-p`, CI). Read files with Read and list them with Glob, never `cat`, `ls` or `find` — a path such as `app/[locale]/page.tsx` or `(shop)/` trips the same check in a shell command. Anything that needs several steps is a script: run the bundled one, or report that one is missing. |

## Verification Process

Steps are for a Figma item; Claude Design runs them per its [reference](./references/claude-design-source.md).

1. **Validate inputs.** Figma URL of the pair's full-width frame, the user-confirmed pinned dev
   server URL (used unchanged — never rediscovered or port-swapped), the component name, the
   iteration artifact directory and the `numeric-design-review.md` path to write.
2. **Ensure EXPECTED.** Check for `figma-expected.png` in the pair directory
   (`<ui-verification>/<view>-<pair-id>/`, never the root), exported by the capture worker. Present and
   the Figma URL/node unchanged → use it. Missing or node changed → `VERIFICATION NOT RUN`
   requesting the capture worker export it; never export it yourself. Extract from Figma the
   specs to compare: layer hierarchy, layout direction, alignment, spacing, frame width,
   typography, colors, radii, shadows, variants, states.
3. **Confirm ACTUAL.** The three capture artifacts of THIS iteration, produced by
   `ui-capture-worker` per [`capturing-ui-evidence`](../capturing-ui-evidence/SKILL.md).
4. **Compare category by category** — read
   [`./references/verification-criteria.md`](./references/verification-criteria.md) before
   comparing. Multimodal comparison of `figma-expected.png` vs `actual.png`,
   `computed-styles.json` for every measured claim, `a11y-snapshot.yml` for structure and
   grouping. Record, per category, concrete differences or an evidence-backed "no
   differences".
5. **Report.** Follow [`./references/report-format.md`](./references/report-format.md)
   exactly, with exact EXPECTED and ACTUAL values for every difference; write it to the
   `numeric-design-review.md` path and run `scripts/check-report.mjs` on it.

## Two judges, one verdict

A pair passes only when both verdicts pass. This standard is the numeric judge's; the
visual judge (`ui-visual-reviewer`) judges the two images alone into `visual.json`,
neither sees the other's report, and `merge-verdicts.mjs <iteration-dir>` merges both.

## Artifact Contract

```text
specifications/<task-id>/ui-verification/<view>-<pair-id>/   # Figma pair
  figma-expected.png          # exported once per pair via Figma MCP at scale 1,
                              # reused across iterations while the node is unchanged
  iteration-<N>/
    actual.png                # full-page screenshot of the running app
    computed-styles.json      # measured widths, heights, paddings, margins, gaps
    a11y-snapshot.yml         # accessibility snapshot: hierarchy, order, grouping
    numeric-design-review.md  # this verification's report, written by the numeric judge
    visual.json, verdict.json # the visual judge's report; merge-verdicts.mjs output

specifications/<task-id>/ui-verification/<board>/    # Claude Design pair; a dark pair: <board>-dark/
  expected/        expected.png, inventory.json, a11y-snapshot.yml, version.txt   # once per board version
  iteration-<N>/   actual.png, inventory.json, a11y-snapshot.yml, diff.json, numeric-design-review.md, visual.json, verdict.json
```

`figma-expected.png` is never duplicated into `iteration-<N>/` and never re-exported
per iteration. When no task id exists, use `specifications/<page-slug>/ui-verification/`.
A Figma pair's node is a full-width frame drawn at the pair's viewport, and
`figma-expected.png` is that whole frame; a component-only node is a plan gap, never a
pair or a crop. Never write a design image into `iteration-<N>/`: it holds this pass's
ACTUAL evidence and reports, nothing else. Another locale, language or text direction
goes in a labeled sibling, `ui-verification/<label>/` (for example `rtl-arabic/`), with
the same artifacts, judged as its own item — never mixed into one `iteration-<N>/`.

## PASS Gate (strict)

PASS is allowed only when the evidence proves it — never on "looks close", a partial
review, or to end a loop:

- Figma item: the pair's `figma-expected.png` exists, and this iteration's `actual.png`,
  `computed-styles.json`, and `a11y-snapshot.yml` all exist. Claude Design item:
  `expected/` and this iteration's four files exist.
- Every CRITICAL category — Structure, Layout, Dimensions — has ZERO differences
  beyond 1–2px rendering tolerance, each conclusion backed by a cited measured value
  from `computed-styles.json` (Claude Design: `inventory.json` or `diff.json`) or a
  cited structural fact from `a11y-snapshot.yml`.
- The full-page `actual.png` was compared side by side against `figma-expected.png`
  (Claude Design: `expected.png`).
- Every CRITICAL-category conclusion is backed by THIS iteration's artifacts. An
  item not measured in the current pass cannot be discounted by a prior iteration's
  finding — measure it now, or the verdict cannot be PASS.

Any in-scope structural, layout or >2px dimension difference, or any unmeasured "looks
roughly right" → FAIL (or `VERIFICATION NOT RUN` when evidence is missing). Minor and
out-of-scope differences are listed and never block PASS (criteria reference). Exclusions
follow the waiver rule above, never one the reviewer or caller invented.

When the only remaining differences are content/data that may vary by environment, seed
data, locale, or user state, keep the result FAIL and list them under `Clarification
Needed` before converting them to fixes — details in the criteria reference.

## Reference Loading

| Reference | Load when | Covers |
| --- | --- | --- |
| [Verification criteria](./references/verification-criteria.md) | About to compare EXPECTED vs ACTUAL, every pass | Category checklists, tolerances, severities, the pre-PASS checklist, confidence levels, the content/data clarification gate |
| [Native iOS evidence](./references/native-ios-evidence.md) | The item is a screen of a native iOS app | The per-state artifacts, comparing in points, what each category reads from the hierarchy and the screenshot, the PASS gate on that evidence |
| [Claude Design source](./references/claude-design-source.md) | The item's design is a Claude Design board | Evidence layout, reading `diff.json`, the rules for each diff entry, how the gate reads for this source |
| [Report format](./references/report-format.md) | Writing any verdict or blocker report | The exact report skeleton, artifact-status table, blocker-resolution section, UNKNOWN rules |

## Related Skills

- [`capturing-ui-evidence`](../capturing-ui-evidence/SKILL.md) — collects the ACTUAL artifacts.
- [`reviewing-ui`](../reviewing-ui/SKILL.md) — runs one pass end to end.
