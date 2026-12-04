---
name: repairing-project-context-links
description: "Finds and repairs broken references in a project's `<project>-context` knowledge base — relative links that no longer resolve, filenames that are not kebab-case, and markdown tables that render wrongly — using the repository's own checker scripts. Use when those scripts report violations, before opening a pull request there, or after moving or deleting documents."
when_to_use: "Trigger on: 'check the links', 'fix the docs' in a `*-context` repository; `check_links.py` or `check_tables.py` reporting failures; a pull request blocked on the quality gate, or a push the knowledge base's pre-push hook refused; after renaming or deleting documents; a table that renders with shifted columns."
---

# Repairing project-context links

Detection is deterministic and belongs to the scripts the context repository ships.
Repair needs judgment and that is the job here.

## Procedure

**Step 1 — Locate the knowledge base and open a branch.** Read
`${CLAUDE_PLUGIN_ROOT}/shared/locating-project-context.md`, resolve and sync **KB**,
then follow its §3 steps 1–2: `python3 ${CLAUDE_PLUGIN_ROOT}/shared/write_worktree.py
start "<KB>" docs/fix-links`, created only after the person answers `Create`. Call it
**W** and make every change under W, never in KB itself.

**Step 2 — Detect.** From W:

```shell
python3 scripts/check_links.py
python3 scripts/check_tables.py
```

Each line is `file:line: problem`. Fix nothing before the whole list is in front of
you — one rename usually explains several failures. A `FAIL: nothing to check` means
the corpus is empty or unreadable, not clean: report it and stop.

**Step 3 — Diagnose each broken link, in this order.**

1. **Moved or renamed.** Search the corpus for the basename. One plausible candidate
   means re-point the link. Several means read the surrounding sentence to choose; if
   it is still ambiguous, ask.
2. **Deleted on purpose.** Nothing matches and version control shows a deletion. The
   reference is stale: remove the link, keeping the sentence readable, or point it at
   the successor the deletion names.
3. **Never existed.** No match anywhere. Usually a planned document or a mistake. If
   it is a list entry, drop it. If the document is genuinely planned, leave plain text
   without a link.

A heading link — `#section` or `file.md#section` — reported with "no such heading" points
at a heading that was renamed or removed. Search the target file for the section's
current heading and re-point the fragment; if the section is gone, link the file
without a fragment, or follow case 2 or 3 above.

A link from `docs/` into `todo/` is not broken but forbidden: a document never points
at a finding nobody has decided. Remove the link and keep the sentence readable.

**Step 4 — Fix naming violations.** Rename to kebab-case **and** update every file
that referred to the old name, in the same change.

**Step 5 — Fix tables.** Pad the short row to the header's cell count, remove the
blank line inside the table, add the missing blank line after it, or escape a content
pipe as `\|`. Never fix a ragged row by deleting a column from the header.

**Step 6 — Verify, then commit and push only on a yes.** Re-run both scripts from W
until clean. Then §3 steps 4–5 of the shared guide: show the change, ask `Commit`, and
on yes run `python3 ${CLAUDE_PLUGIN_ROOT}/shared/write_worktree.py commit "<W>"
--message "docs: repair links and tables" --yes`; then ask `Push`, and on yes run
`python3 ${CLAUDE_PLUGIN_ROOT}/shared/write_worktree.py push "<W>" --yes`. Report per
finding: what was broken, which of the three cases it was, and what you did. List
anything left unresolved and why, and name the branch the fixes are on.

## Rules

| Severity | Rule |
| --- | --- |
| NEVER | Create an empty placeholder file, or delete a document, just to make a link resolve. |
| NEVER | Change a document's meaning while fixing its references. |
| MUST | Update every referrer when renaming a file, in the same change. |
| MUST | Re-run both scripts and show them clean before reporting. |
| MUST | Ask when two candidate targets are equally plausible, rather than guessing. |
