# Test-case format

One Markdown file per feature or epic, one section per story, one heading per case.
The worked example below is the skeleton to copy.

## Fields

| Field | Values | Required |
| --- | --- | --- |
| `### TC-<nnn> <title>` | Numbered within the file, never reused. The title reads as a test name, `<behaviour> when <condition>`, so a developer can carry it into a test as it is; no criterion ID in it | yes |
| **Criterion** | One or more criterion addresses, `PROJ-123#2` or `Story 1.1#2`; once the story has a Jira key, the key form replaces the story form at the next edit | yes, or **Source** |
| **Source** | `<document, place>` for a case no criterion asks for, such as a business rule or a defect | instead of **Criterion** |
| **Type** | `positive`, `negative`, `boundary` | yes |
| **Level** | `unit`, `integration`, `e2e`, `manual`. `manual` = not automated; every other level = automated at that level | yes |
| **Why this level** | One sentence naming the rule from `choosing-test-level.md`; for `manual`, also why automating it does not pay when it could be automated | yes |
| **Automated by** | `<path:line> — "<test name>"` of a test that exists and was read. Absent on a level other than `manual` = an automation gap | no |
| **Priority** | `critical`, `high`, `medium`, `low`, normally the story's | yes |
| **Check** | One `GIVEN … WHEN … THEN …` sentence, instead of steps | `unit`, `integration` |
| **Preconditions** and **Steps** | A list, then a table of at most 8 steps: `#`, `Action`, `Data`, `Expected result` | `e2e`, `manual` |

A story section starts with `## <story key or Story N.M> <story title>`. A criterion
with no case gets one line under it: `- **Not covered:** PROJ-123#6 — <why; who
covers it instead>`.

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
# Test cases — Sign-up

Stories: Jira SHOP, read 2026-12-08

## SHOP-124 User can register a new account

- **Not covered:** SHOP-124#4 — the e-mail provider has no test sandbox; the PM checks the confirmation e-mail at release

### TC-004 Refuses an e-mail address that is already registered, and creates no second account

- **Criterion:** SHOP-124#2
- **Type:** negative
- **Level:** integration
- **Why this level:** The refusal and the absence of a new account show on the API and in the database; no screen is needed.
- **Automated by:** api/test/sign-up.spec.ts:88 — "refuses a registered e-mail"
- **Priority:** high
- **Check:** GIVEN an account with a@example.com WHEN sign-up is sent with a@example.com THEN 409 with `email_taken`, and the account count is unchanged

### TC-005 Rejects a 7-character password and shows the length rule

- **Criterion:** SHOP-124#3
- **Type:** boundary
- **Level:** unit
- **Why this level:** One validation rule, no I/O.
- **Priority:** medium
- **Check:** GIVEN the password `Abc123!` (7 characters) WHEN it is validated THEN it is rejected with "Use at least 8 characters"; `Abc1234!` (8) is accepted

### TC-006 A new member signs up from the landing page and lands on the dashboard

- **Criterion:** SHOP-124#1, SHOP-124#5
- **Type:** positive
- **Level:** e2e
- **Why this level:** The key path through the screens and the API, checked on every release.
- **Priority:** critical
- **Preconditions:**
  - Staging, an e-mail address with no account
- **Steps:**

| # | Action | Data | Expected result |
| --- | --- | --- | --- |
| 1 | Open the landing page and choose "Sign up" | — | The form shows e-mail, password and consent (unticked) |
| 2 | Fill in and submit the form | new e-mail, `Passw0rd!`, consent ticked | The dashboard opens with the new member's e-mail in the header |
```
