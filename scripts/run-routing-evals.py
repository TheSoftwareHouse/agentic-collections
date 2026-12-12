#!/usr/bin/env python3
"""Run the full routing eval suite locally when a branch changes routing, and record that it passed.

A branch changes routing when, against `origin/main`, it changes the frontmatter of any
skill or agent under plugins/ — the text the model chooses on — or adds, changes or
removes a case under evals/. Uncommitted and untracked files count, so the run measures
the working tree. A branch that changes nothing routing reads needs no run.

    python3 scripts/run-routing-evals.py           say whether a run is required and how far it got
    python3 scripts/run-routing-evals.py --run     run every routing case not yet passed; record when all pass
                                                   (runs even when not required, e.g. on main after an upgrade)
    python3 scripts/run-routing-evals.py --check   exit 1 if a run is required and has not passed
    python3 scripts/run-routing-evals.py --waive   record a pass without running (the user's call)

`--run` bills the signed-in account: the whole suite costs about USD 2 to 3. Cases run
once, as in CI (`--tag routing`, so quarantined cases are skipped). A later `--run` on the
same routing state re-runs only the cases that have not passed yet; `--fresh` starts over.

The record is `<git dir>/routing-eval/<branch>`, with `/` written as `%2F`. It is tied to
a fingerprint of the frontmatter of every skill and agent and of every case file, so a
description or case change anywhere — on the branch, or arriving from main in a rebase or
merge — voids it, while a change to a skill's body does not. The hook in
.claude/hooks/require-change-review.py runs `--check` before `gh pr create`.

It cannot catch a regression that comes from a new Claude Code or model version with no
change in the repository, nor a case that fails only now and then.

Standard library only; case.yaml is read with the parser in check-eval-cases.py.
"""

import argparse
import hashlib
import importlib.util
import json
import re
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
MODEL = "claude-sonnet-5-5"  # keep in step with EVAL_MODEL in .github/workflows/plugin-evals.yml
EVAL_FLAGS = ["--eval-dir", "evals", "--trust-plugin", "--no-publish", "--ablation", "none",
              "--model", MODEL, "--threshold", "1"]


def _load_case_checker():
    spec = importlib.util.spec_from_file_location("check_eval_cases", HERE / "check-eval-cases.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


cases_lib = _load_case_checker()


def git(root, *args):
    out = subprocess.run(["git", *args], cwd=root, capture_output=True, text=True)
    return out.stdout if out.returncode == 0 else None


def frontmatter(text):
    """The lines between the opening and closing `---`, or the whole text when there are none."""
    if text is None:
        return None
    lines = text.splitlines()
    if lines and lines[0].strip() == "---":
        for i in range(1, len(lines)):
            if lines[i].strip() == "---":
                return "\n".join(lines[1:i])
    return text


def is_component(rel):
    parts = rel.split("/")
    return (len(parts) == 5 and parts[0] == "plugins" and parts[2] == "skills" and parts[4] == "SKILL.md") or \
           (len(parts) == 4 and parts[0] == "plugins" and parts[2] == "agents" and parts[3].endswith(".md"))


def is_case(rel):
    parts = rel.split("/")
    return parts[0] == "evals" and parts[-1] == "case.yaml" and "results" not in parts


def read(root, rel):
    path = root / rel
    return path.read_text(encoding="utf-8") if path.is_file() else None


def routing_changes(root, base):
    """Paths whose routing text the working tree changes against base."""
    changed = set((git(root, "diff", "--name-only", base, "--") or "").splitlines())
    changed |= set((git(root, "ls-files", "--others", "--exclude-standard") or "").splitlines())
    found = []
    for rel in sorted(changed):
        if is_case(rel):
            if git(root, "show", f"{base}:{rel}") != read(root, rel):
                found.append(rel)
        elif is_component(rel):
            if frontmatter(git(root, "show", f"{base}:{rel}")) != frontmatter(read(root, rel)):
                found.append(rel)
    return found


def suite(root):
    """(routing case names, fingerprint of every component's frontmatter and every case file)."""
    digest = hashlib.sha256(f"{MODEL}\n".encode())
    for path in sorted(root.glob("plugins/*/skills/*/SKILL.md")) + sorted(root.glob("plugins/*/agents/*.md")):
        rel = path.relative_to(root).as_posix()
        digest.update(f"{rel}\0{frontmatter(path.read_text(encoding='utf-8'))}\1".encode())
    names = []
    eval_root = root / "evals"
    for case_yaml in sorted(eval_root.rglob("case.yaml")) if eval_root.is_dir() else []:
        rel = case_yaml.relative_to(root).as_posix()
        if not is_case(rel):
            continue
        text = case_yaml.read_text(encoding="utf-8")
        digest.update(f"{rel}\0{text}\1".encode())
        try:
            data, _ = cases_lib.parse_case(text)
        except (cases_lib.ParseError, ValueError):
            continue  # check-eval-cases.py reports it
        tags = data.get("tags") if isinstance(data.get("tags"), list) else []
        if "routing" in tags:
            names.append(case_yaml.parent.name)
    return names, digest.hexdigest()


def marker_path(root):
    branch = (git(root, "branch", "--show-current") or "").strip()
    marker_dir = (git(root, "rev-parse", "--path-format=absolute", "--git-path", "routing-eval") or "").strip()
    if not branch or not marker_dir:
        return None
    return Path(marker_dir) / branch.replace("/", "%2F")


def load_record(marker, fingerprint):
    """The recorded state for this fingerprint, or an empty one."""
    try:
        record = json.loads(marker.read_text(encoding="utf-8"))
    except (OSError, ValueError, AttributeError):
        return {"passed": [], "complete": False}
    if not isinstance(record, dict) or record.get("fingerprint") != fingerprint:
        return {"passed": [], "complete": False}
    return record


def save_record(marker, fingerprint, passed, complete, how):
    marker.parent.mkdir(parents=True, exist_ok=True)
    marker.write_text(json.dumps({"fingerprint": fingerprint, "complete": complete, "how": how,
                                  "passed": sorted(passed)}, indent=1) + "\n", encoding="utf-8")


def version_warning(root, claude):
    """A warning when the local claude differs from the version the eval workflow pins, else None."""
    workflow = root / ".github" / "workflows" / "plugin-evals.yml"
    pinned = re.search(r"install\.sh \| bash -s (\S+)", workflow.read_text(encoding="utf-8")) \
        if workflow.is_file() else None
    try:
        local = subprocess.run([claude, "--version"], capture_output=True, text=True).stdout
    except OSError:
        return None
    found = re.search(r"\d+\.\d+\.\d+", local)
    if pinned and found and found.group(0) != pinned.group(1):
        return (f"warning: local claude {found.group(0)} differs from {pinned.group(1)}, which CI pins; "
                "a pass here may not hold there.")
    return None


def run_suite(root, claude, max_cost, concurrency):
    """Run every routing case in one invocation; return ({case: passed}, exit code, output)."""
    with tempfile.TemporaryDirectory() as tmp:
        out = Path(tmp) / "routing.json"
        cmd = [claude, "plugin", "eval", ".", "--tag", "routing", *EVAL_FLAGS, "-j", str(concurrency),
               "--max-cost-usd", str(max_cost), "--json", str(out),
               "--output-dir", str(root / "evals" / "results" / "local")]
        try:
            result = subprocess.run(cmd, cwd=root, capture_output=True, text=True)
        except OSError as exc:
            return {}, None, str(exc)
        try:
            data = json.loads(out.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return {}, result.returncode, (result.stdout + result.stderr).strip()
    outcome = {}
    for case in data.get("cases", []):
        arms = (case.get("arms") or {}).get("with") or []
        outcome[case.get("name")] = bool(arms) and all(arm.get("passed") for arm in arms)
    return outcome, result.returncode, (result.stdout + result.stderr).strip()


def run_case(root, claude, case, max_cost):
    cmd = [claude, "plugin", "eval", ".", "--case", case, *EVAL_FLAGS, "--max-cost-usd", str(max_cost),
           "--output-dir", str(root / "evals" / "results" / "local" / case)]
    try:
        result = subprocess.run(cmd, cwd=root, capture_output=True, text=True)
    except OSError as exc:
        return case, False, str(exc)
    return case, result.returncode == 0, (result.stdout + result.stderr).strip()


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    mode = ap.add_mutually_exclusive_group()
    mode.add_argument("--run", action="store_true", help="run the cases not yet passed (bills your account)")
    mode.add_argument("--check", action="store_true", help="exit 1 if a run is required and has not passed")
    mode.add_argument("--waive", action="store_true", help="record a pass without running the suite")
    ap.add_argument("--fresh", action="store_true", help="with --run, forget earlier passes and run every case")
    ap.add_argument("--root", type=Path, default=ROOT, help="repository root (default: this repository)")
    ap.add_argument("-j", "--concurrency", type=int, default=3, help="cases run at once (default 3)")
    ap.add_argument("--max-cost-usd", type=float, default=8.0, help="cost cap for a whole-suite run (default 8)")
    ap.add_argument("--claude", default="claude", help="the claude executable (default: claude on PATH)")
    args = ap.parse_args(argv)
    if args.fresh and not args.run:
        ap.error("--fresh only applies with --run")
    root = args.root

    base = (git(root, "merge-base", "HEAD", "origin/main") or "").strip()
    if not base:
        print("Cannot find the merge base with origin/main; run `git fetch origin` and try again.", file=sys.stderr)
        return 1
    git_dir = (git(root, "rev-parse", "--path-format=absolute", "--git-dir") or "").strip()
    if git_dir and any((Path(git_dir) / name).exists()
                       for name in ("MERGE_HEAD", "CHERRY_PICK_HEAD", "rebase-merge", "rebase-apply")):
        print("A merge, rebase or cherry-pick is in progress; finish it first.", file=sys.stderr)
        return 1
    changes = routing_changes(root, base)
    cases, fingerprint = suite(root)
    marker = marker_path(root)
    record = load_record(marker, fingerprint) if marker else {"passed": [], "complete": False}
    passed = set(record.get("passed", [])) & set(cases)

    if not changes and not args.run:
        if not args.check:
            print("This branch changes no skill or agent frontmatter and no eval case; no run is required.")
        return 0
    if args.check:
        dirty = [rel for rel in routing_changes(root, "HEAD")]
        if dirty:
            print(f"Uncommitted routing changes ({', '.join(dirty[:3])}): the pull request publishes HEAD, "
                  "so commit them, and run the suite on what you commit.", file=sys.stderr)
            return 1
        if marker is None or record.get("complete"):
            return 0
        print(f"This branch changes routing ({len(changes)} file(s), e.g. {changes[0]}), and the full routing "
              f"suite has not passed on its current state ({len(passed)} of {len(cases)} cases so far). Run "
              "`python3 scripts/run-routing-evals.py --run` (it bills the signed-in account, about USD 2 to 3 "
              "for the whole suite) and fix what fails. If the user explicitly waives the run, they record it "
              "themselves: python3 scripts/run-routing-evals.py --waive", file=sys.stderr)
        return 1
    if marker is None:
        print("Not on a branch; check one out first.", file=sys.stderr)
        return 1
    if args.waive:
        save_record(marker, fingerprint, passed, True, "waived")
        print(f"Recorded a waiver for the routing suite ({len(passed)} of {len(cases)} cases had passed).")
        return 0
    if not args.run:
        status = "passed" if record.get("complete") else f"{len(passed)} of {len(cases)} cases passed so far"
        print(f"This branch changes routing in {len(changes)} file(s); the full suite is required: {status}.")
        for rel in changes:
            print(f"  {rel}")
        return 0

    if args.fresh:
        passed = set()
    todo = [case for case in cases if case not in passed]
    if not todo:
        save_record(marker, fingerprint, passed, True, "passed")
        print(f"All {len(cases)} routing cases have already passed on this routing state; nothing to run.")
        return 0
    warning = version_warning(root, args.claude)
    if warning:
        print(warning, file=sys.stderr)
    failed = []
    if not passed:
        print(f"Running all {len(todo)} routing cases on {MODEL}, {args.concurrency} at a time.", flush=True)
        outcome, code, output = run_suite(root, args.claude, args.max_cost_usd, args.concurrency)
        passed |= {case for case, ok in outcome.items() if ok}
        failed = [case for case in todo if outcome.get(case) is False]
        not_run = [case for case in todo if case not in outcome]
        if not outcome:
            print(f"The suite did not run (exit {code}):\n" + "\n".join(output.splitlines()[-15:]), file=sys.stderr)
            return 1
        if not_run:
            print(f"{len(not_run)} case(s) did not run{' (the cost cap stopped the suite)' if code == 2 else ''}; "
                  "run --run again to run them.", file=sys.stderr)
            failed += not_run
    else:
        print(f"Re-running the {len(todo)} case(s) that have not passed yet: {', '.join(todo)}", flush=True)
        with ThreadPoolExecutor(max_workers=max(1, min(args.concurrency, 8))) as pool:
            for case, ok, output in pool.map(lambda c: run_case(root, args.claude, c, 1.0), todo):
                if ok:
                    passed.add(case)
                else:
                    failed.append(case)
                    print(f"FAIL {case}\n" + "\n".join("     " + l for l in output.splitlines()[-10:]), flush=True)
    complete = not failed
    save_record(marker, fingerprint, passed, complete, "passed" if complete else "partial")
    if failed:
        print(f"{len(failed)} of {len(cases)} case(s) failed: {', '.join(failed)}.\nReports: evals/results/local/. "
              "Fix them and run --run again; only the cases that have not passed run again.", file=sys.stderr)
        return 1
    print(f"All {len(cases)} routing cases passed; recorded for this branch.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
