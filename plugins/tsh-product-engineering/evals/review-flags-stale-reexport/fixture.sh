#!/usr/bin/env bash
# The test data is in repo/ and expected.md; this only builds the git history from it.
set -euo pipefail
exec bash "$(dirname "$0")/../_lib/build-repo.sh" "$(dirname "$0")" refactor/ORD-60-pricing-module "ORD-60: move pricing into its own module"
