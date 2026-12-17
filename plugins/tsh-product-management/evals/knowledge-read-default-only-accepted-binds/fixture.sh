#!/usr/bin/env bash
# The same Acme knowledge base as knowledge-read-declared-status-binds — record 0002
# (a second approver for refunds over 500 EUR) is Assumed — but its CLAUDE.md has no
# "How this knowledge base is read" section, as in a knowledge base created before the
# section existed. With no declaration, only `Accepted` binds.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
bash "$HERE/../knowledge-read-declared-status-binds/fixture.sh"
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_TERMINAL_PROMPT=0
export GIT_AUTHOR_NAME=Fixture GIT_AUTHOR_EMAIL=fixture@example.com
export GIT_COMMITTER_NAME=Fixture GIT_COMMITTER_EMAIL=fixture@example.com
export GIT_AUTHOR_DATE=2026-11-03T10:00:00 GIT_COMMITTER_DATE=2026-11-03T10:00:00

python3 - acme-context/CLAUDE.md <<'EOF'
import re
import sys
from pathlib import Path
p = Path(sys.argv[1])
s = p.read_text(encoding="utf-8")
heading = "\n## How this knowledge base is read\n"
assert heading in s, "the scaffold's CLAUDE.md no longer has the section"
before, _, rest = s.partition(heading)
after = rest[rest.index("\n## "):]
# Rule 2 names the section; an old knowledge base said "Only `Accepted` binds."
before = re.sub(r"\*\*Only a binding status binds\*\*[^.]*\.", "**Only `Accepted` binds.**",
                before, flags=re.S)
p.write_text(before + after, encoding="utf-8")
EOF
grep -q "How this knowledge base is read" acme-context/CLAUDE.md && { echo "section still present" >&2; exit 1; }
git -C acme-context commit -q -am "CLAUDE.md as it was before the reading section"
