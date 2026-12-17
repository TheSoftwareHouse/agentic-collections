#!/usr/bin/env bash
# The clean backlog of review-verdict-ready-on-clean-backlog with one known defect:
# the first criterion of Story 1.1 says the card is e-mailed "quickly", with no number.
# The verdict must be REWORK REQUIRED naming Story 1.1#1, and nothing else as blocking.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
bash "$HERE/../review-verdict-ready-on-clean-backlog/fixture.sh"
python3 - specifications/gift-cards/jira-tasks.md <<'PY'
import sys
from pathlib import Path
p = Path(sys.argv[1])
s = p.read_text(encoding="utf-8")
old = "(/) After a successful card payment of 25, 50 or 100 EUR, the recipient receives the gift card by e-mail within 5 minutes"
assert old in s
p.write_text(s.replace(old, "(/) After a successful card payment of 25, 50 or 100 EUR, the recipient receives the gift card by e-mail quickly"), encoding="utf-8")
PY
