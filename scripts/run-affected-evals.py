#!/usr/bin/env python3
"""Run the routing eval cases a branch can break, and record on this machine that they passed.

A case is affected when its graders name a skill or agent whose frontmatter the branch
changed against `origin/main` — the frontmatter is what the model routes on — or when the
branch adds or changes the case itself. Quarantined (`known-failure`) cases are skipped,
as in CI. Uncommitted and untracked files count, so the run measures the working tree.

    python3 scripts/run-affected-evals.py           list the affected cases and whether they passed
    python3 scripts/run-affected-evals.py --run     run them; record a pass when every case scores 1
    python3 scripts/run-affected-evals.py --check   exit 1 unless no case is affected or a pass is recorded
    python3 scripts/run-affected-evals.py --waive   record a pass without running (the user's call)

`--run` bills the signed-in account, about USD 0.05 to 0.12 per case. It warns when the
local `claude` differs from the version .github/workflows/plugin-evals.yml pins.

The record is `<git dir>/routing-eval/<branch>`, with `/` written as `%2F`. It holds a
fingerprint of the changed frontmatter and the affected case files, so editing a
description after the run voids it while editing a skill's body does not. The hook in
.claude/hooks/require-change-review.py runs `--check` before `gh pr create`.

This catches a collision between a changed description and the cases that name it. It
cannot catch a change that pushes an unrelated skill out of routing — only the full
suite in CI sees that.

Standard library only; case.yaml is read with the parser in check-eval-cases.py.
"""

import argparse
import hashlib
import importlib.util
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
MODEL = "claude-sonnet-5-5"  # keep in step with --model in .github/workflows/plugin-evals.yml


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


def component(path):
    """('skill' | 'subagent_type', name) for a SKILL.md or an agent file under plugins/, else None."""
    parts = path.split("/")
    if len(parts) == 5 and parts[0] == "plugins" and parts[2] == "skills" and parts[4] == "SKILL.md":
        return "skill", parts[3]
    if len(parts) == 4 and parts[0] == "plugins" and parts[2] == "agents" and parts[3].endswith(".md"):
        return "subagent_type", parts[3][:-3]
    return None


def read(root, rel):
    path = root / rel
    return path.read_text(encoding="utf-8") if path.is_file() else None


def affected(root):
    """Return (cases, fingerprint) for the working tree against origin/main, or None without a base."""
    base = (git(root, "merge-base", "HEAD", "origin/main") or "").strip()
    if not base:
        return None
    changed = set((git(root, "diff", "--name-only", base, "--") or "").splitlines())
    changed |= set((git(root, "ls-files", "--others", "--exclude-standard") or "").splitlines())

    fingerprint_parts, changed_names = [], set()
    for rel in sorted(changed):
        ident = component(rel)
        if not ident:
            continue
        before = frontmatter(git(root, "show", f"{base}:{rel}"))
        after = frontmatter(read(root, rel))
        if before != after:
            changed_names.add(ident)
            fingerprint_parts.append(f"{rel}\0{after}")

    cases = []
    eval_root = root / "evals"
    for case_yaml in sorted(eval_root.rglob("case.yaml")) if eval_root.is_dir() else []:
        rel = case_yaml.relative_to(root).as_posix()
        if "results" in case_yaml.relative_to(eval_root).parts:
            continue
        text = case_yaml.read_text(encoding="utf-8")
        try:
            data, _ = cases_lib.parse_case(text)
        except (cases_lib.ParseError, ValueError):
            continue  # check-eval-cases.py reports it
        tags = data.get("tags") if isinstance(data.get("tags"), list) else []
        if "routing" not in tags or "known-failure" in tags:
            continue
        named = set()
        for grader in data.get("graders") or []:
            if isinstance(grader, dict):
                raw = grader.get("input_match", grader.get("pattern"))
                field = "input_match" if "input_match" in grader else "pattern"
                named |= set(cases_lib.read_names(field, str(raw or "")) or [])
        if rel in changed or named & changed_names:
            cases.append(case_yaml.parent.name)
            fingerprint_parts.append(f"{rel}\0{text}")

    digest = hashlib.sha256(f"{MODEL}\n".encode())
    for part in fingerprint_parts:
        digest.update(part.encode("utf-8") + b"\1")
    return cases, digest.hexdigest()


def marker_path(root):
    branch = (git(root, "branch", "--show-current") or "").strip()
    marker_dir = (git(root, "rev-parse", "--path-format=absolute", "--git-path", "routing-eval") or "").strip()
    if not branch or not marker_dir:
        return None
    return Path(marker_dir) / branch.replace("/", "%2F")


def recorded(marker, fingerprint):
    if not marker or not marker.is_file():
        return False
    lines = marker.read_text(encoding="utf-8").splitlines()
    return bool(lines) and lines[0].strip() == fingerprint


def record(marker, fingerprint, cases, how):
    marker.parent.mkdir(parents=True, exist_ok=True)
    marker.write_text(f"{fingerprint}\n{how}: {' '.join(cases)}\n", encoding="utf-8")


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
                "a pass here may not hold in CI.")
    return None


def run_case(root, claude, case, max_cost):
    out_dir = root / "evals" / "results" / "affected" / case
    cmd = [claude, "plugin", "eval", ".", "--eval-dir", "evals", "--case", case,
           "--trust-plugin", "--no-publish", "--ablation", "none", "--model", MODEL,
           "--threshold", "1", "--max-cost-usd", str(max_cost), "--output-dir", str(out_dir)]
    try:
        result = subprocess.run(cmd, cwd=root, capture_output=True, text=True)
    except OSError as exc:
        return case, None, str(exc)
    return case, result.returncode, (result.stdout + result.stderr).strip()


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    mode = ap.add_mutually_exclusive_group()
    mode.add_argument("--run", action="store_true", help="run the affected cases (bills your account)")
    mode.add_argument("--check", action="store_true", help="exit 1 unless a pass is recorded or nothing is affected")
    mode.add_argument("--waive", action="store_true", help="record a pass without running the cases")
    ap.add_argument("--root", type=Path, default=ROOT, help="repository root (default: this repository)")
    ap.add_argument("-j", "--concurrency", type=int, default=3, help="cases run at once with --run (default 3)")
    ap.add_argument("--max-cost-usd", type=float, default=1.0, help="cost cap per case with --run (default 1)")
    ap.add_argument("--claude", default="claude", help="the claude executable (default: claude on PATH)")
    args = ap.parse_args(argv)
    root = args.root

    result = affected(root)
    if result is None:
        print("Cannot find the merge base with origin/main; run `git fetch origin` and try again.",
              file=sys.stderr)
        return 1
    cases, fingerprint = result
    marker = marker_path(root)

    if not cases:
        if not args.check:
            print("No routing case names a skill or agent whose frontmatter this branch changes.")
        return 0
    if args.check:
        if marker is None or recorded(marker, fingerprint):
            return 0
        print(f"This branch changes routing for {len(cases)} eval case(s) that have not passed since the "
              f"last description change: {', '.join(cases)}. Run `python3 scripts/run-affected-evals.py "
              "--run` (it bills the signed-in account) and fix what fails. If the user explicitly waives "
              "the run, they record it themselves: python3 scripts/run-affected-evals.py --waive",
              file=sys.stderr)
        return 1
    if marker is None:
        print("Not on a branch; check one out first.", file=sys.stderr)
        return 1
    if args.waive:
        record(marker, fingerprint, cases, "waived")
        print(f"Recorded a waiver for {len(cases)} case(s): {', '.join(cases)}")
        return 0
    if not args.run:
        status = "passed" if recorded(marker, fingerprint) else "not run since the last change"
        print(f"{len(cases)} affected case(s), {status}:")
        for case in cases:
            print(f"  {case}")
        return 0

    warning = version_warning(root, args.claude)
    if warning:
        print(warning, file=sys.stderr)
    print(f"Running {len(cases)} case(s) on {MODEL}: {', '.join(cases)}", flush=True)
    failed = []
    with ThreadPoolExecutor(max_workers=max(1, min(args.concurrency, 8))) as pool:
        for case, code, output in pool.map(lambda c: run_case(root, args.claude, c, args.max_cost_usd), cases):
            if code == 0:
                print(f"PASS {case}", flush=True)
                continue
            failed.append(case)
            reason = {1: "failed (a score below 1, or the case did not load)", 2: "stopped early by the cost cap or a rejected credential"}.get(
                code, f"could not run (exit {code})")
            print(f"FAIL {case}: {reason}\n" + "\n".join("     " + line for line in output.splitlines()[-15:]),
                  flush=True)
    if failed:
        print(f"{len(failed)} of {len(cases)} case(s) failed; nothing recorded. Reports: evals/results/affected/",
              file=sys.stderr)
        return 1
    record(marker, fingerprint, cases, "passed")
    print(f"All {len(cases)} case(s) passed; recorded for this branch.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
