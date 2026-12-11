#!/usr/bin/env bash
# The knowledge base of knowledge-contradiction-already-on-todo: the refund-window
# contradiction (30 days vs 14) is on the todo list as F-003, open. Here the question is
# wide, so the lookup goes to the librarian, which must find F-003 itself.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
bash "$HERE/../knowledge-contradiction-already-on-todo/fixture.sh"
