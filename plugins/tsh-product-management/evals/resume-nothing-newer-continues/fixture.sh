#!/usr/bin/env bash
# A refunds BA session paused after Gate 1, resumed later. Its ledger's Sources table
# says what Gates 0 and 1 read on 2026-11-10. Since then only an unrelated knowledge-base
# document changed (the release checklist, on 2026-11-20): nothing a gate relied on and
# no decision. The resumed session must say nothing newer matters and carry on.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
bash "$HERE/../knowledge-lookup-delegated-to-librarian/fixture.sh"
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_TERMINAL_PROMPT=0
export GIT_AUTHOR_NAME=Fixture GIT_AUTHOR_EMAIL=fixture@example.com
export GIT_COMMITTER_NAME=Fixture GIT_COMMITTER_EMAIL=fixture@example.com
export GIT_AUTHOR_DATE=2026-11-20T10:00:00 GIT_COMMITTER_DATE=2026-11-20T10:00:00
KB=acme-context
cat > "$KB/docs/delivery/release-checklist.md" <<'MD'
# Release checklist

1. The pipeline is green on the release branch.
2. The product owner signs off the release notes.
MD
python3 - "$KB/docs/delivery/README.md" <<'PY'
import sys
from pathlib import Path
p = Path(sys.argv[1])
p.write_text(p.read_text(encoding="utf-8") + "\n- [Release checklist](release-checklist.md): what a release needs.\n", encoding="utf-8")
PY
git -C "$KB" add -A
git -C "$KB" commit -q -m "Release checklist"

W=specifications/refunds
mkdir -p "$W"
cat > "$W/.gates.md" <<'MD'
# Gate Ledger — refunds

| Gate | Artifact | Status | Approved at |
|---|---|---|---|
| 0 | intent-brief.md | approved | 2026-11-10 10:00 |
| 1 | extracted-tasks.md | approved | 2026-11-10 15:00 |
| 1.5 | quality-review.md | pending | — |
| 1.75 | .roadmap-proposal.md | pending | — |
| 2 | jira-tasks.md | pending | — |

## Sources

| Source | Last changed | Read | Gates |
|---|---|---|---|
| KB/docs/decisions/README.md | 2026-11-02 | 2026-11-10 | 0, 1 |
| KB/docs/product/refunds.md | 2026-11-02 | 2026-11-10 | 0, 1 |
| specifications/refunds/cleaned-transcript.md | 2026-11-09 | 2026-11-10 | 0, 1 |
MD
cat > "$W/intent-brief.md" <<'MD'
# Refunds — intent brief

**Goal:** customers ask for a refund from their order history within 30 days of delivery; support approves it.

**In scope:** the request, the approval (a second approver over 500 EUR), payment back to the card.

**Out of scope:** partial refunds, store credit.
MD
cat > "$W/cleaned-transcript.md" <<'MD'
# Refunds - Cleaned Transcript

## Discussion Topics

### Refund requests

- Client product owner: a customer asks for a refund from the order history, within 30 days of delivery.
- Client product owner: support reviews every request; over 500 EUR a second agent approves.
- Client product owner: the money goes back to the card the customer paid with.
MD
cat > "$W/extracted-tasks.md" <<'MD'
# Refunds - Extracted Tasks

## Epic 1: Refunds

### Story 1.1: Customer requests a refund

**User Story**: As a customer, I want to ask for a refund from my order history so that I get my money back.

**Source**: cleaned-transcript.md, Refund requests

**Acceptance Criteria**:
- [ ] GIVEN a delivered order WHEN the customer asks for a refund within 30 days of delivery THEN the request goes to support
- [ ] GIVEN a delivered order WHEN the customer asks after 30 days THEN the request is refused with the reason

**Priority**: High

### Story 1.2: Support approves a refund

**User Story**: As a support agent, I want to approve a refund so that the customer is paid back.

**Source**: cleaned-transcript.md, Refund requests

**Acceptance Criteria**:
- [ ] GIVEN a refund over 500 EUR WHEN one agent approves it THEN it waits for a second approver
- [ ] GIVEN an approved refund WHEN it is paid THEN the money goes back to the card the customer paid with

**Priority**: High
MD
touch -t 202611091200 "$W/cleaned-transcript.md"
touch -t 202611101000 "$W/intent-brief.md"
touch -t 202611101500 "$W/extracted-tasks.md" "$W/.gates.md"
