# Test-case format

One Markdown file per feature or epic, one section per story. In a section, the
`unit` and `integration` cases are rows of one table, and each `e2e` and `manual`
case is a block of its own, because only those have steps a person or a browser
follows. The worked example below is the skeleton to copy.

## The file

The file starts with a heading and one line saying what was read and when:
`Stories: <where from>, read <date> · Code: <repositories>, read <date>`, or
`Code: none to read`. The `In code` column is true as of that date; a review
(**Review existing cases**) reads the code again and updates both.

A story section starts with `## <story key or Story N.M> <story title>` and one line
`Priority: <priority>`: the story's own. When the stories give none, ask once for
the whole file; with no answer, write `Priority: not given` and order the manual
cases by criterion. Then come the table, the blocks and the `Not covered:` lines.

## Table row: `unit` and `integration`

| Column | Values |
| --- | --- |
| `ID` | `TC-<nnn>`, numbered after the highest ID already used, never reused |
| `Criterion` | One or more criterion addresses, `PROJ-123#2` or `Story 1.1#2`; once the story has a Jira key, the key form replaces the story form at the next edit. For a case no criterion asks for, `Source: <document, place>` |
| `Type` | `positive`, `negative`, `boundary` |
| `Level` | `unit`, or `integration (<part>)`: `API`, `screen` or the project's word for another part, such as `identity provider` |
| `Check` | One `GIVEN … WHEN … THEN …` sentence. Its `THEN` part is the test's name, so a developer can carry it into a test as it is |
| `In code` | One of the values below |

A row's level is its reason: each level is one branch of the decision tree in
[choosing-test-level.md](./choosing-test-level.md). A row at a level higher than
that branch, such as a rule checked through the API because it has no unit of its
own, says why in a short clause after the `Check`.

| `In code` value | When |
| --- | --- |
| `tested: <path:line> "<test name>"` | A test that exists and was read checks this behaviour. Several tests that together check it: each, separated by `; `. A row of a parameterised test (`it.each`, `@ParameterizedTest`): the line of that row, and the name as the runner prints it for that row |
| `gap` | The behaviour is built and no test checks it |
| `not built` | The behaviour is not in the code yet |
| `contradicted: <path:line>, <what differs>` | A test, or the code, expects the opposite of the criterion |
| `not checked` | No code repository could be read |

`In code` says what the code holds, read at the date in the file's header; it is not
a run result, and the file never holds one.

## Block: `e2e` and `manual`

`### TC-<nnn> <title>`, the title reading as a test name, `<behaviour> when
<condition>`, with no criterion ID in it, then these fields:

| Field | Values | Required |
| --- | --- | --- |
| **Criterion** or **Source** | As in the table | yes |
| **Type** | As in the table | yes |
| **Level** | `e2e` or `manual`. `manual` = not automated | yes |
| **Why this level** | One sentence naming the branch of the decision tree; for `manual`, also why automating it does not pay when it could be automated | yes |
| **In code** | As in the table | `e2e` |
| **Priority** | Only when it differs from the story's | no |
| **Preconditions** and **Steps** | A list, then a table of at most 8 steps: `#`, `Action`, `Data`, `Expected result` | yes |

A precondition names the environment only as the project's docs name it, never from
memory or another project; when the docs name none, write `the test environment`
and ask in the handover which one.

## `Not covered:` lines

One line per criterion, after the story's cases:

- No case: `- **Not covered:** PROJ-123#6 — <why; who covers it instead, or the
  question in full>`.
- Cases for a part only: `- **Not covered:** PROJ-123#4, in part — <the part left
  out>: <why, or the question in full>`.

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

Stories: Jira GYM, read 2026-12-08 · Code: api, web, read 2026-12-08

## GYM-31 Member books a class

Priority: high

| ID | Criterion | Type | Level | Check | In code |
| --- | --- | --- | --- | --- | --- |
| TC-004 | GYM-31#2 | negative | integration (API) | GIVEN a class with 0 free places WHEN a member books it THEN the booking is refused with "This class is full" and the class still has 0 free places | tested: api/test/booking.spec.ts:41 "refuses a full class" |
| TC-005 | GYM-31#3 | boundary | unit | GIVEN a class starting at 18:00 WHEN a booking is checked at 15:59 and at 16:00 THEN the first is allowed and the second is refused as closed | contradicted: api/src/booking/window.ts:12, closes 1 hour before the start |
| TC-006 | GYM-31#2 | negative | integration (screen) | GIVEN the API refuses a booking as full WHEN the member chooses "Book" THEN the screen shows "This class is full" and the class stays out of "My bookings" | gap |

### TC-007 Shows the class in My bookings when a member books it from the schedule

- **Criterion:** GYM-31#1
- **Type:** positive
- **Level:** e2e
- **Why this level:** The key path through the screens and the API, checked on every release.
- **In code:** not built
- **Priority:** critical
- **Preconditions:**
  - Staging, a member with no booking, a class tomorrow with free places
- **Steps:**

| # | Action | Data | Expected result |
| --- | --- | --- | --- |
| 1 | Open the schedule and choose tomorrow's class | — | The class shows its free places and a "Book" button |
| 2 | Choose "Book" | — | The class appears in "My bookings" and its free places drop by one |

### TC-008 Sends a confirmation SMS to the member's phone when a booking succeeds

- **Criterion:** GYM-31#4
- **Type:** positive
- **Level:** manual
- **Why this level:** The SMS provider has no test sandbox, so only a real phone shows it.
- **Preconditions:**
  - Staging, a member whose profile holds a phone number the tester can read
- **Steps:**

| # | Action | Data | Expected result |
| --- | --- | --- | --- |
| 1 | Book any class tomorrow as that member | — | The booking succeeds |
| 2 | Read the phone's messages | — | An SMS names the class, its date and its start time |

- **Not covered:** GYM-31#5 — "a member can cancel shortly before the class" names no limit. Question: until how many hours before the start can a member cancel a booking?
```
