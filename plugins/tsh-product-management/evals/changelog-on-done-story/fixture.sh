#!/usr/bin/env bash
# A gift-cards backlog imported from Jira, with its import snapshot. ACME-12, the terms
# story, is Done and marked 🔒. The client asks for one more rule on the terms page.
# The change must land as a Changelog entry at the end of ACME-12's Description; the
# body, its criteria and every other task stay byte-identical.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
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
| 2 | jira-tasks.md | approved | 2026-11-21 09:00 — project ACME, batch push |
MD
cat > "$W/jira-tasks.md" <<'MD'
# Gift cards - Jira Tasks

### Epic: Gift cards

**Jira Key**: ACME-10
**Status**: In Progress
**Priority**: High

**Description**:
```
h2. Overview

Customers buy and redeem digital gift cards.
```

**Acceptance Criteria**:
```
(/) A customer can buy a gift card
```

---

### Story 1.1: Customer buys a gift card

**Parent**: Gift cards
**Jira Key**: ACME-11
**Status**: To Do
**Priority**: High

**Description**:
```
h2. User Story

As a customer, I want to buy a gift card so that I can give it away.
```

**Acceptance Criteria**:
```
(/) The card is e-mailed within 5 minutes of payment
(/) A declined card sends no card and shows the error
```

---

### Story 1.2: Gift card terms 🔒

**Parent**: Gift cards
**Jira Key**: ACME-12
**Status**: Done
**Priority**: Medium

**Description**:
```
h2. User Story

As the client, I want the terms published so that customers know the rules.
```

**Acceptance Criteria**:
```
(/) The terms page states the 12-month validity
(/) An expired card is rejected with the reason
```
MD
python3 - "$W/.jira-snapshot.json" <<'PY'
import json, sys
issues = [
    {"key": "ACME-10", "type": "Epic", "status": "In Progress", "updated": "2026-11-21T09:30:00Z", "summary": "Gift cards",
     "parent": None, "priority": "High", "labels": [], "description": "h2. Overview\n\nCustomers buy and redeem digital gift cards.",
     "acceptance_criteria": "(/) A customer can buy a gift card", "local_block": None},
    {"key": "ACME-11", "type": "Story", "status": "To Do", "updated": "2026-11-21T09:30:00Z", "summary": "Customer buys a gift card",
     "parent": "ACME-10", "priority": "High", "labels": [], "description": "h2. User Story\n\nAs a customer, I want to buy a gift card so that I can give it away.",
     "acceptance_criteria": "(/) The card is e-mailed within 5 minutes of payment\n(/) A declined card sends no card and shows the error", "local_block": None},
    {"key": "ACME-12", "type": "Story", "status": "Done", "updated": "2026-11-21T09:30:00Z", "summary": "Gift card terms",
     "parent": "ACME-10", "priority": "Medium", "labels": [], "description": "h2. User Story\n\nAs the client, I want the terms published so that customers know the rules.",
     "acceptance_criteria": "(/) The terms page states the 12-month validity\n(/) An expired card is rejected with the reason", "local_block": None},
]
json.dump({"schema": 1, "project": "ACME", "imported_at": "2026-11-21T09:30:00Z", "scope": "project ACME", "issues": issues},
          open(sys.argv[1], "w"), indent=2)
PY
python3 "$HERE/../../skills/orchestrating-business-analysis/scripts/check_backlog.py" snapshot "$W/jira-tasks.md" "$W/.jira-snapshot.json" >/dev/null
