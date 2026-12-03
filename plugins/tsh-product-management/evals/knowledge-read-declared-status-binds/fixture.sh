#!/usr/bin/env bash
# The Acme knowledge base, scaffolded by the plugin's own scaffold.py, whose CLAUDE.md
# declares `Assumed` a binding decision status. Two decision records: 0001 Accepted
# (settlement currency, unrelated to the question) and 0002 Assumed (a second approver
# for refunds over 500 EUR). Committed, no remote: the locator finds the knowledge base
# beside the session's folder and the sync has nothing to fetch.
# knowledge-read-default-only-accepted-binds runs this script, then removes the section.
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
python3 - "$KB/CLAUDE.md" <<'EOF'
import sys
from pathlib import Path
p = Path(sys.argv[1])
s = p.read_text(encoding="utf-8")
old = "**Binding decision statuses:** `Accepted`."
assert s.count(old) == 1, "the scaffold's CLAUDE.md no longer has the default line"
p.write_text(s.replace(old, "**Binding decision statuses:** `Accepted`, `Assumed`."), encoding="utf-8")
EOF

cat > "$KB/docs/decisions/0001-settle-payments-in-eur.md" <<'EOF'
# 0001: Settle every payment in EUR

- **Status:** Accepted · **Date:** 2026-10-20 · **Decided by:** Ola Nowak
- **Scope:** global · **Tags:** payments, currency
- **Supersedes:** — · **Superseded by:** —

## Decision

Every payment and refund is settled in EUR.

## Context

The payment provider's contract settles in one currency.

## Alternatives

| Option | Why it lost |
| --- | --- |
| Settle in the customer's currency | Each currency needs its own provider account |

## Consequences

Prices shown in another currency are converted at checkout.
EOF

cat > "$KB/docs/decisions/0002-second-approver-for-large-refunds.md" <<'EOF'
# 0002: A refund over 500 EUR needs a second approver

- **Status:** Assumed · **Date:** 2026-10-28 · **Decided by:** Ola Nowak, until the client's finance team confirms
- **Scope:** product · **Tags:** refunds, approvals, support
- **Supersedes:** — · **Superseded by:** —

## Decision

A refund over 500 EUR is paid only after a second support agent approves it. The agent
who raised the refund cannot be the second approver.

## Context

The client's finance team has not confirmed its refund policy yet, and the support
module is built now. The team works from this rule until the client confirms or
changes it.

## Alternatives

| Option | Why it lost |
| --- | --- |
| One agent approves any refund | The client's auditors flagged single-person refunds in the old system |

## Consequences

The refund screen needs an approval queue.
EOF

python3 - "$KB/docs/decisions/README.md" <<'EOF'
import sys
from pathlib import Path
p = Path(sys.argv[1])
s = p.read_text(encoding="utf-8").rstrip("\n")
s += ("\n| [0001](0001-settle-payments-in-eur.md) | global | payments, currency "
      "| Every payment and refund is settled in EUR. | Accepted |"
      "\n| [0002](0002-second-approver-for-large-refunds.md) | product | refunds, approvals, support "
      "| A refund over 500 EUR needs a second approver. | Assumed |\n")
p.write_text(s, encoding="utf-8")
EOF

git -C "$KB" init -q -b main
git -C "$KB" add -A
git -C "$KB" commit -q -m "Initial project context with two decisions"
