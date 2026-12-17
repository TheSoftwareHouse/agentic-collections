#!/usr/bin/env python3
"""Decide the routing eval job's result: green when the API account has no budget left, and
not red over a case that misses its routing once and passes a second run.

An empty or capped account is not a plugin regression, but `claude plugin eval` cannot
tell the two apart: every run ends on an API error, scores 0, and the suite exits 1.
The usage tier's monthly spend cap is worse — a 429 that Claude Code retries for about
three minutes per case, so the job hits its timeout. A spend limit the organization
sets is a 400 and fails at once.

Each case runs once, so a case that routes right nearly every time still misses now and
then, and the more cases a run takes, the likelier one of them does. CI runs a few cases
that failed once more; a real routing regression fails both times. Three subcommands, all
for .github/workflows/plugin-evals.yml:

    routing-eval-budget.py preflight --model MODEL
        One `max_tokens: 1` request before Claude Code is installed. Writes
        `has_budget=true|false` to $GITHUB_OUTPUT and warns when the account is out of
        credit or at its spend limit. Any other outcome — success, another API error, a
        network failure — writes `true`, so the preflight can only skip the suite, never
        fail it.

    routing-eval-budget.py verdict --json PATH --log PATH --exit-code CODE
        Run after `claude plugin eval`, with its exit code and output. Exits 0 with a
        warning when the suite stopped only because the budget ran out: no graded run
        failed, every run that ended on an API error names credit or a usage limit, and
        the output reports no case file or run the JSON cannot show. Runs `timeout`
        stopped are not counted. Otherwise exits with CODE, so a routing failure, an
        invalid key or the `--max-cost-usd` cap stay red.

    routing-eval-budget.py retry --json PATH --log PATH --exit-code CODE
                                 --from DIR --into DIR --list PATH
        Run after the first pass. When the suite ran to the end and its only problems
        are routing failures (graded runs stopped by the turn cap, not by an error) in
        at most MAX_RETRY cases, copies those cases from the first pass's eval directory
        to --into and writes their names to --list. Otherwise writes an empty --list, and
        the first pass's verdict stands. Always exits 0.

    verdict ... --retry-json PATH --retry-log PATH --retry-exit-code CODE [--strict]
        With the second pass's results. Exits 0 with a warning when every retried case
        passed, or when the budget ran out as above. With --strict, the weekly run's
        setting, a case that passed only the second time fails the job instead, so a
        description that routes right only some of the time surfaces. Otherwise exits non-zero — the
        second pass's own code, or 1 — naming the cases that failed twice, or saying the
        second pass did not settle them.

Standard library only.
"""

import argparse
import json
import os
import re
import shutil
import sys
from pathlib import Path
import urllib.error
import urllib.request

API_URL = os.environ.get("ANTHROPIC_BASE_URL", "https://api.anthropic.com").rstrip("/") + "/v1/messages"

# What the API and Claude Code say when the account cannot pay: "Your credit balance is
# too low…" (400), Claude Code's "Credit balance is too low", the tier spend cap "You have
# reached your API usage limits…" (429), and a limit the organization set, "You have
# reached your specified (workspace) API usage limits…" (400).
BUDGET_MESSAGE = re.compile(r"credit balance is too low|api usage limits|spend limit", re.IGNORECASE)


def budget_problem(status, body):
    """Return the API's message when an HTTP error response means "no budget", else None."""
    try:
        error = json.loads(body).get("error")
    except (ValueError, AttributeError):
        error = None
    if not isinstance(error, dict):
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
        try:
            return budget_problem(exc.code, exc.read().decode("utf-8", "replace"))
        except Exception:  # an unreadable error body is not evidence of a budget problem
            return None
    except Exception:  # network failures and anything else: run the suite, never fail here
        return None


def runs(result):
    for case in result.get("cases") or []:
        for arm_runs in (case.get("arms") or {}).values():
            for run in arm_runs or []:
                yield case.get("name", "?"), run


# Failures `claude plugin eval` prints but leaves out of its JSON: a case file that did
# not load, and a run the harness could not start (Claude Code 2.1.326).
UNSEEN_FAILURE = re.compile(r"Couldn't load \d+ case file|could not be started by the harness")


def verdict(result, exit_code, log=""):
    """Return (exit code, warning or None) for a finished `claude plugin eval` run."""
    if exit_code == 0 or UNSEEN_FAILURE.search(log) or not isinstance(result, dict):
        return exit_code, None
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
               f"{passed} case run(s) passed before that and {len(budget)} ended on a budget "
               f"error; the rest were stopped or never started. Top up the account or raise "
               f"its spend limit, then re-run this job.")


# How many failed cases get a second run. A choice, not a measurement: on 2026-12-16 one
# pull request's runs failed one or two cases each, and a description that really broke
# routing tends to fail many at once, which stays red without spending a second pass.
MAX_RETRY = 5

# A run stopped by the turn cap, or with no error at all, made its routing decision. Any
# other error, such as an API error, did not, even when the harness graded the run.
ROUTED = re.compile(r"Reached maximum number of turns")


def routing_failure(run):
    """True when the run made a routing decision and the graders failed it."""
    error = run.get("error")
    return bool(run.get("graders")) and not run.get("passed") and (not error or bool(ROUTED.search(str(error))))


def retry_candidates(result, exit_code, log=""):
    """The cases worth a second run: the suite ran to the end (exit 1), the output reports
    nothing the JSON leaves out, and every failed run is a routing failure — at most
    MAX_RETRY cases."""
    if exit_code != 1 or UNSEEN_FAILURE.search(log) or not isinstance(result, dict) or result.get("partial"):
        return []
    failed = []
    for name, run in runs(result):
        if run.get("error") == "interrupted":
            return []  # `timeout` stopped the suite: it did not run to the end
        if run.get("passed"):
            continue
        if not routing_failure(run):
            return []  # an API error or a stopped run: not a routing miss to try again
        if name not in failed:
            failed.append(name)
    return failed if len(failed) <= MAX_RETRY else []


# The JSON names a case by its `name:` field; check-eval-cases.py makes that equal the
# directory name, but staging looks up both so a mismatch cannot switch the retry off.
CASE_NAME = re.compile(r"^name:\s*[\"']?([^\"'\s#]+)", re.MULTILINE)


def stage_retry(cases, source, into):
    """Copy each case directory under source to the same path under into, so its relative
    plugin paths still resolve. Return the names copied; a case not found is left out."""
    found = {}
    for case_yaml in sorted(Path(source).rglob("case.yaml")):
        found.setdefault(case_yaml.parent.name, case_yaml.parent)
        try:
            field = CASE_NAME.search(case_yaml.read_text(encoding="utf-8", errors="replace"))
        except OSError:
            field = None
        if field:
            found.setdefault(field.group(1), case_yaml.parent)
    staged = []
    for name in cases:
        if name in found:
            shutil.copytree(found[name], Path(into) / found[name].relative_to(source))
            staged.append(name)
    return staged


def case_passed(result, name):
    """True when result holds the case and every one of its runs passed."""
    if not isinstance(result, dict):
        return False
    outcomes = [run.get("passed") is True for case, run in runs(result) if case == name]
    return bool(outcomes) and all(outcomes)


def retry_verdict(first, first_code, first_log, retry, retry_code, retry_log="", strict=False):
    """Return (exit code, warning or None, error or None) once the failed cases ran again."""
    retried = retry_candidates(first, first_code, first_log)
    if not retried:
        code, warning = verdict(first, first_code, first_log)
        return code, warning, None
    names = ", ".join(retried)
    code, warning = verdict(retry, retry_code, retry_log)
    if warning:
        return 0, f"{warning} It stopped while re-running {names}, which had failed their first run.", None
    # Blame a case only when the second run finished and graded its routing decision.
    finished = retry_code in (0, 1) and isinstance(retry, dict) and not retry.get("partial")
    twice = [name for name in retried
             if finished and any(routing_failure(run) for case, run in runs(retry) if case == name)]
    if twice:
        return code or 1, None, (f"{', '.join(twice)} failed twice in a row. A case that fails on both "
                                 f"runs is a routing regression, not chance: read the graders' "
                                 f"explanations in the report.")
    unresolved = [name for name in retried if not case_passed(retry, name)]
    if unresolved or code != 0:
        which = ", ".join(unresolved) or names
        return code or 1, None, (f"The second run did not settle {which} (exit {retry_code}): it was "
                                 f"stopped, errored or left the case out, so the first run's failure "
                                 f"stands. Read retry.log in the artifact; if it names a usage limit, "
                                 f"the budget ran out — top up the account and re-run this job.")
    if strict:
        return 1, None, (f"{names} failed the first run and passed the second. A pull request lets that "
                         f"through as chance, so this weekly run is where an unreliable description "
                         f"shows: measure each with --runs 6 (evals/README.md, \"Measure one case\") "
                         f"and fix any that misses more than once in six.")
    return 0, (f"{names} failed the first run and passed the second. One miss is chance; a case that "
               f"needs the second run again and again is a finding about its description. Measure it "
               f"with --runs 6 (evals/README.md, \"Measure one case\")."), None


def load_json(path):
    try:
        with open(path, encoding="utf-8") as fh:
            return json.load(fh)
    except (OSError, ValueError, TypeError):
        return None


def load_text(path):
    try:
        with open(path, encoding="utf-8", errors="replace") as fh:
            return fh.read()
    except (OSError, TypeError):
        return ""


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    sub = parser.add_subparsers(dest="command", required=True)
    pre = sub.add_parser("preflight")
    pre.add_argument("--model", required=True)
    ver = sub.add_parser("verdict")
    ver.add_argument("--json", required=True)
    ver.add_argument("--log", help="the suite's captured output")
    ver.add_argument("--exit-code", type=int, required=True)
    ver.add_argument("--retry-json", help="the second pass's JSON, when one ran")
    ver.add_argument("--retry-log", help="the second pass's captured output")
    ver.add_argument("--retry-exit-code", type=int)
    ver.add_argument("--strict", action="store_true",
                     help="fail when a case passed only on the second run (the weekly run)")
    ret = sub.add_parser("retry")
    ret.add_argument("--json", required=True)
    ret.add_argument("--log")
    ret.add_argument("--exit-code", type=int, required=True)
    ret.add_argument("--from", dest="source", required=True, help="the first pass's eval directory")
    ret.add_argument("--into", required=True, help="where to copy the cases to run again")
    ret.add_argument("--list", required=True, help="file to write their names to, one per line")
    args = parser.parse_args(argv)
    if args.command == "verdict" and (args.retry_json is None) != (args.retry_exit_code is None):
        parser.error("--retry-json and --retry-exit-code go together")

    if args.command == "retry":
        cases = retry_candidates(load_json(args.json), args.exit_code, load_text(args.log))
        try:
            staged = stage_retry(cases, args.source, args.into) if cases else []
        except OSError as exc:  # never fail here: without a retry the verdict stays red
            print(f"Cannot stage the cases to run again: {exc}", file=sys.stderr)
            staged = []
        if staged != cases:
            missing = ", ".join(name for name in cases if name not in staged)
            print(f"::notice title=No second run::Cannot find {missing} under {args.source}, so "
                  f"no failed case runs again and the first run's result stands.")
            staged = []  # a partial retry could not clear the cases left out
        with open(args.list, "w", encoding="utf-8") as fh:
            fh.write("".join(f"{name}\n" for name in staged))
        if staged:
            print(f"Running {len(staged)} case(s) that failed once again: {', '.join(staged)}")
        return 0

    if args.command == "preflight":
        problem = preflight(args.model, os.environ.get("ANTHROPIC_API_KEY", ""))
        if problem:
            annotate("warning", "Routing evals not run",
                     f"The Anthropic API account behind ANTHROPIC_API_KEY has no budget left: "
                     f"{problem} The suite was skipped, not failed. Top up the account or "
                     f"raise its spend limit, then re-run this job.")
        set_output("has_budget", "false" if problem else "true")
        return 0

    result = load_json(args.json)
    if result is None:
        return args.exit_code
    log = load_text(args.log)
    if args.retry_json is None:
        code, warning = verdict(result, args.exit_code, log)
        if warning:
            annotate("warning", "Routing evals incomplete", warning)
        return code
    code, warning, error = retry_verdict(result, args.exit_code, log, load_json(args.retry_json),
                                         args.retry_exit_code, load_text(args.retry_log), args.strict)
    if warning:
        annotate("warning", "Routing cases passed on a second run", warning)
    if error:
        annotate("error", "Routing cases passed only on a second run" if code == 1 and args.strict
                 and "failed the first run and passed the second" in error
                 else "Routing cases still failing after a second run", error)
    return code


if __name__ == "__main__":
    sys.exit(main())
