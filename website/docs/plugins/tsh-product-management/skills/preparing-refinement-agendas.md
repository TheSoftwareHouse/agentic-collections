---
title: Preparing Refinement Agendas
sidebar_label: Preparing Refinement Agendas
sidebar_position: 14
description: Prepares a refinement or client meeting on one topic as an agenda of decisions — what is settled, what the team settles first, and each decision the meeting must make, with a recommendation, in the order of the process.
sources:
  - plugins/tsh-product-management/skills/preparing-refinement-agendas/
  - plugins/tsh-product-management/shared/asking-for-a-decision.md
sources_hash: "8f94152ab7f545ac30df2b551606c1d3340061277c2c6d2feed954f8e44d31ba"
---

# Preparing Refinement Agendas

**Plugin:** [TSH Product Management](/docs/plugins/tsh-product-management/)  
**Invoke:** `/tsh-product-management:preparing-refinement-agendas` (also model-invocable: it routes on "prepare the refinement on X", "what do we need to decide at the meeting about X", "build an agenda for the client call")  
**Used by:** no other skill or agent loads it.

A refinement fails in two ways: the room rediscovers something already decided, or it finds out mid-session that the decision it needs cannot be made. This skill prevents both. Its deliverable is an agenda of decisions, not a summary of the topic.

## How it works

1. **Fix the scope** in one sentence, shown before any work, with the stories in scope when the backlog has them.
2. **Gather** what the scope needs: the knowledge base, read by the rules of [Navigating Project Context](/docs/plugins/tsh-product-management/skills/navigating-project-context) and through the [`project-context-librarian`](/docs/plugins/tsh-product-management/agents/project-context-librarian) for a wide topic; the open questions; the `todo/` list; the backlog in the workshop folder; and earlier cleaned transcripts. Without a knowledge base it says so and works from the rest. It never reads a raw transcript.
3. **Sort every finding into one bucket.**

| Bucket          | Test                                                                        | What happens                                                                 |
| --------------- | --------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| **Decided**     | A binding decision record or a live document settles it, nothing contradicts | Stated as settled, not reopened                                              |
| **Contested**   | Two sources disagree                                                        | Routed to its decider                                                        |
| **Unknown**     | No source says anything                                                     | Routed to someone specific                                                   |
| **Unsupported** | The backlog asserts it, no source supports it                               | Surfaced every time: an assumption written as a requirement looks decided    |

4. **Route each open point to its decider.** Two sources the owner of a topic settles become a `todo/` finding, listed under _Before the meeting_ for the team to settle first. Only what the client or the tech team must answer becomes a question card in [Managing Open Questions](/docs/plugins/tsh-product-management/skills/managing-open-questions); the agenda cites its ID and keeps no second copy. A question not registered yet is written out and marked as such, never given a provisional ID.
5. **Write each decision request** with the six blocks of the plugin's question standard — the decision, today, already decided, the problem, at most three options, a recommendation — in plain words for the people in the room. Every item has a recommendation; a small choice gets one line per block. The items follow the process the topic goes through, not story numbers.
6. **Check story readiness**: a story with no acceptance criteria, or waiting on open cards, is flagged.
7. **Write**, after syncing the knowledge base again so the file is true when written, `specifications/<workshop-name>/refinement-prep.md` — scope, sources current to and the commit read, Decided, Before the meeting, Agenda, Unsupported, Story readiness — and report. New cards and todo rows are written only through their own skills, after the person agrees.

## Rules

| Severity | Rule                                                                                                          |
| -------- | ------------------------------------------------------------------------------------------------------------- |
| MUST     | Fix the scope in one sentence first                                                                           |
| MUST     | Every agenda item is a decision request with the six blocks and a recommendation                              |
| MUST     | Order the agenda by the process, never by story number                                                        |
| MUST     | A disagreement the owner of a topic settles goes to `todo/`; only client or tech-team questions become cards |
| NEVER    | Keep a second copy of a question card, or change a story, document or decision record                        |

## Related skills

- [Processing Workshop Transcripts](/docs/plugins/tsh-product-management/skills/processing-workshop-transcripts): cleans a meeting first, and compares it with the knowledge base.
- [Analyzing Discovery Context](/docs/plugins/tsh-product-management/skills/analyzing-discovery-context): researches a thin task before scoping; this skill prepares a meeting that must decide.
- [Managing Open Questions](/docs/plugins/tsh-product-management/skills/managing-open-questions): the register the agenda's questions live in.

## Source

[`SKILL.md`](https://github.com/TheSoftwareHouse/agentic-collections/blob/main/plugins/tsh-product-management/skills/preparing-refinement-agendas/SKILL.md)
