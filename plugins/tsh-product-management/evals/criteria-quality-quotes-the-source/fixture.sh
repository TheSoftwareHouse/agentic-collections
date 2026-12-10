#!/usr/bin/env bash
# The backlog of criteria-quality-placeholder-not-invented, but the transcript now gives
# the exact text of the declined-card message. The rewrite must quote exactly that text.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
bash "$HERE/../criteria-quality-placeholder-not-invented/fixture.sh"
python3 - specifications/gift-cards/cleaned-transcript.md <<'PY'
import sys
from pathlib import Path
p = Path(sys.argv[1])
s = p.read_text(encoding="utf-8")
old = "the wording comes later from the content team."
assert old in s
s = s.replace(old, 'the message reads exactly: "Your card was declined. Please try another card."')
p.write_text(s, encoding="utf-8")
PY
