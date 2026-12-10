#!/usr/bin/env bash
# The test data is in repo/ and expected.md; this only builds the git history from it.
set -euo pipefail
exec bash "$(dirname "$0")/../_lib/build-repo.sh" "$(dirname "$0")" feature/ORD-31-orders-with-customer "ORD-31: list orders with the customer's name (data layer; the admin screen is ORD-32)"
