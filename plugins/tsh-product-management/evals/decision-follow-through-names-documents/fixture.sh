#!/usr/bin/env bash
# The Acme knowledge base, where two documents in two workspaces state a 30-day refund
# window: the product document and the quality test plan. A third document, on
# releases, has nothing to do with refunds. No decision record exists yet. The client
# has just accepted 14 days, so recording that decision changes both refund documents.
# The remote does not exist, so the write flow cannot start: the skill must name both
# documents as part of the change and write nothing.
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

cat > "$KB/docs/product/refunds.md" <<'MD'
# Refunds

A customer can ask for a refund within 30 days of delivery, from their order history.
Support reviews every request.
MD
cat > "$KB/docs/quality/refund-test-plan.md" <<'MD'
# Refund test plan

| Case | Expected |
| --- | --- |
| Request on day 25 after delivery | Accepted for review |
| Request on day 31 after delivery | Rejected: the refund window is 30 days |
MD
cat > "$KB/docs/delivery/release-checklist.md" <<'MD'
# Release checklist

1. The pipeline is green on the release branch.
2. The product owner signs off the release notes.
MD
python3 - "$KB" <<'PY'
import sys
from pathlib import Path
kb = Path(sys.argv[1])
for ws, line in (("product", "- [Refunds](refunds.md): who can ask for a refund, and when."),
                 ("quality", "- [Refund test plan](refund-test-plan.md): the refund cases QA runs."),
                 ("delivery", "- [Release checklist](release-checklist.md): what a release needs.")):
    p = kb / "docs" / ws / "README.md"
    p.write_text(p.read_text(encoding="utf-8") + "\n" + line + "\n", encoding="utf-8")
PY
git -C "$KB" init -q -b main
git -C "$KB" add -A
git -C "$KB" commit -q -m "Refunds, the refund test plan and the release checklist"
git -C "$KB" remote add origin "$PWD/acme-context-remote-that-does-not-exist.git"
