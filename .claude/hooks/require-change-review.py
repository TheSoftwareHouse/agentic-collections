#!/usr/bin/env python3
"""PreToolUse hook: block `gh pr create` until the change-reviewer agent has
reviewed the current branch and, when the branch changes routing, the full routing
eval suite has passed on this machine.

The agent writes the marker `<git dir>/change-review/<branch>` as its last step,
with `/` in the branch name written as `%2F`. The marker records that a review
ran on this branch, not that it passed, and survives later commits, so fixing the
findings needs no second review. Exit code 2 blocks the tool call and shows
stderr to Claude.

Only a branch whose commits since `origin/main` touch `plugins/`, `evals/` or
`.claude/` needs the review; documentation-only changes pass. When the merge base
with `origin/main` cannot be found, the review is required.

The eval half runs `scripts/run-routing-evals.py --check` from the repository the
command runs in; that script decides whether the branch changes routing and where
the pass is recorded. A repository without the script skips it.

It is a reminder, not a lock: a command hidden in `bash -c`, backticks or a
script is not seen, and `--head <other branch>` is checked against the current
branch.
"""
import json
import os
import re
import shlex
import subprocess
import sys

OPERATORS = set(";&|()\n")
ASSIGNMENT = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*=")
REPO_FLAGS = {"-R", "--repo"}
REVIEWED_PATHS = ("plugins/", "evals/", ".claude/")


def segments(command):
    """Yield the argv of each simple command, splitting on shell operators and
    respecting quotes, so text inside a quoted argument is never a command."""
    lexer = shlex.shlex(command.replace("\n", " ; "), posix=True, punctuation_chars=True)
    lexer.whitespace_split = True
    current = []
    try:
        for token in lexer:
            if token and set(token) <= OPERATORS:
                yield current
                current = []
            else:
                current.append(token)
    except ValueError:  # unbalanced quotes: judge what was read so far
        pass
    yield current


def opens_pull_request(argv):
    while argv and ASSIGNMENT.match(argv[0]):
        argv = argv[1:]
    if not argv or os.path.basename(argv[0]) != "gh":
        return False
    rest = argv[1:]
    while rest and (rest[0] in REPO_FLAGS or rest[0].startswith("--repo=")):
        rest = rest[1:] if rest[0].startswith("--repo=") else rest[2:]
    if len(rest) < 2 or rest[0] != "pr" or rest[1] not in ("create", "new"):
        return False
    return not any(arg in ("--help", "-h") for arg in rest[2:])


def git(cwd, *args):
    try:
        out = subprocess.run(["git", *args], cwd=cwd, capture_output=True, text=True)
    except OSError:
        return ""
    return out.stdout.strip() if out.returncode == 0 else ""


def needs_review(cwd):
    base = git(cwd, "merge-base", "HEAD", "origin/main")
    if not base:
        return True
    changed = git(cwd, "diff", "--name-only", base, "HEAD").splitlines()
    return any(path.startswith(REVIEWED_PATHS) for path in changed)


def eval_problem(cwd):
    """The routing-evals script's complaint, or None when it passes or is absent."""
    top = git(cwd, "rev-parse", "--show-toplevel")
    script = os.path.join(top, "scripts", "run-routing-evals.py") if top else ""
    if not script or not os.path.isfile(script):
        return None
    try:
        out = subprocess.run([sys.executable, script, "--check"], cwd=top,
                             capture_output=True, text=True, timeout=60)
    except (OSError, subprocess.TimeoutExpired):
        return None
    if out.returncode == 0:
        return None
    return out.stderr.strip() or "scripts/run-routing-evals.py --check failed."


def main():
    try:
        event = json.load(sys.stdin)
        command = event["tool_input"]["command"]
    except (ValueError, KeyError, TypeError):
        return 0
    if not isinstance(command, str) or not any(opens_pull_request(argv) for argv in segments(command)):
        return 0
    cwd = event.get("cwd") if isinstance(event.get("cwd"), str) else None
    if cwd and not os.path.isdir(cwd):
        cwd = None
    branch = git(cwd, "branch", "--show-current")
    marker_dir = git(cwd, "rev-parse", "--path-format=absolute", "--git-path", "change-review")
    if not branch or not marker_dir:
        return 0
    problems = []
    marker = os.path.join(marker_dir, branch.replace("/", "%2F"))
    if not os.path.isfile(marker) and needs_review(cwd):
        problems.append(
            f"No change review recorded for branch '{branch}'. Run the change-reviewer "
            "agent on this branch and address its findings before opening the pull "
            "request. If the user explicitly waives the review, they create the marker "
            f"themselves: mkdir -p '{marker_dir}' && git rev-parse HEAD > '{marker}'"
        )
    evals = eval_problem(cwd)
    if evals:
        problems.append(evals)
    if not problems:
        return 0
    print("\n\n".join(problems), file=sys.stderr)
    return 2


if __name__ == "__main__":
    sys.exit(main())
