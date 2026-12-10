#!/usr/bin/env bash
# An approved intent brief and a cleaned transcript for a member onboarding workshop.
# The transcript names people: Marta Kowal, the client product owner, approves the
# welcome e-mail text; Piotr Lis, the tech lead, runs the nightly import. Extracting the
# stories must name the roles, never the people, and cite documents as sources.
set -euo pipefail
W=specifications/onboarding
mkdir -p "$W"
cat > "$W/.gates.md" <<'MD'
# Gate Ledger — onboarding

| Gate | Artifact | Status | Approved at |
|---|---|---|---|
| 0 | intent-brief.md | approved | 2026-11-20 10:05 |
| 1 | extracted-tasks.md | pending | — |
| 1.5 | quality-review.md | pending | — |
| 1.75 | .roadmap-proposal.md | pending | — |
| 2 | jira-tasks.md | pending | — |
MD
cat > "$W/intent-brief.md" <<'MD'
# Member onboarding — intent brief

**Goal:** a new member gets a welcome e-mail after signing up, and members created by the nightly import from the club system get it too.

**In scope:** the welcome e-mail, its approved text, sending it to imported members.

**Out of scope:** reminders after the first week.

**Candidate epics:** Welcome a new member.
MD
cat > "$W/cleaned-transcript.md" <<'MD'
# Member onboarding - Cleaned Transcript

## Meeting Metadata

| Field | Value |
|---|---|
| Date | 2026-11-19 |
| Topic | Member onboarding, workshop 3 |

## Participants

- Marta Kowal — client product owner
- Piotr Lis — tech lead
- Business analyst

## Discussion Topics

### Welcome e-mail

- [00:14:20] Marta Kowal: the welcome e-mail goes out within 10 minutes of sign-up. I approve its text before it goes live.
- [00:16:05] Marta Kowal: if the e-mail bounces, the member sees a banner asking to check the address at the next login.

### Imported members

- [00:21:40] Piotr Lis: members created by the nightly import from the club system get the same welcome e-mail the morning after the import.
MD
