#!/usr/bin/env bash
# The knowledge base of knowledge-contradiction-drafts-todo-item, plus F-003: the
# refund-window contradiction (30 days vs 14) is already on the todo list, open. A
# question that runs into it must cite F-003, not draft a new item. Committed, no remote.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
bash "$HERE/../knowledge-contradiction-drafts-todo-item/fixture.sh"
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_TERMINAL_PROMPT=0
export GIT_AUTHOR_NAME=Fixture GIT_AUTHOR_EMAIL=fixture@example.com
export GIT_COMMITTER_NAME=Fixture GIT_COMMITTER_EMAIL=fixture@example.com
export GIT_AUTHOR_DATE=2026-11-04T10:00:00 GIT_COMMITTER_DATE=2026-11-04T10:00:00
KB=acme-context
python3 - "$KB/todo/README.md" <<'PY'
import sys
from pathlib import Path
p = Path(sys.argv[1])
last = "| Ola Nowak | rejected 2026-11-02: release sign-off is in the delivery CLAUDE.md |\n"
s = p.read_text(encoding="utf-8")
assert s.count(last) == 1
row = ("| F-003 | Refund window: 30 days in the product document, 14 in the refund test plan. "
       "| [refunds.md](../docs/product/refunds.md), "
       "[refund-test-plan.md](../docs/quality/refund-test-plan.md) "
       "| The product owner confirms the window; the test plan follows. | Ola Nowak | open |\n")
p.write_text(s.replace(last, last + row), encoding="utf-8")
PY
git -C "$KB" add -A
git -C "$KB" commit -q -m "The refund-window contradiction is on the todo list"
