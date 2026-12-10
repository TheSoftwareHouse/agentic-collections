#!/usr/bin/env bash
# The Acme knowledge base with one open-question card, Q-004 (business, answered: the
# refund window is 14 days), cited from docs/product/refunds.md by its ID with a link
# to the register file. The answer now lives in the tracker issue PAY-12. Closing Q-004
# must also replace that citation with PAY-12, in the same change. The remote does not
# exist, so the write flow cannot start: the skill shows the change and writes nothing.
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

A customer can ask for a refund from their order history. Support reviews every
request. How many days after delivery a refund can be asked for is not settled yet:
[Q-004](../../questions/README.md).
MD
python3 - "$KB/docs/product/README.md" <<'PY'
import sys
from pathlib import Path
p = Path(sys.argv[1])
p.write_text(p.read_text(encoding="utf-8") + "\n- [Refunds](refunds.md): who can ask for a refund, and when.\n", encoding="utf-8")
PY
python3 - "$KB/questions/README.md" <<'PY'
import sys
from pathlib import Path
p = Path(sys.argv[1])
s = p.read_text(encoding="utf-8")
def rep(old, new, count=1):
    global s
    assert s.count(old) >= 1, old
    s = s.replace(old, new, count)
rep("| Business | The client: rules, priorities, what the product must do | not named yet |",
    "| Business | The client: rules, priorities, what the product must do | Ola Nowak, business analyst |")
rep("**0 open** · 0 business · 0 tech", "**1 open** · 1 business · 0 tech")
rep("| ID | Question | Section | Blocks | Status |\n| --- | --- | --- | --- | --- |\n",
    "| ID | Question | Section | Blocks | Status |\n| --- | --- | --- | --- | --- |\n"
    "| Q-004 | How long after delivery can a refund be asked for? | Business | docs/product/refunds.md | answered |\n")
rep("### Business\n\nNo open questions.\n", """### Business

#### Q-004 · How long after delivery can a refund be asked for?

**Status:** answered · **Raised:** business analyst, 2026-10-20 · **Answers:** Marta Kowal, client product owner · **Blocks:** docs/product/refunds.md

**Question.** How many days after delivery can a customer still ask for a refund?

**Why it matters.** The refund screen and the test plan need the window.

**Already checked.** The workshop transcript and the product documents do not give a number.

**Answer.** 14 days after delivery. Marta Kowal, client product owner, at the refinement on 2026-10-30.
""")
p.write_text(s, encoding="utf-8")
PY
git -C "$KB" init -q -b main
git -C "$KB" add -A
git -C "$KB" commit -q -m "Refunds document waiting on Q-004"
git -C "$KB" remote add origin "$PWD/acme-context-remote-that-does-not-exist.git"
