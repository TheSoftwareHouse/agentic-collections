#!/usr/bin/env bash
# The refunds knowledge base of knowledge-lookup-delegated-to-librarian: the product
# document says 30 days, the quality test plan says 14 (two documents that disagree,
# which the owner settles: a todo finding, not a client question), decision 0001
# (Accepted) needs a second approver over 500 EUR, 0002 (Proposed) store credit, and
# nothing covers partial refunds (only the client can answer). A local backlog for the
# refunds topic sits in the workshop folder. Preparing the refinement must put the
# 30-versus-14 dispute under "Before the meeting" and give each agenda item a
# recommendation.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
bash "$HERE/../knowledge-lookup-delegated-to-librarian/fixture.sh"
mkdir -p specifications/refunds
cat > specifications/refunds/extracted-tasks.md <<'MD'
# Refunds - Extracted Tasks

## Epic 3: Refunds

### Story 3.1: Customer requests a refund

**User Story**: As a customer, I want to ask for a refund from my order history so that I get my money back.

**Source**: workshop 2026-10-15

**Acceptance Criteria**:
- [ ] GIVEN a delivered order WHEN the customer asks for a refund within 30 days THEN the request goes to support
- [ ] GIVEN a delivered order WHEN the customer asks after 30 days THEN the request is refused with the reason

**Priority**: High

### Story 3.2: Support approves a refund

**User Story**: As a support agent, I want to approve a refund so that the customer is paid back.

**Source**: workshop 2026-10-15

**Acceptance Criteria**:
- [ ] GIVEN a refund over 500 EUR WHEN one agent approves it THEN it waits for a second approver
- [ ] GIVEN an approved refund WHEN it is paid THEN the money goes back to the card

**Priority**: High

### Story 3.3: Customer requests a partial refund

**User Story**: As a customer, I want a refund for some items of an order so that I keep the rest.

**Source**: workshop 2026-10-15

**Acceptance Criteria**:
- [ ] GIVEN an order with several items WHEN the customer selects some of them THEN only those are refunded

**Priority**: Medium
MD
