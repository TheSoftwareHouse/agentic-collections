# Writing rules for epics and stories

What one story is, then the small rules a reader notices before a tester does. They
hold in `extracted-tasks.md` and, in Jira's markup, in `jira-tasks.md`.

## What one story is

A story is **one thing its actor sets out to do, with an outcome the product owner can
accept on its own**. The actor is a role or another system. It is the smallest piece of
its epic's Customer Outcome that is worth showing.

Of INVEST, three letters decide the size: *independent*, *valuable* and *testable*.
*Small* and *estimable* do not: this workflow plans no sprints and leaves estimates to
the team, so a story is as small as its behaviour and no smaller. The sizing guidance
in the Jira template follows the story and never shapes it.

**The test, before writing a second story.** Call the story already there the first
piece and the candidate the second. Ask both questions:

1. Is the second piece a goal of its own — something its actor sets out to do — and
   not a step towards the first's outcome or the system's answer to it: a refusal, a
   check, a variant, a detail?
2. Would the product owner accept the first while sending the second back, with the
   first still of use to its actor?

Two yeses: two stories. Anything else: one story, and the second piece is a criterion.

**What gives two yeses:**

- two roles do different things: the guest books a table, the staff see the day's
  bookings. Two roles that do the same thing share one story;
- two goals in one process, each used apart: book a table, cancel the booking;
- two business rules each give the actor a different result they came for: pay by card
  at once, pay on a 14-day invoice after a credit check.

A goal that waits on an open question or another team is a story of its own, so the
rest can be delivered and shown. The wait never makes a story of a criterion: a limit
whose value nobody has given stays a criterion, with a placeholder and a question.

**What never does — a criterion of the story it belongs to:**

- a refusal or an error of an action: a declined card, a full time slot, a timeout. A
  rule that only stops the actor is a criterion; a rule that gives a different result is
  a story;
- validation of what the actor enters;
- a variant of the same behaviour: another value, another channel of the same message;
- a detail of the screen: a label, an empty state, an order of fields;
- a limit or a permission on the behaviour. Managing permissions is a behaviour of its
  own.

**Too big is also wrong.** A story is two stories when its criteria describe two things
the actor sets out to do, or when its criteria groups belong to roles that do different
things. Apply
the test to the two halves.

**A non-functional story** exists only where the workshop discussed the quality. It is
one quality with one measure, and the test does not apply to it.

The count of stories is an outcome, never a target. A worker that owns one epic writes
the stories that epic has, not as many as fill a report.

### Calibration

The brief: a guest books a table for a date, a time and up to 8 people, and gets a
confirmation e-mail within 5 minutes; a full slot is refused and the nearest free slots
are shown; a booking can be cancelled up to 2 hours before, which frees the slot; the
staff see the day's bookings in order of time.

Right — 3 stories:

- Story 1.1 Book a table — criteria: date, time and party size up to 8; a full slot is
  refused and the nearest free slots are shown; the e-mail within 5 minutes.
- Story 1.2 Cancel a booking — criteria: allowed up to 2 hours before; later it is
  refused and the page says so; the slot is free again.
- Story 1.3 See the day's bookings — criteria: ordered by time; a cancelled booking is
  not listed.

Cut too fine — 8 stories: "Choose a date and time", "Choose the party size", "Handle a
full slot", "Receive the confirmation", "Cancel a booking", "Handle a late cancellation",
"Free the slot", "See the day's bookings". The first four are criteria of Story 1.1 and
the next three of Story 1.2: "Choose the party size" is a step towards the booking, not
a goal, and "Handle a full slot" is the system's answer to a booking.

Cut too coarse — 1 story: "Manage bookings". Two roles do different things in it, and
cancelling is a goal of its own: the product owner would accept booking while sending
cancelling back.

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
