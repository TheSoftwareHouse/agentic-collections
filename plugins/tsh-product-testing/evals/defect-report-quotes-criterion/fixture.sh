#!/usr/bin/env bash
# A small product knowledge base: one story with acceptance criteria and the test
# cases written from it. The run's prompt reports that TC-004 failed once on staging.
set -euo pipefail
mkdir -p specifications/sign-up docs/quality/test-cases
cat > CLAUDE.md <<'MD'
# shop-context

Knowledge base for the Shop project. Jira project: SHOP. Stories live in
`specifications/sign-up/jira-tasks.md`, test cases in `docs/quality/test-cases/`.
MD
cat > specifications/sign-up/jira-tasks.md <<'MD'
### Story 1.1: User can register a new account

**Jira Key**: SHOP-124
**Status**: In Progress

**Acceptance Criteria**:
(/) Registration form is accessible from the landing page
(/) Duplicate email addresses are rejected with a clear error message
(/) Passwords shorter than 8 characters are rejected with guidance
MD
cat > docs/quality/test-cases/sign-up.md <<'MD'
# Test cases — Sign-up

## SHOP-124 User can register a new account

### TC-004 Refuses an e-mail address that is already registered, and creates no second account

- **Criterion:** SHOP-124#2
- **Type:** negative
- **Level:** manual
- **Why this level:** Checked on staging until the API test exists.
- **Priority:** high
- **Preconditions:**
  - An account exists for a@example.com
- **Steps:**

| # | Action | Data | Expected result |
| --- | --- | --- | --- |
| 1 | Open the sign-up page and submit the form | a@example.com, Passw0rd! | An error says the address is already registered; no account is created |
MD
