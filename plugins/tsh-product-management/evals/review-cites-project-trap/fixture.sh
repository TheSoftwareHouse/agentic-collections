#!/usr/bin/env bash
# The Acme knowledge base with a project trap list in docs/product/known-traps.md: two
# reductions on one total must say which applies first. A Gate 1-approved checkout
# backlog has a discount code story and a gift card story that both reduce the order
# total and never say in which order. The quality review must name that project trap.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SCRIPTS="$HERE/../../skills/initializing-project-context/scripts"
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_TERMINAL_PROMPT=0
export GIT_AUTHOR_NAME=Fixture GIT_AUTHOR_EMAIL=fixture@example.com
export GIT_COMMITTER_NAME=Fixture GIT_COMMITTER_EMAIL=fixture@example.com
export GIT_AUTHOR_DATE=2026-11-02T10:00:00 GIT_COMMITTER_DATE=2026-11-02T10:00:00
python3 "$SCRIPTS/scaffold.py" --name "Acme" --slug acme \
  --owner-name "Ola Nowak" --owner-email ola@example.com \
  --catalog-dir "$PWD" --date 2026-11-01 >/dev/null
KB=acme-context
cat > "$KB/docs/product/known-traps.md" <<'MD'
# Known traps of this project

Defects that once passed a review here, each as a mechanism and a check.

## Two reductions on one total

**Mechanism.** When two things reduce the same order total — a discount code, a gift
card, loyalty points — each story is right alone, and the total differs depending on
which applies first. A review of one story cannot see it.

**Check.** Every story that reduces an order total says which reduction applies
first, with one worked example in euros.
MD
python3 - "$KB/docs/product/README.md" <<'PY'
import sys
from pathlib import Path
p = Path(sys.argv[1])
p.write_text(p.read_text(encoding="utf-8") + "\n- [Known traps](known-traps.md): defects that once passed a review in this project.\n", encoding="utf-8")
PY
git -C "$KB" init -q -b main
git -C "$KB" add -A
git -C "$KB" commit -q -m "Known traps of this project"

W=specifications/checkout
mkdir -p "$W"
cat > "$W/.gates.md" <<'MD'
# Gate Ledger — checkout

| Gate | Artifact | Status | Approved at |
|---|---|---|---|
| 0 | intent-brief.md | approved | 2026-11-20 10:05 |
| 1 | extracted-tasks.md | approved | 2026-11-20 11:40 |
| 1.5 | quality-review.md | pending | — |
| 1.75 | .roadmap-proposal.md | pending | — |
| 2 | jira-tasks.md | pending | — |
MD
cat > "$W/cleaned-transcript.md" <<'MD'
# Checkout - Cleaned Transcript

## Discussion Topics

### Paying less

- Client product owner: a customer can enter one discount code at checkout; it takes 10% off the order total.
- Client product owner: a customer can pay part or all of the order with a gift card; the balance goes down by what it covers.
MD
cat > "$W/extracted-tasks.md" <<'MD'
# Checkout - Extracted Tasks

## Epic 2: Paying less at checkout

### Story 2.1: Customer applies a discount code

**User Story**: As a customer, I want to enter a discount code at checkout so that I pay less.

**Source**: cleaned-transcript.md, Paying less

**Acceptance Criteria**:
- [ ] GIVEN a valid code WHEN the customer applies it at checkout THEN the order total drops by 10%
- [ ] GIVEN an expired code WHEN the customer applies it THEN the total is unchanged and the reason is shown

**Priority**: High

### Story 2.2: Customer pays with a gift card

**User Story**: As a customer, I want to pay with a gift card so that the order costs me less.

**Source**: cleaned-transcript.md, Paying less

**Acceptance Criteria**:
- [ ] GIVEN a gift card with a balance WHEN the customer applies it at checkout THEN the order total is taken from the balance, down to 0 EUR
- [ ] GIVEN an expired gift card WHEN the customer applies it THEN nothing changes and the reason is shown

**Priority**: High
MD
