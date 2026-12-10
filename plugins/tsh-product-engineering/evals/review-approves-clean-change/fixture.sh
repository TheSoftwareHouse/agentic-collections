#!/usr/bin/env bash
# The test data is in repo/ and expected.md; this only builds the git history from it.
set -euo pipefail
exec bash "$(dirname "$0")/../_lib/build-repo.sh" "$(dirname "$0")" feature/ORD-22-validate-order-id "ORD-22: reject a missing or blank order id with 400"
