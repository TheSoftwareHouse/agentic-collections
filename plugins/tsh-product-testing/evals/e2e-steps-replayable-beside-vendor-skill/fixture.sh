#!/usr/bin/env bash
# The same products app as e2e-steps-replayable, plus what `e2e init` puts in a real
# project: e2e.com's own skill in .claude/skills/e2e/ and its pointer in CLAUDE.md.
# Eval runs load no project configuration, so these are files on disk, not a loaded
# skill. The behaviour script runs the with-plugin arm only. Needs network: init is fetched from npm.
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
bash "$here/../e2e-steps-replayable/fixture.sh"
E2E_TELEMETRY_DISABLED=1 npx --yes e2e@0.26.1 init --yes --engine web --gateway none --skills .claude/skills \
  --mcp none --ci none --no-install >/dev/null
test -f .claude/skills/e2e/SKILL.md
