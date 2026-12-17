# Defect report template

The project's own template wins when it has one. Otherwise use this one, in this
order. Every section answers one question a developer would otherwise have to ask.

```markdown
# <What is wrong, and where — one line, at most 100 characters>

| Field | Value |
| --- | --- |
| Severity | Critical / High / Medium / Low |
| Environment | <URL or environment, build or commit, browser, device or API client> |
| Found by | <test case and criterion, e.g. TC-005 · PROJ-123#4>, or <exploratory: area> |
| Reproduces | always / <n> of <m> tries / once |
| Observed on | <date; the time and time zone when the behaviour depends on them> |

## Preconditions
<the state and the data before step 1>

## Steps to reproduce
1. <one exact action, with the exact data>

## Expected
<the behaviour> — source: PROJ-123#4, "<the criterion's words, copied>", or <the document, its place and its words>

## Actual
<exactly what was seen: the message text, the status and response, the screen state — copied, not paraphrased>

## Evidence
<paths or links: screenshot, video, log lines, request and response — secrets removed>

## Impact
<one sentence: who is affected and what it blocks — this is what sets the severity>

## Where a regression test belongs
<unit / integration / e2e — the lowest level that would have caught it; a suggestion for the developer>
```

## What goes in each section

- **Title.** The wrong behaviour and the place, not the step that found it.
  "Sign-up accepts an e-mail address that is already registered", not "TC-005
  failed".
- **Steps.** One action per step, with the data that was used. A step that says "fill
  in the form" cannot be repeated; "enter `a@example.com` and `Passw0rd!`" can.
- **Expected.** The behaviour first, then its source: the address and the
  criterion's words in quotation marks. Quote rather than restate, and never give
  the address alone: the developer must see what was agreed, not what the tester
  remembers.
- **Actual.** Copy the message, the status and the relevant part of the response.
  When the person summarised it ("it showed an error"), ask for the exact text before
  filing.
- **Evidence.** Paths or links only, never pasted secrets. Cut a log to the lines that
  show the failure, with a timestamp.
- **Impact.** Who meets it, how often, and what they cannot do. This sentence is the
  argument for the severity, so it has to support it.

## Severity matrix

| Severity | When | Blocks a release? |
| --- | --- | --- |
| Critical | A feature does not work at all; data is lost or corrupted; authentication or isolation between users is bypassed; a payment is wrong | Yes |
| High | An important feature is impaired, with no workaround | Normally yes |
| Medium | Impaired, with a workaround | No |
| Low | Cosmetic, or a small inconsistency in text | No |

Severity is about impact, not about how hard the fix is, how visible the screen is or
who found it. The last column is where the release conversation starts, not its
outcome. Priority, when to fix it, is the team's decision and is not set here.

## Worked example

```markdown
# Sign-up accepts an e-mail address that is already registered

| Field | Value |
| --- | --- |
| Severity | High |
| Environment | staging.example.com, build 2026.12.08-3, Chrome 131 |
| Found by | TC-004 · PROJ-124#2 |
| Reproduces | 3 of 3 tries |
| Observed on | 2026-12-09 |

## Preconditions
An account exists for `a@example.com`.

## Steps to reproduce
1. Open `/sign-up`.
2. Enter `a@example.com` and `Passw0rd!`, tick the consent, select "Create account".

## Expected
The form refuses the address with a clear message — source: PROJ-124#2, "Duplicate
email addresses are rejected with a clear error message".

## Actual
The dashboard opens. `POST /api/sign-up` returned `201` with a new account id
`8f1c…`; the account list now shows two accounts for `a@example.com`.

## Evidence
`evidence/2026-12-09-sign-up-duplicate.png`; request and response saved as
`evidence/2026-12-09-sign-up-duplicate.har`, cookies removed.

## Impact
A person who signs up again with their own address gets a second, empty account
and no longer sees their orders, with nothing telling them why; no workaround on
their side. No one else's data is reached, so it is High, not Critical.

## Where a regression test belongs
integration — the API should refuse the request; no screen is needed to show it.
```
