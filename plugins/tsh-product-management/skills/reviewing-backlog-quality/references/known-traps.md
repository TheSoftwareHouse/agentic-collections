# Known traps

Defects that once passed a review, kept so later reviews check for them. **Each entry
names the mechanism, not the incident**, so it applies to stories nobody has written
yet: what goes wrong, why a review misses it, and how to check.

A project keeps its own list in its knowledge base — `docs/product/known-traps.md`, or
the file the context map in the knowledge base's `CLAUDE.md` names for known traps —
in the same shape. Read it with this one, and cite a project trap by its heading and
file in the finding it produces.

## An empty search is not evidence of absence

**Mechanism.** A search for one word finds nothing, and the review writes "no story
covers X". The story may cover it in other words — a story about channels may say
"push, e-mail and SMS" and never "channel".

**Check.** Before stating that something is missing, open the stories that could
hold it and cite the file and line that shows the gap. Search for the concept, with
its synonyms. When still unsure, write "to verify", not a claim.

## Jira's length limit is measured after rendering

**Mechanism.** Jira refuses a text field over 32,767 characters, counted after the
local markdown becomes Jira markup, where every link and reference grows. A story that
fits locally can fail at the push.

**Check.** Trust the backlog check's count, and keep a margin: it reports a field over
32,000 characters. The cheapest cut is a repeated citation — cite each source once per
group of criteria, where it carries weight — never a reference's key or a fact.

## A decision parked "for the refinement"

**Mechanism.** "To be settled at the refinement" reads like a resolution. It is a
deferral that comes back weeks later with cold context, often after stories were built
on a guess.

**Check.** A point no source settles is asked now, by
`${CLAUDE_PLUGIN_ROOT}/shared/asking-for-a-decision.md`, or becomes a card in the
open-questions register with what it blocks. Never both, and never a note alone.

## A story goes stale under a sibling

**Mechanism.** A story right when written becomes wrong when a sibling is reworked: an
example the sibling now excludes, a claim about the sibling that no longer holds. A
review of one story cannot see it.

**Check.** After any rework, re-read the stories that cite the changed one, and close an
epic with one pass over all its stories together.

## Stories right alone and wrong together

The other cross-story traps — a retry or time limit one story has and its sibling
lacks, numbers on one screen that do not add up, a race exposed by a removed waiting
step, a mandatory field that skips records loaded at launch — are Pass L's sibling
checks in [analysis-passes.md](./analysis-passes.md).

## Adding a trap

Only a defect that passed a review earns an entry. Write the mechanism and the check,
in the shape above, never the story or the project it happened in. A trap specific to
one project goes to that project's list, through
`/tsh-product-management:writing-project-knowledge`.
