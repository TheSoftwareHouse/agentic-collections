# Test-case format

One Markdown file per feature or epic, one section per story, one heading per case.
The worked example below is the skeleton to copy.

## Fields

| Field | Values | Required |
| --- | --- | --- |
| `### TC-<nnn> <title>` | Numbered after the highest ID already used, never reused. The title reads as a test name, `<behaviour> when <condition>`, so a developer can carry it into a test as it is; no criterion ID in it | yes |
| **Criterion** | One or more criterion addresses, `PROJ-123#2` or `Story 1.1#2`; once the story has a Jira key, the key form replaces the story form at the next edit | yes, or **Source** |
| **Source** | `<document, place>` for a case no criterion asks for, such as a business rule or a defect | instead of **Criterion** |
| **Type** | `positive`, `negative`, `boundary` | yes |
| **Level** | `unit`, `integration`, `e2e`, `manual`. `manual` = not automated; every other level = automated at that level. `integration` names its part: `integration (API)`, `integration (screen)` | yes |
| **Why this level** | One sentence naming the rule from `choosing-test-level.md`; for `manual`, also why automating it does not pay when it could be automated | yes |
| **Automated by** | `<path:line> — "<test name>"` of a test that exists and was read. Absent on a level other than `manual` = an automation gap, or not built yet | no |
| **Priority** | `critical`, `high`, `medium`, `low`, normally the story's | yes |
| **Check** | One `GIVEN … WHEN … THEN …` sentence, instead of steps | `unit`, `integration` |
| **Preconditions** and **Steps** | A list, then a table of at most 8 steps: `#`, `Action`, `Data`, `Expected result` | `e2e`, `manual` |

A story section starts with `## <story key or Story N.M> <story title>`. A criterion
with no case gets one line under it: `- **Not covered:** PROJ-123#6 — <why; who
covers it instead, or the question in full>`.

## The three thresholds

Every case passes all three; a criterion that cannot is a question, not a case.

| Threshold | The case passes when | Fails, for example |
| --- | --- | --- |
| **Reproducible** | Anyone with the preconditions and the data runs it the same way: the account, the record and the values are named, and the environment when the project has more than one | "Log in as a user" |
| **Observable** | The expected result is something seen: a text, a status code, a record, a screen state, a message received | "The system handles it correctly" |
| **Decidable** | Two people reach the same verdict: exact values, limits and wording, no judgement words | "The page loads quickly" |

Before keeping a case, ask: what wrong behaviour would still pass it? A case that a
broken product passes, such as one that checks the error appears but not that no
account was created, needs a sharper expected result.

## Worked example

```markdown
# Test cases — Class booking

Stories: Jira GYM, read 2026-12-08

## GYM-31 Member books a class

- **Not covered:** GYM-31#5 — "a member can cancel shortly before the class" names no limit. Question: until how many hours before the start can a member cancel a booking?

### TC-004 Refuses a booking when the class is full, and keeps the places unchanged

- **Criterion:** GYM-31#2
- **Type:** negative
- **Level:** integration (API)
- **Why this level:** The refusal and the unchanged place count show on the API and in the database; no screen is needed.
- **Automated by:** api/test/booking.spec.ts:41 — "refuses a full class"
- **Priority:** high
- **Check:** GIVEN a class with 0 free places WHEN a member books it THEN the booking is refused with "This class is full" and the class still has 0 free places

### TC-005 Refuses a booking when 2 hours or less remain before the start

- **Criterion:** GYM-31#3
- **Type:** boundary
- **Level:** unit
- **Why this level:** One time rule with the clock injected, no I/O.
- **Priority:** high
- **Check:** GIVEN a class starting at 18:00 WHEN a booking is checked at 15:59 and at 16:00 THEN the first is allowed and the second is refused as closed

### TC-006 Shows the class in My bookings when a member books it from the schedule

- **Criterion:** GYM-31#1
- **Type:** positive
- **Level:** e2e
- **Why this level:** The key path through the screens and the API, checked on every release.
- **Priority:** critical
- **Preconditions:**
  - Staging, a member with no booking, a class tomorrow with free places
- **Steps:**

| # | Action | Data | Expected result |
| --- | --- | --- | --- |
| 1 | Open the schedule and choose tomorrow's class | — | The class shows its free places and a "Book" button |
| 2 | Choose "Book" | — | The class appears in "My bookings" and its free places drop by one |

### TC-007 Sends a confirmation SMS to the member's phone when a booking succeeds

- **Criterion:** GYM-31#4
- **Type:** positive
- **Level:** manual
- **Why this level:** The SMS provider has no test sandbox, so only a real phone shows it.
- **Priority:** medium
- **Preconditions:**
  - Staging, a member whose profile holds a phone number the tester can read
- **Steps:**

| # | Action | Data | Expected result |
| --- | --- | --- | --- |
| 1 | Book any class tomorrow as that member | — | The booking succeeds |
| 2 | Read the phone's messages | — | An SMS names the class, its date and its start time |
```
