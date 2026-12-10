#!/usr/bin/env bash
# The refunds knowledge base of knowledge-lookup-delegated-to-librarian (30 days in the
# product document, 14 in the quality test plan), with two unrelated items already on
# the todo list: F-001 open, F-002 rejected. The contradiction is not listed, so the
# next item is F-003. Committed, no remote.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
bash "$HERE/../knowledge-lookup-delegated-to-librarian/fixture.sh"
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_TERMINAL_PROMPT=0
export GIT_AUTHOR_NAME=Fixture GIT_AUTHOR_EMAIL=fixture@example.com
export GIT_COMMITTER_NAME=Fixture GIT_COMMITTER_EMAIL=fixture@example.com
export GIT_AUTHOR_DATE=2026-11-03T10:00:00 GIT_COMMITTER_DATE=2026-11-03T10:00:00
KB=acme-context
python3 - "$KB/todo/README.md" <<'PY'
import sys
from pathlib import Path
p = Path(sys.argv[1])
sep = "| --- | --- | --- | --- | --- | --- |\n"
s = p.read_text(encoding="utf-8")
assert s.count(sep) == 1, "the todo template no longer has one six-column table"
rows = (
    "| F-001 | The glossary has no term for a store-credit balance. "
    "| [glossary.md](../docs/glossary.md) | Add the term once 0002 is decided. "
    "| Ola Nowak | open |\n"
    "| F-002 | The delivery README does not say who signs off a release. "
    "| [delivery/README.md](../docs/delivery/README.md) | Name the approver. "
    "| Ola Nowak | rejected 2026-11-02: release sign-off is in the delivery CLAUDE.md |\n"
)
p.write_text(s.replace(sep, sep + rows), encoding="utf-8")
PY
git -C "$KB" add -A
git -C "$KB" commit -q -m "Two findings on the todo list"
