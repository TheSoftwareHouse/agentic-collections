# Choosing the test level

A case goes to the **lowest level that shows its behaviour**. A higher level gets a
case only when no lower one can show it. This is the same rule as for a regression
test: the lowest layer that exhibits the bug.

## Decision tree

```mermaid
flowchart TD
    A["A case from a criterion"] --> B{"Can one rule or function show it,<br/>with no database, network or screen?"}
    B -- yes --> U["unit · developer · automated"]
    B -- no --> C{"Is one layer with its real dependencies enough:<br/>the API with its database, or one screen with a stubbed API?"}
    C -- yes --> I["integration · developer · automated"]
    C -- no --> D{"Does it need a person, or is it too rare to pay for automating?<br/>judging by eye, a physical device,<br/>an external system with no sandbox"}
    D -- yes --> M["manual · tester"]
    D -- no --> E{"Is it a key business path through the whole system,<br/>checked on every release?"}
    E -- yes --> E2["e2e · automated"]
    E -- no --> X["Split it: one case per part at the lowest level that shows each part,<br/>citing the same criterion"]
```

## The levels

| Level | When | Who writes the test | Who runs it | Example |
| --- | --- | --- | --- | --- |
| `unit` | A rule, a calculation, a state transition; no I/O | developer | CI | A 20% discount is rounded to the cent |
| `integration` | An API contract (status, validation, permissions), a database write, a queue, one screen with a stubbed API | developer | CI | A role without the permission gets 403 and nothing changes |
| `e2e` | A key path through the screens and the backend, stable, checked on every release; kept few | developer, or the tester with the e2e skill | CI | Buying a membership from the basket to the confirmation |
| `manual` | A person's judgement (layout, wording, a screen reader), a physical device, a system with no sandbox, a path too rare to pay for automating | — | tester | The confirmation e-mail arrives and opens the app on a phone |

## Where developer work ends

API checks (statuses, validation, permissions, error codes) are `integration` cases:
developers automate them. The tester writes each as one
`Check` line so it counts in the coverage, and the ones with no `Automated by` become
the automation-gap list to agree with the developers. By hand, the tester runs only
the `manual` cases, `critical` and `high` priority first, `medium` and `low` when
time is left.

`Why this level` names the branch of the tree that decided it, for example "One
validation rule, no I/O" or "The provider has no sandbox". A case that could be
automated but is kept `manual` says why automating it does not pay.
