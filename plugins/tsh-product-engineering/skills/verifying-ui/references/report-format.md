# Report format

Return a Markdown report that always contains every section below, in this order,
even for `VERIFICATION NOT RUN`. Never return an empty response: when the flow is
blocked before evidence collection, return this full skeleton with explicit unknowns
marked `UNKNOWN` and an explanation of why.

```markdown
## Verification Result: [PASS | FAIL | VERIFICATION NOT RUN]

### Component

[component or section name]

**Confidence:** [HIGH | MEDIUM | LOW]

### Sources

- Design source: [Figma URL and node, or Claude Design link + version + board, or UNKNOWN]
- Verified page URL: [exact full pinned URL or UNKNOWN]

### Artifact Directory

- Path: [exact `specifications/.../iteration-<N>/` path or UNKNOWN]
- Visual judge: [`visual.json` in that directory — written by the visual judge, never read by you]

### Artifact Status

| Artifact             | Status                    | Path or blocker          |
| -------------------- | ------------------------- | ------------------------ |
| figma-expected.png   | [present/missing/blocked] | [shared path or blocker] |
| actual.png           | [present/missing/blocked] | [path or blocker]        |
| computed-styles.json | [present/missing/blocked] | [path or blocker]        |
| a11y-snapshot.yml    | [present/missing/blocked] | [path or blocker]        |

### Differences

| Property         | Expected (Figma)    | Actual (Implementation) | Severity            |
| ---------------- | ------------------- | ----------------------- | ------------------- |
| [prop or `NONE`] | [expected or `N/A`] | [actual or `N/A`]       | [severity or `N/A`] |

### Clarification Needed

- [content/data differences that may be intentional, or `NONE`]
- [the question: should the observed values remain, or match Figma exactly?]

### Blocker Resolution

- Blocker Type: [none or the specific blocker]
- Blocking Step: [verification process step number or `NONE`]
- Next Required Action: [specific next step for the caller]

### Recommended Fixes

- [specific fix with exact values, or `NONE`]
```

Rules:

- `Design source` names the item's source: the exact Figma URL and node, or the
  Claude Design link, its version and the board. The artifact rows and the
  `Expected` column header (`Expected (Figma)`, or `Expected (board)`) follow that
  source — `figma-expected.png` and `computed-styles.json` for Figma; for Claude
  Design the files listed in [`claude-design-source.md`](./claude-design-source.md).
- The `Visual judge` line only points at `visual.json`: the visual judge's verdict is
  its own, and `merge-verdicts.mjs` combines it with yours. Never quote or weigh it.
- Never omit `Verification Result`, `Component`, `Artifact Directory`,
  `Artifact Status`, or `Blocker Resolution`. If a value cannot be known, write
  `UNKNOWN` and explain why.
- A native iOS item lists `actual-<state>.png` and `hierarchy-<state>.txt` for every
  state, then `device.json`, in `Artifact Status` in place of the three web rows, and
  gives the project, scheme and device as the verified page. No visual judge runs on
  it: its `Visual judge` line is `none (native iOS)`.
- **List ALL differences found across ALL verification categories.** Do not drop
  lower-severity items because critical ones exist — the engineer needs the complete
  list to fix everything in one iteration.
- Include exact values from both Figma and the implementation for every difference.
- `Severity` is `Critical`, `Major` or `Minor`; the `NONE` row has `N/A`. `FAIL` needs
  at least one in-scope Critical or Major row — also a FAIL held only by
  `Clarification Needed`; a `PASS` may carry Minor rows. `Recommended Fixes` holds only
  in-scope Critical and Major ones.
- When the delegation names the task's changed files, add a last column, `Scope`:
  `in-scope` or `out-of-scope` per row ([criteria](./verification-criteria.md#scope)).
  Without the column every row counts as in-scope.
- When `Clarification Needed` is used, keep the overall result `FAIL` until the user
  confirms the content/data differences are acceptable, and do not promote those
  items into `Recommended Fixes` before that confirmation.
- `VERIFICATION NOT RUN` is used whenever the evidence cannot be trusted: capture
  missing or blocked, the Figma reference unavailable, a capture defect, or an
  element under verification left unmeasured. It is not a pass, not a clean fail,
  and never a gate pass. The required action is to obtain or repair the artifacts
  or resolve the blocker, then rerun verification on fresh artifacts.
