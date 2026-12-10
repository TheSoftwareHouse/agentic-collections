---
title: Reviewing Backlog Quality
sidebar_label: reviewing-backlog-quality
sidebar_position: 8
description: Reviews an approved epic and story list for gaps, missing edge cases and delivery-readiness problems, and produces individually accept-or-reject suggestions.
sources:
  - plugins/tsh-product-management/skills/reviewing-backlog-quality/
  - plugins/tsh-product-management/skills/orchestrating-business-analysis/SKILL.md
sources_hash: "620bd9bbf4e878760e3483adfe0e40f772efe3a5e203c4411d9513748f1bd006"
---

# Reviewing Backlog Quality

**Plugin:** `tsh-product-management`  
**Invoke:** `/tsh-product-management:reviewing-backlog-quality`. Claude also loads it when a request matches its description.  
**Used by:** [`orchestrating-business-analysis`](/docs/plugins/tsh-product-management/skills/orchestrating-business-analysis) (step 6, run automatically after Gate 1) and the [`backlog-quality-reviewer`](/docs/plugins/tsh-product-management/agents/backlog-quality-reviewer) agent, which preloads it.

Runs a structured gap analysis over a Gate 1-approved task list and turns each finding into a suggestion the user accepts or rejects individually. The audit trail is `quality-review.md`; accepted suggestions are applied to `extracted-tasks.md`. It also applies to an imported Jira backlog. It makes no technical architecture decisions, no effort estimates or priority changes, adds no scope the source materials or a universal pattern do not imply, and does no Jira writes: Jira access is read-only, for enrichment only.

## Key Areas

| Area | Coverage |
| :-- | :-- |
| **Review modes** | Lite is the default for small, low-risk workshops (roughly up to 3 epics and 12 stories) and runs passes A, B, E, H, I, K, L, then R. Full is for larger workshops, regulated domains, high-risk scope or on request, and runs A to J, K, L, then R |
| **Analysis passes** | A entity lifecycle, B cross-feature state validation, C bulk operation idempotency, D actor dashboard completeness, E precondition guards, F third-party boundary clarity, G platform operations perspective, H error state and edge case coverage, I notification and communication gaps, J domain-specific research, K terminology consistency, L criteria quality, R pre-roadmap delivery-readiness |
| **Pass K** | Checks the task list against the project's domain dictionary. It runs in both modes only when a dictionary exists; otherwise the skip is recorded in the review output |
| **Pass L** | Judges the criteria that exist, in both modes. Per criterion: can QA test it without asking what "correct" means, could two developers build different things, is there a number where it uses an adjective, does it carry one behaviour, does it keep "nothing found" apart from "the request failed", and is its outcome observable by its actor — a person or another system, so an API response, an error code, an event or a file delivered to a partner is valid, and only internal detail (tables, columns, classes, call order) is flagged. Across sibling stories: a retry or time limit in one story and not its sibling, numbers on one screen that do not add up, a race exposed by a removed waiting step, a mandatory field that skips records loaded at launch, and a story that is only an error path, a validation, a variant or a limit of its sibling — folded into that sibling by `MODIFY_STORY` — or one that holds two things its actor sets out to do. Every finding carries the rewrite; a value no source gives is never invented — the rewrite holds a visible placeholder and the suggestion proposes a question |
| **Known traps** | Before the passes it reads `references/known-traps.md` — defects that once passed a review, each as a mechanism and a check: an empty search is not evidence of absence, Jira's limit is measured after rendering, a decision parked "for the refinement", a story gone stale under a sibling — and the project's own list in its knowledge base, `docs/product/known-traps.md` or the file its context map names. A finding a trap explains cites it by heading and file |
| **Pass R** | Mandatory on every non-protected epic in both modes. It checks the Epic Delivery Contract content from extraction and does not validate waves, tracks or allocation, which belong to roadmap planning |
| **Pass J** | Uses `WebSearch` and `WebFetch` for domain research. Its findings are Medium or Low confidence, never High, and cite what was found. If neither tool is available the pass is skipped and the skip is stated |
| **Suggestions** | Each has a confidence level (High, Medium or Low), an action type (`ADD_ACCEPTANCE_CRITERION`, `MODIFY_STORY`, `ADD_TECHNICAL_NOTE`, `NEW_STORY`, `NEW_EPIC` or `MODIFY_EPIC`) and the exact proposed text in the format `extracted-tasks.md` already uses. Overlapping findings merge into one suggestion naming all contributing passes. A gap becomes `NEW_STORY` only when it passes the extraction's story test — a goal of its own that the product owner could send back while accepting the story beside it; otherwise it is a criterion on the story it belongs to, whatever the pass |
| **Protected tasks** | Tasks with status Done, Cancelled or PO APPROVE are filtered out before the passes run. Any suggestion that targets one is dropped, and the target's status is re-checked immediately before an accepted suggestion is applied. A task in progress is never offered a rewrite of its body: a finding there is told to the user, who may ask for a Changelog entry |
| **Execution context** | In the main conversation it asks and applies accepted changes itself. As the `backlog-quality-reviewer` subagent it has no interactive tool, no write tool and no Atlassian access, runs only its assigned passes and returns the suggestions as its final message |

## How it works

1. Load the inputs and select the mode. `extracted-tasks.md` is mandatory. The chosen mode is recorded before anything runs. When the orchestrator ran the backlog check, its JSON comes in verbatim: advisory findings are leads for the passes, and a blocking one stops the review.
2. Gather Jira board context, optionally: only when Atlassian tools are available and the user has named a project. The review works identically without it.
3. Build the domain model from the task list alone: actors, entities and the relationships between them. It is a business map, not a technical data model.
4. Run the active passes, after the protected-status filter.
5. Enrich with domain research where `WebSearch` and `WebFetch` are available, folding the results into Pass J.
6. Classify each finding into a suggestion. Where Jira context exists, duplicates are noted ("already tracked as PROJ-123, consider linking").
7. Run Gate 1.5 file-first: write all suggestions to `quality-review.md` as checkbox items with stable IDs, ordered by epic, then confidence, with new-epic proposals last. The chat shows only the High suggestions, one line each, and the rest as one line of counts and ID ranges; the file holds them all. Ask one `AskUserQuestion` (`Accept all High`, `I'll tick the file`, `Walk me through them` or `Skip review`). When asked to walk through, suggestions go in batches of 4 per call. Free-text dispositions are honoured without re-asking per item, and every decision, including a rejection, is recorded in the file.
8. Apply accepted suggestions to `extracted-tasks.md`, re-checking protected status first, and update the Workshop Summary counts. A `MODIFY_STORY` that folds a sibling in — never a protected or in-progress one, on either side — moves the sibling's criteria into the story, removes the sibling, keeps every other story's number, never reuses the removed one, and points each reference to it at the story that stays.
9. Save the report to `specifications/<workshop-name>/quality-review.md`: the domain model, every suggestion generated, each disposition and a summary of what was applied. A finding nobody could accept or reject, because only the client or the tech team can settle it, is a question: the skill offers to add it to the project's register with [`/tsh-product-management:managing-open-questions`](/docs/plugins/tsh-product-management/skills/managing-open-questions). Until the register gives it an ID it has none: no `N-01` and no provisional `Q-` number.

The skill never modifies the task list without an explicit accept from the user.

## Related skills

- [`extracting-epics-and-stories`](/docs/plugins/tsh-product-management/skills/extracting-epics-and-stories) supplies the task list and defines the Epic Delivery Contract that Pass R checks.
- [`planning-delivery-roadmaps`](/docs/plugins/tsh-product-management/skills/planning-delivery-roadmaps) consumes the accepted findings and owns every wave, track and allocation decision.
- [`domain-dictionary`](/docs/plugins/tsh-product-management/skills/domain-dictionary) is offered the domain model built here as a starting point when no dictionary exists.
- [`managing-open-questions`](/docs/plugins/tsh-product-management/skills/managing-open-questions) keeps the findings only the client or the tech team can settle.

## Source

[`plugins/tsh-product-management/skills/reviewing-backlog-quality/SKILL.md`](https://github.com/TheSoftwareHouse/agentic-collections/blob/main/plugins/tsh-product-management/skills/reviewing-backlog-quality/SKILL.md)
