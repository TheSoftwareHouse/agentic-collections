#!/usr/bin/env bash
# The test data is in repo/ and expected.md; this only builds the repository from it.
set -euo pipefail
exec bash "$(dirname "$0")/../_lib/build-repo.sh" "$(dirname "$0")"
