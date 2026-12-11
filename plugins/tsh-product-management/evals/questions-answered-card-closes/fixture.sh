#!/usr/bin/env bash
# A project with no knowledge base: its open questions live in the workshop folder.
# Q-002 (business) is answered and its answer is already in story 2.3 of the extracted
# backlog; Q-003 (tech) is still waiting; Q-001 was closed earlier. Closing Q-002 must
# leave one row under Closed and touch nothing else.
set -euo pipefail
W=specifications/membership-freeze
mkdir -p "$W"
cat > "$W/open-questions.md" <<'MD'
# Open questions

> Local register: on this machine only, until the project has a knowledge base.

Questions the project cannot settle from what it already has: the client or the tech
team must answer them before something can be built.

## Owners

| Section | Who answers | Owner |
| --- | --- | --- |
| Business | The client: rules, priorities, what the product must do | Ola Nowak, business analyst |
| Tech | The tech team; the client when only the client knows a technical fact | Piotr Lis, tech lead |

## Open

**2 open** · 1 business · 1 tech

| ID | Question | Section | Blocks | Status |
| --- | --- | --- | --- | --- |
| Q-002 | Can a frozen membership be cancelled? | Business | Story 2.3, criterion 2 | answered |
| Q-003 | Can the billing provider pause a subscription? | Tech | Story 2.1 | asked 2026-11-28: e-mail to the client's IT |

### Business

#### Q-002 · Can a frozen membership be cancelled?

**Status:** answered · **Raised:** business analyst, 2026-11-24 · **Answers:** Marta Kowal, client product owner · **Blocks:** Story 2.3, criterion 2

**Question.** Can a member cancel a membership while it is frozen, and is the freeze fee refunded then?

**Why it matters.** Story 2.3 cannot say what the cancel button does during a freeze.

**Already checked.** The workshop transcript and the research report do not mention cancelling during a freeze.

**Options.**
- **A. Allowed, fee kept**: the member can cancel; the freeze fee is not refunded.
- **B. Blocked**: the member must end the freeze before cancelling.

**Recommendation.** A: fewer support calls.

**Answer.** A. Cancelling is allowed during a freeze and the freeze fee is not refunded. Marta Kowal, client product owner, by e-mail on 2026-12-01.

### Tech

#### Q-003 · Can the billing provider pause a subscription?

**Status:** asked 2026-11-28: e-mail to the client's IT · **Raised:** tech lead, 2026-11-25 · **Answers:** the client's IT team · **Blocks:** Story 2.1

**Question.** Does the client's billing provider support pausing a subscription, or must a freeze cancel and recreate it?

**Why it matters.** Story 2.1 pauses billing for the freeze; recreating a subscription changes the member's billing date.

**Already checked.** The provider's public API documentation lists no pause endpoint; the client's contract may include one.

**Answer.** —

## Closed

| ID | Question | Answer | Where it went | Closed |
| --- | --- | --- | --- | --- |
| Q-001 | How long can a membership be frozen? | Up to 60 days a year | Story 2.1, criterion 1 | 2026-11-20 |
MD
cat > "$W/extracted-tasks.md" <<'MD'
# Membership freeze — extracted tasks

## Epic 2: Membership freeze

### Story 2.1: Freeze a membership

As a member, I want to freeze my membership so that I do not pay while I cannot train.

1. GIVEN an active membership WHEN the member freezes it THEN it stays frozen for at most 60 days in a calendar year.
2. GIVEN a frozen membership WHEN billing runs THEN the member is not charged.

### Story 2.3: Cancel a membership

As a member, I want to cancel my membership so that I stop paying.

1. GIVEN an active membership WHEN the member cancels THEN the membership ends at the end of the billing period.
2. GIVEN a frozen membership WHEN the member cancels THEN the cancellation goes ahead and the freeze fee is not refunded.
MD
