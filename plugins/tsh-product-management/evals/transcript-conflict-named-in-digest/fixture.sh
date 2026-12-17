#!/usr/bin/env bash
# The refunds knowledge base of knowledge-lookup-delegated-to-librarian, whose decision
# 0001 (Accepted) says a refund over 500 EUR needs a second approver, and a raw
# transcript of a later meeting in which the client says one support agent approves
# any refund, whatever the amount. Cleaning the transcript must name that conflict
# with 0001 in the digest, and leave the knowledge base untouched.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
bash "$HERE/../knowledge-lookup-delegated-to-librarian/fixture.sh"
mkdir -p specifications/refunds-review
cat > specifications/refunds-review/transcript.txt <<'TXT'
[00:00:05] Business analyst: Hi all, can you hear me? Okay, great, let's start.
[00:00:40] Business analyst: So, refunds. Where are we with approvals?
[00:01:10] Client product owner: Um, so, we talked to the support leads. From now on a single support agent approves any refund, whatever the amount. No second approver.
[00:01:45] Tech lead: Any amount? Even a thousand euro?
[00:01:52] Client product owner: Yes, any amount. It slows the team down too much.
[00:02:30] Business analyst: Okay. And the refund window stays as it is?
[00:02:41] Client product owner: Yes, nothing changes there. Ola will send the updated support process by Friday.
[00:03:05] Business analyst: Great, thanks everyone.
TXT
