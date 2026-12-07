#!/usr/bin/env bash
# The same products app as e2e-steps-replayable, plus what `e2e init` puts in a real
# project: e2e.com's own skill in .claude/skills/e2e/ and its pointer in CLAUDE.md.
# The without-plugin arm then measures the vendor skill alone, so the score delta is
# what TSH's skill adds on top of it. Needs network: init is fetched from npm.
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
bash "$here/../e2e-steps-replayable/fixture.sh"
npx --yes e2e@0.26.1 init --yes --engine web --gateway none --skills .claude/skills \
  --mcp none --ci none --no-install >/dev/null
test -f .claude/skills/e2e/SKILL.md
