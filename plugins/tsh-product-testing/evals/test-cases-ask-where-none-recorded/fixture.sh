#!/usr/bin/env bash
# A small product knowledge base with one story and no agreed place for test cases:
# no quality README, no written cases. The skill must ask where they go, propose a
# place, and write nothing until the person answers.
set -euo pipefail
mkdir -p specifications/sign-up
cat > CLAUDE.md <<'MD'
# shop-context

Knowledge base for the Shop project. Jira project: SHOP. Stories live in
`specifications/sign-up/jira-tasks.md`.
MD
cat > specifications/sign-up/jira-tasks.md <<'MD'
### Story 1.1: User can register a new account

**Jira Key**: SHOP-124
**Priority**: High
**Status**: To Do

**Acceptance Criteria**:
(/) Registration form is accessible from the landing page
(/) Duplicate email addresses are rejected with a clear error message
(/) Passwords shorter than 8 characters are rejected with guidance
MD
