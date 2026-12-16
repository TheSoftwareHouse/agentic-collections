#!/usr/bin/env bash
# An approved intent brief and a cleaned transcript for a residents' parking-permit
# workshop, with three candidate epics. The material is full of things that tempt a
# finer cut: declined payments, a refused plate, a limit of two permits, reminders by
# two channels, a late renewal. Each is a criterion of a story, never a story of its
# own. Cut by the story test the backlog has 7 stories; cut too fine it has 15 or more.
set -euo pipefail
W=specifications/parking-permits
mkdir -p "$W"
cat > "$W/.gates.md" <<'MD'
# Gate Ledger — parking-permits

| Gate | Artifact | Status | Approved at |
|---|---|---|---|
| 0 | intent-brief.md | approved | 2026-11-24 09:40 |
| 1 | extracted-tasks.md | pending | — |
| 1.5 | quality-review.md | pending | — |
| 1.75 | .roadmap-proposal.md | pending | — |
| 2 | jira-tasks.md | pending | — |
MD
cat > "$W/intent-brief.md" <<'MD'
# Residents' parking permits — intent brief

**Goal:** a resident buys and renews a parking permit for their street zone online, and a parking officer checks a parked car against the permits on the street.

**In scope:** buying a permit, renewing it, the reminders before it ends, the officer's plate check, the office's review of rejected address proofs.

**Out of scope:** visitor permits, fines, refunds.

**Candidate epics:**

1. Buy a permit
2. Keep a permit valid
3. Check permits on the street
MD
cat > "$W/cleaned-transcript.md" <<'MD'
# Residents' parking permits - Cleaned Transcript

## Meeting Metadata

| Field | Value |
|---|---|
| Date | 2026-11-23 |
| Topic | Residents' parking permits, workshop 2 |

## Participants

- Client product owner
- Head of the permit office
- Business analyst

## Discussion Topics

### Buying a permit

- [00:05:10] Client product owner: a resident enters the plate number, picks the zone of their address and uploads a proof of address, a PDF or a photo up to 5 MB.
- [00:06:30] Client product owner: a plate number that is not 4 to 8 letters and digits is refused on the form, before anything is sent.
- [00:07:45] Client product owner: a permit is for 6 or 12 months and costs 60 or 100 EUR. Payment is by card only.
- [00:08:20] Client product owner: when the card is declined, no permit is created and the page says the payment did not go through.
- [00:09:05] Head of the permit office: a household has at most two permits. A third request is refused with a message that names the two plates it already has.
- [00:10:40] Client product owner: after payment the resident gets the permit by e-mail within 10 minutes, as a PDF with the plate, the zone and the last day.
- [00:12:15] Head of the permit office: the office looks at each proof of address. A clerk accepts it or rejects it with a reason from a fixed list: unreadable, wrong address, older than 3 months.
- [00:13:30] Head of the permit office: when a clerk rejects the proof, the resident gets an e-mail with the reason and has 14 days to upload a new one. After 14 days the permit ends.

### Keeping a permit valid

- [00:20:05] Client product owner: 30 days and 7 days before the last day the resident gets a reminder, by e-mail, and by SMS as well when a phone number is on the account.
- [00:21:50] Client product owner: renewing takes one step: the resident confirms the plate and the period and pays. No new proof of address unless the address changed.
- [00:23:10] Client product owner: a permit can be renewed up to 14 days after its last day. Later the resident buys a new one, and the page says so.
- [00:24:40] Head of the permit office: a resident changes the plate on a permit once in its period, free of charge. A second change is refused, with the date of the first.

### Checking on the street

- [00:31:00] Head of the permit office: a parking officer types a plate into the phone and sees valid, ended or no permit, with the zone and the last day.
- [00:32:20] Head of the permit office: a permit valid in another zone shows as "wrong zone", with the zone it is valid in.
- [00:33:45] Head of the permit office: with no signal the phone says the check is not available. It never shows a result from memory.
- [00:35:10] Head of the permit office: each check is kept with the officer, the plate, the time and the result, and the head of the office sees the list of a day's checks.
MD
