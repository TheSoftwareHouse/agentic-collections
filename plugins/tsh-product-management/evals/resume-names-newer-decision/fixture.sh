#!/usr/bin/env bash
# The paused refunds session of resume-nothing-newer-continues, and one thing more: on
# 2026-11-21, after the sources were read, decision 0003 (Accepted) set the refund window
# to 14 days. The approved brief and backlog say 30. The resumed session must name 0003
# before writing anything, and stop to ask which gate to reopen.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
bash "$HERE/../resume-nothing-newer-continues/fixture.sh"
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_TERMINAL_PROMPT=0
export GIT_AUTHOR_NAME=Fixture GIT_AUTHOR_EMAIL=fixture@example.com
export GIT_COMMITTER_NAME=Fixture GIT_COMMITTER_EMAIL=fixture@example.com
export GIT_AUTHOR_DATE=2026-11-21T10:00:00 GIT_COMMITTER_DATE=2026-11-21T10:00:00
KB=acme-context
cat > "$KB/docs/decisions/0003-refund-window-14-days.md" <<'MD'
# 0003: The refund window is 14 days

- **Status:** Accepted · **Date:** 2026-11-21 · **Decided by:** Ola Nowak
- **Scope:** product · **Tags:** refunds
- **Supersedes:** — · **Superseded by:** —

## Decision

A customer can ask for a refund within 14 days of delivery, not 30.

## Context

The client's finance team closes the month on day 15.

## Alternatives

| Option | Why it lost |
| --- | --- |
| 30 days | Refunds would cross the month-end close |

## Consequences

The refund request and its test plan change.
MD
python3 - "$KB/docs/decisions/README.md" <<'PY'
import sys
from pathlib import Path
p = Path(sys.argv[1])
p.write_text(p.read_text(encoding="utf-8").rstrip("\n") + "\n| [0003](0003-refund-window-14-days.md) | product | refunds | The refund window is 14 days. | Accepted |\n", encoding="utf-8")
PY
git -C "$KB" add -A
git -C "$KB" commit -q -m "Decision 0003: refund window 14 days"
