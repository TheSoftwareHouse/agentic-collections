#!/usr/bin/env bash
# A Gate 1-approved gift-cards backlog whose Story 1.1 says the customer sees "an
# appropriate message" when the card is declined. No source — backlog, brief,
# transcript — gives the text of that message. The quality review must rewrite the
# criterion with a visible placeholder for the text, never an invented message.
set -euo pipefail
W=specifications/gift-cards
mkdir -p "$W"
cat > "$W/.gates.md" <<'MD'
# Gate Ledger — gift-cards

| Gate | Artifact | Status | Approved at |
|---|---|---|---|
| 0 | intent-brief.md | approved | 2026-11-20 10:05 |
| 1 | extracted-tasks.md | approved | 2026-11-20 11:40 |
| 1.5 | quality-review.md | pending | — |
| 1.75 | .roadmap-proposal.md | pending | — |
| 2 | jira-tasks.md | pending | — |
MD
cat > "$W/intent-brief.md" <<'MD'
# Gift cards — intent brief

**Goal:** customers buy digital gift cards in the web shop and send them by e-mail.

**In scope:** fixed values of 25, 50 and 100 EUR; payment by card; e-mail delivery.

**Out of scope:** physical cards, refunds of gift cards.
MD
cat > "$W/cleaned-transcript.md" <<'MD'
# Gift cards - Cleaned Transcript

## Discussion Topics

### Payment

- Client product owner: payment is by card only, through the existing payment provider.
- Client product owner: when the card is declined, the customer must see a message and nothing is charged; the wording comes later from the content team.
- Tech lead: a declined payment never creates the gift card.
MD
cat > "$W/extracted-tasks.md" <<'MD'
# Gift cards - Extracted Tasks

## Workshop Summary

| Field | Value |
|---|---|
| Workshop | gift-cards |
| Source Materials | cleaned-transcript.md, intent-brief.md |

## Epic 1: Buy a gift card

### Epic Delivery Contract

**End-to-End Boundary**: from choosing a value to the e-mail the recipient receives.

### Story 1.1: Customer pays for a gift card

**User Story**: As a customer, I want to pay for a gift card by card so that it is sent to the recipient.

**Source**: cleaned-transcript.md, Payment

**Acceptance Criteria**:
- [ ] GIVEN a chosen value WHEN the customer pays with a valid card THEN the gift card is e-mailed to the recipient
- [ ] GIVEN a chosen value WHEN the card is declined THEN show an appropriate message

**Priority**: High

### Story 1.2: Recipient receives the gift card

**User Story**: As a recipient, I want to receive the gift card by e-mail so that I can use it.

**Source**: cleaned-transcript.md, Payment

**Acceptance Criteria**:
- [ ] GIVEN a paid gift card WHEN the payment is confirmed THEN the recipient receives an e-mail with the card code within 5 minutes
- [ ] GIVEN an e-mail address that bounces WHEN the e-mail is sent THEN the customer is told the card was not delivered

**Priority**: High
MD
