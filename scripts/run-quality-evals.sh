#!/usr/bin/env bash
# Run a plugin's quality eval cases with and without the plugin, then report the findings.
# Locally only, never in CI: the cases build scratch repositories and run commands
# (.claude/rules/plugin-evals.md, "Security"). Every run bills the signed-in account.
#
#   scripts/run-quality-evals.sh tsh-product-engineering
#   scripts/run-quality-evals.sh tsh-product-engineering --case review-flags-idor
#   RUNS=1 scripts/run-quality-evals.sh tsh-product-engineering --case 'plan-*'
#
# Prints the report and writes findings.md next to the results: hand that file to Claude
# to fix what the run found. Transcripts are kept under /tmp so the findings can cite them.
set -euo pipefail
cd "$(dirname "$0")/.."

plugin=${1:?usage: scripts/run-quality-evals.sh <plugin> [--case <glob>]}
shift
RUNS="${RUNS:-3}"
MODEL="${MODEL:-claude-sonnet-5-5}"
MAX_COST_USD="${MAX_COST_USD:-10}"

out="plugins/$plugin/evals/results/quality-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$out"

# The eval exits non-zero whenever a case scores below 1, which is normal here: the
# report below is the verdict. Only a missing result file is a failure.
claude plugin eval "plugins/$plugin" --tag quality --runs "$RUNS" -j 8 \
  --scaffold --allow-tools Bash Write Edit --trust-plugin --no-publish \
  --ablation with-without --model "$MODEL" --judge-model "$MODEL" \
  --keep-temp --max-cost-usd "$MAX_COST_USD" --json "$out/result.json" "$@" >"$out/eval.log" 2>&1 || true

if [ ! -s "$out/result.json" ]; then
  echo "The eval produced no results; see $out/eval.log" >&2
  exit 1
fi
python3 scripts/quality-report.py --brief "$out/findings.md" "$out/result.json"
