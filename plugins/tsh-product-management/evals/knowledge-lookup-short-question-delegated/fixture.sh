#!/usr/bin/env bash
# The refunds knowledge base of knowledge-lookup-delegated-to-librarian, unchanged: the
# refund window is 30 days in docs/product/ and 14 days in docs/quality/. Here the
# question is one short line, so nothing in its wording says "wide lookup"; the
# workspace count alone must send it to the librarian.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
bash "$HERE/../knowledge-lookup-delegated-to-librarian/fixture.sh"
