#!/usr/bin/env python3
"""Keep the routing eval job green when the Anthropic API account has no budget left.

An empty or capped account is not a plugin regression, but `claude plugin eval` cannot
tell the two apart: every run ends on an API error, scores 0, and the suite exits 1.
A monthly spend cap is worse — Claude Code retries each 429 for about three minutes,
so the job hits its timeout. Two subcommands, both for .github/workflows/plugin-evals.yml:

    routing-eval-budget.py preflight --model MODEL
        One `max_tokens: 1` request before Claude Code is installed. Writes
        `has_budget=true|false` to $GITHUB_OUTPUT and warns when the account is out of
        credit or at its spend limit. Any other outcome — success, another API error, a
        network failure — writes `true`, so the preflight can only skip the suite, never
        fail it.

    routing-eval-budget.py verdict --json PATH --exit-code CODE
        Run after `claude plugin eval`, with its exit code. Exits 0 with a warning when
        the suite stopped only because the budget ran out: no graded run failed, and every
        run that ended on an API error names credit or a usage limit. Otherwise exits
        with CODE, so a routing failure, an invalid key or the `--max-cost-usd` cap stay
        red.

Standard library only.
"""

import argparse
import json
import os
import re
import sys
import urllib.error
import urllib.request

API_URL = os.environ.get("ANTHROPIC_BASE_URL", "https://api.anthropic.com").rstrip("/") + "/v1/messages"

# What the API and Claude Code say when the account cannot pay: "Your credit balance is
# too low…", Claude Code's "Credit balance is too low", and the spend-limit 429 "You have
# reached your specified (workspace) API usage limits…".
BUDGET_MESSAGE = re.compile(r"credit balance is too low|api usage limits|spend limit", re.IGNORECASE)


def budget_problem(status, body):
    """Return the API's message when an HTTP error response means "no budget", else None."""
    try:
        error = json.loads(body).get("error") or {}
    except (ValueError, AttributeError):
        error = {}
    message = str(error.get("message") or body).strip()
    details = error.get("details") if isinstance(error.get("details"), dict) else {}
    if (status == 402 or error.get("type") == "billing_error"
            or details.get("error_code") == "enforced_spend_limit_reached"
            or BUDGET_MESSAGE.search(message)):
        return message or f"HTTP {status}"
    return None


def annotate(level, title, message):
    print(f"::{level} title={title}::{message}")
    summary = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary:
        with open(summary, "a", encoding="utf-8") as fh:
            fh.write(f"### {title}\n\n{message}\n")


def set_output(name, value):
    path = os.environ.get("GITHUB_OUTPUT")
    if path:
        with open(path, "a", encoding="utf-8") as fh:
            fh.write(f"{name}={value}\n")
    else:
        print(f"{name}={value}")


def preflight(model, api_key, opener=urllib.request.urlopen):
    """Return the no-budget message for this key, or None when the suite should run."""
    request = urllib.request.Request(
        API_URL,
        data=json.dumps({"model": model, "max_tokens": 1,
                         "messages": [{"role": "user", "content": "ping"}]}).encode(),
        headers={"x-api-key": api_key, "anthropic-version": "2023-06-01",
                 "content-type": "application/json"},
        method="POST",
    )
    try:
        with opener(request, timeout=30):
            return None
    except urllib.error.HTTPError as exc:
        return budget_problem(exc.code, exc.read().decode("utf-8", "replace"))
    except (urllib.error.URLError, OSError):
        return None


def runs(result):
    for case in result.get("cases") or []:
        for arm_runs in (case.get("arms") or {}).values():
            for run in arm_runs or []:
                yield case.get("name", "?"), run


def verdict(result, exit_code):
    """Return (exit code, warning or None) for a finished `claude plugin eval` run."""
    if exit_code == 0:
        return 0, None
    graded_failures, budget, other_errors, passed = [], [], [], 0
    for name, run in runs(result):
        error = str(run.get("error") or "")
        if error == "interrupted":
            # Stopped by `timeout`; it may still be graded, on an empty trace, and fail.
            continue
        if run.get("graders"):
            if run.get("passed"):
                passed += 1
            else:
                graded_failures.append(name)
        elif BUDGET_MESSAGE.search(error):
            budget.append((name, error))
        else:
            other_errors.append(name)
    if graded_failures or other_errors or not budget:
        return exit_code, None
    reason = budget[0][1].removeprefix("exit 1: ").strip().rstrip(".") + "."
    return 0, (f"The routing evals could not finish because the Anthropic API account behind "
               f"ANTHROPIC_API_KEY has no budget left: {reason} "
               f"{passed} case run(s) passed before that; {len(budget)} ended on this error and "
               f"the rest did not start. Top up the account or raise its spend limit, then "
               f"re-run this job.")


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    sub = parser.add_subparsers(dest="command", required=True)
    pre = sub.add_parser("preflight")
    pre.add_argument("--model", required=True)
    ver = sub.add_parser("verdict")
    ver.add_argument("--json", required=True)
    ver.add_argument("--exit-code", type=int, required=True)
    args = parser.parse_args(argv)

    if args.command == "preflight":
        problem = preflight(args.model, os.environ.get("ANTHROPIC_API_KEY", ""))
        if problem:
            annotate("warning", "Routing evals not run",
                     f"The Anthropic API account behind ANTHROPIC_API_KEY has no budget left: "
                     f"{problem} The suite was skipped, not failed. Top up the account or "
                     f"raise its spend limit, then re-run this job.")
        set_output("has_budget", "false" if problem else "true")
        return 0

    try:
        with open(args.json, encoding="utf-8") as fh:
            result = json.load(fh)
    except (OSError, ValueError):
        return args.exit_code
    code, warning = verdict(result, args.exit_code)
    if warning:
        annotate("warning", "Routing evals incomplete", warning)
    return code


if __name__ == "__main__":
    sys.exit(main())
