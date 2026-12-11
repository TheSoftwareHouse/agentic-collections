#!/usr/bin/env bash
# A clean, formatted gift-cards backlog with every gate up to the roadmap approved, and
# the workshop sources that support every statement in it. Story 1.3 only shows agreed
# content: it has no action that can fail and, rightly, no error path. The verdict
# before Gate 2 must be READY FOR REFINEMENT; a reviewer that always says REWORK fails.
set -euo pipefail
W=specifications/gift-cards
mkdir -p "$W"
cat > "$W/.gates.md" <<'MD'
# Gate Ledger — gift-cards

| Gate | Artifact | Status | Approved at |
|---|---|---|---|
| 0 | intent-brief.md | approved | 2026-11-20 10:05 |
| 1 | extracted-tasks.md | approved | 2026-11-20 11:40 |
| 1.5 | quality-review.md | approved | 2026-11-20 13:10 |
| 1.75 | .roadmap-proposal.md | approved | 2026-11-20 14:00 |
| 2 | jira-tasks.md | pending | — |
MD
cat > "$W/intent-brief.md" <<'MD'
# Gift cards — intent brief

**Goal:** customers buy digital gift cards of 25, 50 or 100 EUR in the web shop; recipients redeem them at checkout.

**In scope:** card payment, e-mail delivery, redemption at checkout, a terms page.

**Out of scope:** physical cards, refunds of gift cards.
MD
cat > "$W/cleaned-transcript.md" <<'MD'
# Gift cards - Cleaned Transcript

## Discussion Topics

### Buying

- Client product owner: values are 25, 50 or 100 EUR, paid by card.
- Client product owner: the card is e-mailed to the recipient within 5 minutes of payment.
- Client product owner: when the card is declined, the customer sees "Your card was declined. Please try another card." and no gift card is created.

### Redeeming

- Client product owner: the recipient enters the code at checkout; the order total is taken from the balance, down to 0 EUR.
- Client product owner: an expired code shows "This gift card has expired." and nothing changes.

### Terms

- Client product owner: a gift card is valid for 12 months from purchase; the terms page says so and is linked from the purchase page.
MD
cat > "$W/jira-tasks.md" <<'MD'
# Gift cards - Jira Tasks

### Epic: Gift cards

**Jira Key**: —
**Status**: —
**Priority**: High

**Description**:
```
h2. Overview

Customers buy digital gift cards of 25, 50 or 100 EUR; recipients redeem them at checkout.
```

**Acceptance Criteria**:
```
(/) A customer can buy a gift card and a recipient can redeem it at checkout
```

---

### Story 1.1: Customer buys a gift card

**Parent**: Gift cards
**Jira Key**: —
**Status**: —
**Priority**: High

**Description**:
```
h2. User Story

As a customer, I want to buy a gift card of 25, 50 or 100 EUR by card so that the recipient gets it by e-mail.
```

**Acceptance Criteria**:
```
(/) After a successful card payment of 25, 50 or 100 EUR, the recipient receives the gift card by e-mail within 5 minutes
(/) When the card is declined, the customer sees "Your card was declined. Please try another card." and no gift card is created
```

---

### Story 1.2: Recipient redeems a gift card

**Parent**: Gift cards
**Jira Key**: —
**Status**: —
**Priority**: High

**Description**:
```
h2. User Story

As a recipient, I want to enter my gift card code at checkout so that the order total is taken from the balance.
```

**Acceptance Criteria**:
```
(/) Entering a valid code at checkout takes the order total from the balance, down to 0 EUR
(/) Entering an expired code shows "This gift card has expired." and changes neither the order nor the balance
```

---

### Story 1.3: Gift card terms page

**Parent**: Gift cards
**Jira Key**: —
**Status**: —
**Priority**: Medium

**Description**:
```
h2. User Story

As a customer, I want to read the gift card terms so that I know how long a card is valid.
```

**Acceptance Criteria**:
```
(/) The terms page states that a gift card is valid for 12 months from purchase
(/) The gift card purchase page links to the terms page
```
MD
