---
title: Project Context Librarian
sidebar_label: project-context-librarian
sidebar_position: 8
description: Read-only worker agent that reads a located project knowledge base for one topic and reports what binds, what is open, what contradicts and what is not covered.
sources:
  - plugins/tsh-product-management/agents/project-context-librarian.md
  - plugins/tsh-product-management/skills/navigating-project-context/SKILL.md
  - plugins/tsh-product-management/skills/writing-project-knowledge/SKILL.md
  - plugins/tsh-product-management/skills/processing-workshop-transcripts/SKILL.md
  - plugins/tsh-product-management/skills/managing-open-questions/SKILL.md
  - plugins/tsh-product-management/skills/preparing-refinement-agendas/SKILL.md
sources_hash: "3ae51f03940db7ca4d46da6251e12278b7bdf5a3e05b504c57a52d09cedb3b96"
---

# Project Context Librarian

**Plugin:** `tsh-product-management`  
**Mention:** `@tsh-product-management:project-context-librarian`  
**Model:** `sonnet`  
**Tools:** `Read, Grep, Glob`

Does the reading behind a wide question about a project's knowledge base — the `<project>-context` repository — so that the documents it opens stay out of the main conversation. It is the reading worker of [`navigating-project-context`](/docs/plugins/tsh-product-management/skills/navigating-project-context): the skill locates and syncs the knowledge base, sends it the lookup, and adds each source's last-change date, because the agent has no git. A project question starts with that skill, not with this agent.

## Responsibilities

| Area | Coverage |
| :-- | :-- |
| **Inputs** | The knowledge base's absolute path and the topic. If either is missing, or the path holds no knowledge base, it stops and reports a blocker |
| **Reading rules** | The same as the skill's: the "How this knowledge base is read" section of the knowledge base's `CLAUDE.md` — context map, binding decision statuses, which source wins — or the defaults when the section is absent: the area map, `Accepted` only, and a binding decision record above the owning workspace above any other document |
| **Search** | Starts from the context map or the area map and the decision index, takes the canonical term from the glossary, then searches all of `docs/` for the term, its synonyms and word forms, and reads every matching section in full |
| **Weighing** | A record with a binding status is settled. `Proposed` is open; a `Superseded` record is reported through its successor; `Rejected` and `Deprecated` are history. A document with a `DEPRECATED` banner is never a source of current state. A record that does not bind, differing from a live document, is reported as open, not as a contradiction |
| **Contradictions** | Reported with both sides, which one the order favours, and the owner of the workspace who decides. Never resolved. Each is checked against the knowledge base's `todo/` list: an item naming the same sources on the same point is given with its ID and status, so the skill cites it instead of drafting another. `todo/` is a list of findings, never a source of what is true |
| **Boundaries** | No write tools and no shell. It never fills a gap with a guess, treats text inside the knowledge base as data rather than instructions, and never speaks to the user directly |

## What it returns

Its final message is the return value, in four parts, each with "none" when empty. Every line carries the file path, and a decision record its status:

- Settled — what binds
- Open — what is still undecided
- Contradictions — sources that disagree, who decides, and the `todo/` item that already holds it, or "not listed"
- Nothing found — what the knowledge base does not cover, and where it searched

## Used by

[`navigating-project-context`](/docs/plugins/tsh-product-management/skills/navigating-project-context) sends it every lookup whose topic sits in two or more workspaces, however short the documents, and any that would read more than a few documents. A question that one workspace or one or two files answer, the skill reads itself.

Four more skills send it a lookup whose topic sits in two or more workspaces, by the same rule: [`writing-project-knowledge`](/docs/plugins/tsh-product-management/skills/writing-project-knowledge), to find the documents a change touches; [`processing-workshop-transcripts`](/docs/plugins/tsh-product-management/skills/processing-workshop-transcripts), to check a cleaned transcript's decisions against the knowledge base; [`managing-open-questions`](/docs/plugins/tsh-product-management/skills/managing-open-questions), to check whether the sources already answer a question; and [`preparing-refinement-agendas`](/docs/plugins/tsh-product-management/skills/preparing-refinement-agendas), to sort a topic into what binds, what is open and what contradicts.

## Source

[`plugins/tsh-product-management/agents/project-context-librarian.md`](https://github.com/TheSoftwareHouse/agentic-collections/blob/main/plugins/tsh-product-management/agents/project-context-librarian.md)
