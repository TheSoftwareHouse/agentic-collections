# Writing rules for epics and stories

Small rules a reader notices before a tester does. They hold in `extracted-tasks.md`
and, in Jira's markup, in `jira-tasks.md`.

## Roles, not people

A story, an epic and a criterion name **roles and teams, never people**: "the client
product owner", "the support team", "the tech lead".

- Wrong: "Marta approves the e-mail text" · "to be confirmed with Piotr".
- Right: "the client product owner approves the e-mail text".

One carve-out: a name as sample data inside a UI string — `"Welcome back, Anna"` —
stays. Names belong where who said what matters: cleaned transcripts, question cards,
refinement agendas.

## A source is a document, not a person

`Source` points at the material and the place in it, so the rule above never clashes
with traceability: "workshop 3 transcript, 00:14:20", "intent brief, In scope",
"checkout design, frame Payment". Never "according to Marta".

## Criteria in groups, counted straight through

A story with more than about six criteria groups them under short bold lines — the
form, the rules, errors and limits, permissions — and the criteria keep one count
across the groups: `Story 1.2#5` is the fifth criterion of the story, whichever group
it sits in. A short story needs no groups.

```markdown
**Acceptance Criteria**:

**The form**
- [ ] GIVEN the sign-up page WHEN it opens THEN it shows these fields:
  - e-mail address
  - password
  - marketing consent, unticked
- [ ] GIVEN the form WHEN the e-mail address is already registered THEN the account is not created and the page says so

**Limits**
- [ ] GIVEN five failed attempts in 10 minutes WHEN a sixth is made THEN the form is locked for 15 minutes. See Story 1.4.
```

## Lists as bullets

A list of fields, values or states is a bulleted list under its criterion, never a run
joined by semicolons.

## Cross-references at the end

A reference to another story or a decision goes at the end of the criterion, as one
trailing sentence — "See Story 1.4." — never inside a clause, where it breaks the
sentence a tester reads.

## No commentary on our own analysis

Write what the system does. Leave out remarks about how the backlog was written —
"each criterion is written to be testable", "the risk is stated rather than hidden".
Keep every fact; cut only the commentary.
