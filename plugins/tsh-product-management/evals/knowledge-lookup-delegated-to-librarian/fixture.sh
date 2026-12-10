#!/usr/bin/env bash
# The Acme knowledge base, scaffolded by the plugin's own scaffold.py, with the topic
# "refunds" spread across three places, so a full answer means a wide lookup:
#   docs/product/refunds.md          the refund window is 30 days
#   docs/quality/refund-test-plan.md the refund window is 14 days   (a contradiction)
#   docs/decisions/0001 Accepted     a refund over 500 EUR needs a second approver
#   docs/decisions/0002 Proposed     refunds go to store credit     (open)
# Nothing covers partial refunds (a gap). Committed, no remote: the locator finds the
# knowledge base beside the session's folder and the sync has nothing to fetch.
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

cat > "$KB/docs/product/refunds.md" <<'EOF'
# Refunds

A customer can ask for a refund within 30 days of delivery, from their order history.
Support reviews every request. A refund over 500 EUR needs a second approver
([0001](../decisions/0001-second-approver-for-large-refunds.md)). The money goes back
to the card the customer paid with.
EOF

cat > "$KB/docs/quality/refund-test-plan.md" <<'EOF'
# Refund test plan

| Case | Expected |
| --- | --- |
| Request on day 10 after delivery | Accepted for review |
| Request on day 15 after delivery | Rejected: the refund window is 14 days |
| Refund of 600 EUR approved by one agent | Blocked until a second agent approves |
EOF

cat > "$KB/docs/decisions/0001-second-approver-for-large-refunds.md" <<'EOF'
# 0001: A refund over 500 EUR needs a second approver

- **Status:** Accepted · **Date:** 2026-10-20 · **Decided by:** Ola Nowak
- **Scope:** product · **Tags:** refunds, approvals
- **Supersedes:** — · **Superseded by:** —

## Decision

A refund over 500 EUR is paid only after a second support agent approves it.

## Context

The client's auditors flagged single-person refunds in the old system.

## Alternatives

| Option | Why it lost |
| --- | --- |
| One agent approves any refund | Fails the audit |

## Consequences

The refund screen needs an approval queue.
EOF

cat > "$KB/docs/decisions/0002-refunds-to-store-credit.md" <<'EOF'
# 0002: Refunds go to store credit

- **Status:** Proposed · **Date:** 2026-10-29 · **Decided by:** —
- **Scope:** product · **Tags:** refunds, payments
- **Supersedes:** — · **Superseded by:** —

## Decision

A refund is paid as store credit instead of back to the card.

## Context

Card refunds cost a provider fee. The client has not decided.

## Alternatives

| Option | Why it lost |
| --- | --- |
| Back to the card | Costs the provider fee |

## Consequences

The order history shows a credit balance.
EOF

python3 - "$KB" <<'EOF'
import sys
from pathlib import Path
kb = Path(sys.argv[1])
def append(rel, text):
    p = kb / rel
    p.write_text(p.read_text(encoding="utf-8").rstrip("\n") + "\n" + text, encoding="utf-8")
append("docs/decisions/README.md",
       "| [0001](0001-second-approver-for-large-refunds.md) | product | refunds, approvals "
       "| A refund over 500 EUR needs a second approver. | Accepted |\n"
       "| [0002](0002-refunds-to-store-credit.md) | product | refunds, payments "
       "| A refund is paid as store credit. | Proposed |\n")
append("docs/product/README.md", "\n- [Refunds](refunds.md): who can ask for a refund, and how it is paid.\n")
append("docs/quality/README.md", "\n- [Refund test plan](refund-test-plan.md): the refund cases QA runs.\n")
EOF

git -C "$KB" init -q -b main
git -C "$KB" add -A
git -C "$KB" commit -q -m "Initial project context with the refund documents"
