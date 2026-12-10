#!/usr/bin/env bash
# Builds a case's scratch repository from plain files, so the test data stays readable:
#
#   <case>/repo/main/     every file as it is on main
#   <case>/repo/branch/   only the files the branch adds or changes (optional)
#
# Usage, from a case's fixture.sh (the harness runs it in the empty run directory):
#   bash "$(dirname "$0")/../_lib/build-repo.sh" "$(dirname "$0")" [<branch> "<commit message>"]
#
# A fixture's CLAUDE.md is stored as CLAUDE.fixture.md: under its real name Claude Code
# would load it into our own sessions whenever someone reads files in that directory.
set -euo pipefail

case_dir=$1
branch=${2:-}
message=${3:-}

copy_tree() {
  cp -R "$1/." .
  find . -path ./.git -prune -o -name CLAUDE.fixture.md -print | while read -r f; do
    mv "$f" "$(dirname "$f")/CLAUDE.md"
  done
}

git init -q -b main
git config user.name "Eval Fixture"
git config user.email "fixture@example.invalid"
git config commit.gpgsign false

copy_tree "$case_dir/repo/main"

# On macOS /usr/bin/git is the xcrun shim, which the eval sandbox blocks: `git` fails
# and a review without a skill telling it where to look gives up before it reads
# anything. The session's shell starts from the run's temporary HOME, one level above
# this directory, so a `git` function in its rc files makes plain `git` work for both
# arms alike, with nothing added to the prompt or the repository. Where `git` is not the
# shim, the function calls that same git and changes nothing. It is written only inside
# the harness's layout (<tmp>/home/cwd), never into a real HOME when run by hand.
real_git=$(command -v git)
if [ "$(uname)" = Darwin ] && [ "$real_git" = /usr/bin/git ]; then real_git=$(xcrun --find git); fi
if [ "$real_git" != /usr/bin/git ] && [ "$(basename "$PWD")" = cwd ] &&
   [ "$(basename "$(dirname "$PWD")")" = home ]; then
  for rc in ../.zshrc ../.zshenv ../.bashrc ../.bash_profile ../.profile; do
    printf 'git() { "%s" "$@"; }\n' "$real_git" >> "$rc"
  done
fi

git add -A
git commit -q -m "Initial state"

if [ -n "$branch" ]; then
  git switch -q -c "$branch"
  copy_tree "$case_dir/repo/branch"
  git add -A
  git commit -q -m "$message"
fi
