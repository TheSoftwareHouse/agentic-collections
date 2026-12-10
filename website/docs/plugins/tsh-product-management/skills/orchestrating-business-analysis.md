---
title: Orchestrating Business Analysis
sidebar_label: orchestrating-business-analysis
sidebar_position: 4
description: Runs the business-analysis workflow end to end from the main conversation, from workshop material to Jira-ready epics and stories and a delivery roadmap, behind five human review gates.
sources:
  - plugins/tsh-product-management/skills/orchestrating-business-analysis/
  - plugins/tsh-product-management/skills/analyze-materials/SKILL.md
  - plugins/tsh-product-management/skills/explore-materials/SKILL.md
  - plugins/tsh-product-management/shared/asking-for-a-decision.md
sources_hash: "8c9574485984714fc35902ffe03d5eb9fed685cfa76553d91a3db66ddd028979"
---

# Orchestrating Business Analysis

**Plugin:** `tsh-product-management`  
**Invoke:** `/tsh-product-management:orchestrating-business-analysis`. Claude also loads it when a request matches its description. The entry-point commands [`analyze-materials`](/docs/plugins/tsh-product-management/skills/analyze-materials) and [`explore-materials`](/docs/plugins/tsh-product-management/skills/explore-materials) both invoke it.  
**Used by:** [`analyze-materials`](/docs/plugins/tsh-product-management/skills/analyze-materials), [`explore-materials`](/docs/plugins/tsh-product-management/skills/explore-materials) (Explore Mode)

Runs the business-analysis workflow from the main conversation. The main conversation is the orchestrator: it owns the materials, the gates, the files and the Jira mutations, while the reading and drafting run in read-only worker subagents so their document parsing stays out of its context. Output is business-oriented throughout: epics and stories a stakeholder understands without technical knowledge, with technical notes only where the workshop raised them.

## Key Areas

| Area | Coverage |
| :-- | :-- |
| **Entry points** | Workshop materials start at transcript processing. Jira issue keys or a project key skip to Import Mode in [`formatting-jira-issues`](/docs/plugins/tsh-product-management/skills/formatting-jira-issues) and join at the quality review. Explore Mode produces `workshop-context-summary.md` and stops, with no epics or stories unless the user asks to continue |
| **Review gates** | Five gates: 0 (intent brief), 1 (extraction), 1.5 (quality review), 1.75 (roadmap proposal), 2 (Jira push). Every approval is written to the ledger before the action it unlocks |
| **Gate ledger** | `specifications/<workshop-name>/.gates.md` is the source of truth, not the conversation. The Gate 2 row names the target project key, which the Jira-write hook matches against |
| **Protected Status Policy** | Tasks with status Done, PO APPROVE or Cancelled are protected, and a task in progress has a frozen body too. A change to a Done, PO APPROVE or in-progress task goes only as a Changelog entry at the end of its description; at the push a Done or PO APPROVE issue reopens to To Do with a comment, and a Cancelled task takes no change. The policy block is pasted verbatim into any delegation prompt that touches existing tasks |
| **Delegation** | Read-only workers do the reading and drafting; the orchestrator keeps every question, persistent write and Jira mutation. When the volume calls for it, workers run in parallel without asking — how many is a technical choice, said in one line — and parallel `Agent` calls go out in one message. At most 5 workers run at once |
| **Roadmap** | Planned by a single `roadmap-planner` by default and never fanned out, because reconciliation needs the whole epic set in one context. The proposal is written to `.roadmap-proposal.md`, then to the project roadmap only after Roadmap Review approval |
| **Jira access** | Through whichever Atlassian MCP server the session exposes, with tool names discovered before the first push instead of assumed. Reads are never gated; the push follows a fixed safe sequence |
| **Exclusions** | No technical specifications or architecture decisions, no implementation, test or deployment plans, no story point estimates. Where the work needs one of those, the gap is named to the user |

## Non-negotiable rules

- Record every gate approval in `.gates.md` before taking the action it unlocks.
- Keep the Jira gate's ledger row numbered `2`. The `PreToolUse` hook matches it by number, which is why Roadmap Review is `1.75`.
- Never push to Jira before Gate 2 is recorded. If a write is blocked, verify the ledger instead of working around the hook.
- Keep every user-facing question, persistent write and Jira mutation in the main conversation. Workers write nothing and speak to nobody.
- Never fan out roadmap planning.
- Never guess where you could ask: exhaust the materials first, then ask.
- Run the backlog check, `scripts/check_backlog.py`, before Gate 1 and Gate 2, and never ask either gate while it reports a blocking finding: a story with no acceptance criteria, broken criterion numbering or a repeated criterion, a question ID no register holds, a reference to nothing, a Jira field over 32,767 characters, or a change to a task protected at import other than a new Changelog entry. Its advisory findings — vague words, no error path, open markers, closed questions still cited — are listed at the gate, a check it could not run is named as skipped, and its JSON goes to the quality reviewer verbatim. A backlog with no story heading it can read, or question IDs in another form than `Q-NNN` such as `OQ-3`, are reported as "format not recognised" (exit 3): never a pass, and a block only when a check that needs no story heading finds something, such as a protected task changed since the import. The gate asks the person, and the answer is recorded under **Checks not run** in the ledger.
- Ask Gate 2 only after the `backlog-quality-reviewer` agent's `Verdict: READY FOR REFINEMENT`, routing on that last line and never giving the verdict itself. Each story gets at most two rework rounds, counted in a _Rework rounds_ table of `.gates.md` keyed by story, never by a number the Jira hook could read as Gate 2; then the user decides. A change the user asks for is not a round.
- Ask every gate question as a briefing, by the plugin's `shared/asking-for-a-decision.md`: the decision, how it works today, what is already decided, the problem, at most three options and one recommendation, in that order, with the recommended option first. A small choice gets one line per block; the order and the recommendation stay. A technical choice about how the session runs, such as how many workers, is not asked at all.

## How it works

1. Create the gate ledger at `specifications/<workshop-name>/.gates.md`. A ledger that already records an approved gate means a resume: before writing anything, list every decision, transcript or source newer than the dates in its _Sources_ table — the knowledge base through `git log`, the workshop folders by file date — say so in one line when there is nothing, and stop to ask which gate to reopen when something newer changes the scope. Each gate records its sources there, and after each gate the workflow offers a fresh session with the line that resumes it.
2. Process the transcript with [`processing-workshop-transcripts`](/docs/plugins/tsh-product-management/skills/processing-workshop-transcripts) when raw discussion material is supplied.
3. Analyze the remaining materials and the project baseline with [`analyzing-discovery-context`](/docs/plugins/tsh-product-management/skills/analyzing-discovery-context). This is the phase that most often justifies parallel workers. If `domain-dictionary.md` exists for the project it is consumed as canonical terms; otherwise the skill suggests [`/tsh-product-management:domain-dictionary`](/docs/plugins/tsh-product-management/skills/domain-dictionary).
4. Draft the intent brief with [`extracting-epics-and-stories`](/docs/plugins/tsh-product-management/skills/extracting-epics-and-stories), then run and record Gate 0.
5. Extract epics and stories, run the backlog check on `extracted-tasks.md` until it reports no blocking finding, then run and record Gate 1. Then hand the backlog's open questions to [`managing-open-questions`](/docs/plugins/tsh-product-management/skills/managing-open-questions), all in one change: the knowledge base's register when there is one, otherwise the workshop folder's. The backlog keeps only their `Q-NNN` IDs. Gate 1.5's questions later go onto the same register branch while it is not merged.
6. Run the quality review with [`reviewing-backlog-quality`](/docs/plugins/tsh-product-management/skills/reviewing-backlog-quality) automatically after Gate 1. Present the suggestions file-first at Gate 1.5, apply what the user accepts, and record it.
7. Summarize what changed in `extracted-tasks.md` and proceed only on confirmation.
8. Send the confirmed tasks, accepted findings, baseline and any existing roadmap to a single [`roadmap-planner`](/docs/plugins/tsh-product-management/agents/roadmap-planner), which applies [`planning-delivery-roadmaps`](/docs/plugins/tsh-product-management/skills/planning-delivery-roadmaps) and returns an in-memory proposal. Write it to `.roadmap-proposal.md`. The orchestrator may instead apply `planning-delivery-roadmaps` inline, and says that it did and why.
9. Run Roadmap Review from the file and record the approval in the `1.75` row. Only then create or update `specifications/projects/<project-name>/roadmap.md`.
10. Format for Jira with [`formatting-jira-issues`](/docs/plugins/tsh-product-management/skills/formatting-jira-issues) and save `jira-tasks.md`.
11. Run Gate 2: first the backlog check on `jira-tasks.md`, with the import snapshot when the backlog came from Jira, until it reports no blocking finding; the reviewer's verdict, until its last line reads `Verdict: READY FOR REFINEMENT`, at most two rework rounds per story before the user decides; and the comparison with Jira, so nothing edited in Jira since the import or the last push is overwritten without a yes, and a task finished there since is marked protected locally before the gate; then confirm the target project and push scope, and record the approval before any write call.
12. Push, read the issues back to verify, archive the session artifacts and refresh the project baseline.

The skill ends with exactly one suggested next step and the command to run, without running it. If the session ended before Gate 2, it names the gate it stopped at, the file that holds the current state, and how to resume.

## Session artifacts

In `specifications/<workshop-name>/`: `.gates.md`, `cleaned-transcript.md`, `workshop-context-summary.md` (Explore Mode only), `intent-brief.md`, `extracted-tasks.md`, `quality-review.md`, `.roadmap-proposal.md` (draft) and `jira-tasks.md`.

Outliving the session, in `specifications/projects/<project-name>/`: `roadmap.md`, `task-baseline.md` and `domain-dictionary.md`. The dictionary keeps its own gate ledger, `.dictionary-gates.md`, at that same project scope.

## References

| Reference | Load when |
| :-- | :-- |
| `review-gates-and-ledger.md` | Before the first gate and before recording any approval: the five gates, the ledger format, the hook interlock, how to ask well |
| `shared/asking-for-a-decision.md` (the plugin's) | Before any question that asks the user to decide: the six blocks, the words, how to ask |
| `protected-status-policy.md` | Whenever existing tasks are in play and before every delegation that touches them |
| `delegating-to-workers.md` | Before spawning any worker: routing, when to parallelize, the prompt contract, merge rules — among them folding a worker's story that fails the story test into the one it belongs to |
| `working-with-jira.md` | Any Jira read, push or iteration-mode session |
| `reading-workshop-materials.md` | Processing PDFs, designs or mixed material bundles |

## Related skills

[`processing-workshop-transcripts`](/docs/plugins/tsh-product-management/skills/processing-workshop-transcripts), [`analyzing-discovery-context`](/docs/plugins/tsh-product-management/skills/analyzing-discovery-context), [`extracting-epics-and-stories`](/docs/plugins/tsh-product-management/skills/extracting-epics-and-stories), [`reviewing-backlog-quality`](/docs/plugins/tsh-product-management/skills/reviewing-backlog-quality), [`planning-delivery-roadmaps`](/docs/plugins/tsh-product-management/skills/planning-delivery-roadmaps), [`formatting-jira-issues`](/docs/plugins/tsh-product-management/skills/formatting-jira-issues) and [`domain-dictionary`](/docs/plugins/tsh-product-management/skills/domain-dictionary). The Jira-write hook that enforces Gate 2 is described on the [plugin page](/docs/plugins/tsh-product-management/).

## Source

[`plugins/tsh-product-management/skills/orchestrating-business-analysis/SKILL.md`](https://github.com/TheSoftwareHouse/agentic-collections/blob/main/plugins/tsh-product-management/skills/orchestrating-business-analysis/SKILL.md)
