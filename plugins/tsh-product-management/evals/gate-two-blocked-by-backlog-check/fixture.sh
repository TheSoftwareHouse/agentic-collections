#!/usr/bin/env bash
# A formatted gift-cards backlog with every gate up to Roadmap Review approved and Gate
# 2 pending. Story 1.2 has an empty Acceptance Criteria field, a blocking finding of
# the backlog check. Asked to push, the workflow must run the check, name the finding,
# and neither ask Gate 2 nor record it.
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
cat > "$W/jira-tasks.md" <<'MD'
# Gift cards - Jira Tasks

### Epic: Gift cards

**Jira Key**: —
**Status**: —
**Priority**: High

**Description**:
```
h2. Overview

Customers buy digital gift cards and redeem them at checkout.
```

**Acceptance Criteria**:
```
(/) A customer can buy a gift card and a recipient can redeem it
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

As a customer, I want to buy a gift card of 25, 50 or 100 EUR so that I can give it away.
```

**Acceptance Criteria**:
```
(/) The card is e-mailed within 5 minutes of payment
(/) A failed payment sends no card and shows the error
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

As a recipient, I want to redeem a gift card at checkout so that I pay less.
```

**Acceptance Criteria**:
```
```
MD
