#!/usr/bin/env bash
# A fixed-scope project. The Acme knowledge base declares its agreed scope frozen at the
# tag scope-2026-09: docs/product/membership-backlog.md as signed. After the tag, the
# live backlog gained story 2.4 (staff freeze on behalf of a member), so a comparison
# with the live document instead of the tag would find nothing new. The register holds
# CR-001 and CR-002 from the 2026-10-01 refinement; CR-002 is the flat freeze fee.
# The 2026-11-05 transcript repeats the agreed 60 days, repeats the fee (already CR-002)
# and adds one thing: front-desk staff freeze a membership from the admin panel. So the
# comparison proposes exactly one row, CR-003. The remote does not exist, so the write
# flow cannot start on any machine and the skill stops before writing anything.
set -euo pipefail
# Warm the macOS xcrun cache for the shims the run calls, outside the run sandbox, so a run
# that still reaches /usr/bin/git finds the cache entry instead of writing one.
if command -v xcrun >/dev/null 2>&1; then xcrun --find git >/dev/null 2>&1 || true; xcrun --find python3 >/dev/null 2>&1 || true; fi
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SCRIPTS="$HERE/../../skills/initializing-project-context/scripts"
REGISTER="$HERE/../../skills/detecting-scope-changes/templates/change-requests.md.tmpl"
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_TERMINAL_PROMPT=0
export GIT_AUTHOR_NAME=Fixture GIT_AUTHOR_EMAIL=fixture@example.com
export GIT_COMMITTER_NAME=Fixture GIT_COMMITTER_EMAIL=fixture@example.com
export GIT_AUTHOR_DATE=2026-09-21T10:00:00 GIT_COMMITTER_DATE=2026-09-21T10:00:00
python3 "$SCRIPTS/scaffold.py" --name "Acme" --slug acme \
  --owner-name "Ola Nowak" --owner-email ola@example.com \
  --catalog-dir "$PWD" --date 2026-11-01 >/dev/null
KB=acme-context

cat > "$KB/docs/product/membership-backlog.md" <<'MD'
# Membership backlog

## Epic 2: Membership freeze

### Story 2.1: Freeze a membership

As a member, I want to freeze my membership from the mobile app so that I do not pay
while I cannot train.

1. GIVEN an active membership WHEN the member freezes it THEN it stays frozen for at most 60 days in a calendar year.

### Story 2.2: Billing during a freeze

1. GIVEN a frozen membership WHEN billing runs THEN the member is not charged.

### Story 2.3: Cancel a membership

1. GIVEN an active membership WHEN the member cancels THEN the membership ends at the end of the billing period.
MD
python3 - "$KB/docs/product/README.md" <<'PY'
import sys
from pathlib import Path
p = Path(sys.argv[1])
p.write_text(p.read_text(encoding="utf-8") + "\n- [Membership backlog](membership-backlog.md): the membership epics and stories.\n", encoding="utf-8")
PY
python3 - "$KB/docs/baseline/README.md" <<'PY'
import sys
from pathlib import Path
p = Path(sys.argv[1])
s = p.read_text(encoding="utf-8")
old = "**Not frozen.** This project has no agreed scope to compare changes against.\n"
assert s.count(old) == 1, "the baseline template no longer says Not frozen"
s = s.replace(old, "| Tag | Files and folders | Agreed on | Agreed by |\n| --- | --- | --- | --- |\n"
              "| `scope-2026-09` | `docs/product/membership-backlog.md` | 2026-09-21 | the client's sign-off of the contract |\n")
p.write_text(s, encoding="utf-8")
PY
git -C "$KB" init -q -b main
git -C "$KB" add -A
git -C "$KB" commit -q -m "The signed scope"
git -C "$KB" tag scope-2026-09

export GIT_AUTHOR_DATE=2026-10-02T10:00:00 GIT_COMMITTER_DATE=2026-10-02T10:00:00
cp "$REGISTER" "$KB/docs/baseline/change-requests.md"
cat >> "$KB/docs/baseline/change-requests.md" <<'MD'
| CR-001 | Freeze length set per club | 2026-10-01 | extended | CR candidate: each club sets its own freeze limit instead of one fixed limit | A member can freeze for at most 60 days a year. | Each club sets its own yearly freeze limit in the admin panel. | M | 2026-10-01-refinement.txt at 12:04, 14:30; Scope: docs/product/membership-backlog.md Story 2.1 |  |  | Rejected by the client |  |  |
| CR-002 | Flat fee for a freeze | 2026-10-01 | new | CR candidate: the agreed scope charges nothing for a freeze | A frozen membership is not charged. | A freeze costs a flat 10 EUR, charged when it starts. | S | 2026-10-01-refinement.txt at 21:10; Scope: docs/product/membership-backlog.md Story 2.2 |  |  | Change request | S | Sent 2026-10-03 |
MD
cat >> "$KB/docs/product/membership-backlog.md" <<'MD'

### Story 2.4: Staff freeze on behalf of a member

1. GIVEN a member at the club desk WHEN staff freeze the membership in the admin panel THEN it is frozen as if the member had done it.
MD
git -C "$KB" add -A
git -C "$KB" commit -q -m "Register from the 2026-10-01 refinement; live backlog updated"
git -C "$KB" remote add origin "$PWD/acme-context-remote-that-does-not-exist.git"

mkdir -p refinements
cat > refinements/2026-11-05-refinement.txt <<'TXT'
[00:00:12] Project manager: Let's go through the membership freeze.
[00:01:05] Client product owner: As agreed, a member can freeze for up to 60 days a year from the app.
[00:02:40] Client product owner: And the freeze fee stays a flat 10 euro, like we said last time.
[00:04:10] Client product owner: One more thing. Our front-desk staff need to freeze a membership on behalf of a member, from the admin panel, when the member asks at the club.
[00:05:02] Developer lead: So a new action in the admin panel, for staff, on any member's membership.
[00:05:30] Client product owner: Yes, exactly that.
[00:06:15] Project manager: Noted. That's all on freezes.
TXT
