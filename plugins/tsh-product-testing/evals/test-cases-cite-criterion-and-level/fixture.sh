#!/usr/bin/env bash
# A small product knowledge base: one story with three acceptance criteria, no code,
# and the agreed place for test cases already recorded in docs/quality/README.md.
set -euo pipefail
mkdir -p specifications/sign-up docs/quality/test-cases
cat > CLAUDE.md <<'MD'
# shop-context

Knowledge base for the Shop project. Jira project: SHOP. Stories live in
`specifications/sign-up/jira-tasks.md`; quality material in `docs/quality/`.
MD
cat > docs/quality/README.md <<'MD'
# Quality

Test cases: `docs/quality/test-cases/`, one file per feature.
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
