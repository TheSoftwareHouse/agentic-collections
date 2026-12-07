---
title: Processing Workshop Transcripts
sidebar_label: processing-workshop-transcripts
sidebar_position: 5
description: Cleans a raw workshop or meeting transcript into a structured business document with decisions, action items and open questions.
sources:
  - plugins/tsh-product-management/shared/locating-project-context.md
  - plugins/tsh-product-management/skills/processing-workshop-transcripts/
  - plugins/tsh-product-management/skills/orchestrating-business-analysis/SKILL.md
  - plugins/tsh-product-management/skills/explore-materials/SKILL.md
sources_hash: "8fc4cd48f90ae5495ead4b38f07f3de557645a2bd838308f8605890f96a40833"
---

# Processing Workshop Transcripts

**Plugin:** `tsh-product-management`  
**Invoke:** `/tsh-product-management:processing-workshop-transcripts`. Claude also loads it when a request matches its description.  
**Used by:** [`orchestrating-business-analysis`](/docs/plugins/tsh-product-management/skills/orchestrating-business-analysis) (step 2, when raw discussion material is supplied), [`explore-materials`](/docs/plugins/tsh-product-management/skills/explore-materials) and the [`transcript-cleaner`](/docs/plugins/tsh-product-management/agents/transcript-cleaner) agent, which preloads it.

Turns noisy discussion material into a document that later phases can rely on. It removes greetings, filler and tangents while preserving every actionable and business-critical point. It does not extract epics or stories, judge scope, or resolve contradictions between sources: it produces one cleaned transcript and stops.

## Key Areas

| Area | Coverage |
| :-- | :-- |
| **Content preservation** | Every decision, commitment, constraint and open question is kept, including ones stated in passing. When in doubt whether a passage is business-relevant, keep it |
| **Preserved Context** | The exact wording of requirements, constraints and conflicting viewpoints is kept with attribution |
| **No invention** | Metadata, roles or decisions the source does not state are recorded as "not stated in source". The contents of a scanned PDF with no text are never inferred: the skill reports it and asks for a text-based version |
| **Client terminology** | The client's own terms are never normalised or paraphrased. They are kept as said, including inflected surface forms, in the transcript's Terminology section |
| **Input formats** | Speaker-labelled, plain notes, timestamped, mixed, or PDF. PDFs are read with `Read`, with an explicit `pages` range beyond 10 pages and chunks of at most 20 |
| **Execution context** | In the main conversation it asks for missing metadata and writes the file itself. As the `transcript-cleaner` subagent it has no interactive and no write tool and returns the transcript as its final message |

## How it works

1. Identify the format and metadata: date, duration (computed from first and last timestamp), topic and context.
2. Tag participants with name and role where stated or unambiguous. A participant without a stated role is listed without one.
3. Remove non-business content: greetings, small talk, filler words, technical difficulties, tangents and repeated restatements, keeping the clearest version of each point.
4. Group by discussion topic, with a descriptive heading per topic, speaker attribution where available, chronological order within a topic, and a resurfacing topic consolidated under one heading.
5. Extract key decisions, both explicit and implicit, with who made or endorsed them and any conditions.
6. Extract action items (what, who, deadline) and open questions.
7. Preserve critical raw context as exact quotes where the original wording matters.
8. Write `specifications/<workshop-name>/cleaned-transcript.md` and check that nothing business-relevant was dropped and that the Terminology section captures every client term encountered.
9. Compare with the knowledge base, when the project has one: each decision and requirement of the meeting agrees with a source, conflicts with one — both named, with the owner who decides, and a binding decision never silently overridden — or is new. The comparison goes into _Against the knowledge base_; a topic spanning workspaces goes to the `project-context-librarian`. With a backlog in the workshop folder, _Impact on the backlog_ lists proposed changes, and nothing is changed there. As the `transcript-cleaner` subagent the comparison is not run, and the section says so.
10. Offer the next steps: a conflict the owner of a topic settles becomes a `todo/` item, what only the client or the tech team can answer joins the open questions, and a fixed-scope project gets `detecting-scope-changes` offered. Then offer to add the open questions to the project's register with [`/tsh-product-management:managing-open-questions`](/docs/plugins/tsh-product-management/skills/managing-open-questions), which first checks whether the sources already answer them.

## What it produces

`cleaned-transcript.md` with these sections, in order: Meeting Metadata, Participants, Executive Summary, Discussion Topics, Key Decisions, Action Items, Open Questions, Preserved Context, Against the knowledge base, Impact on the backlog (only with a local backlog) and Terminology. The shape is fixed by the skill's `cleaned-transcript-example.md` reference, which the skill always loads before writing.

## Related skills

- [`extracting-epics-and-stories`](/docs/plugins/tsh-product-management/skills/extracting-epics-and-stories) consumes the cleaned transcript as its primary input.
- [`analyzing-discovery-context`](/docs/plugins/tsh-product-management/skills/analyzing-discovery-context) synthesizes it with the other workshop materials.
- [`managing-open-questions`](/docs/plugins/tsh-product-management/skills/managing-open-questions) keeps the open questions nobody could answer from the material.

## Source

[`plugins/tsh-product-management/skills/processing-workshop-transcripts/SKILL.md`](https://github.com/TheSoftwareHouse/agentic-collections/blob/main/plugins/tsh-product-management/skills/processing-workshop-transcripts/SKILL.md)
