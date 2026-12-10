---
title: Managing Open Questions
sidebar_label: Managing Open Questions
sidebar_position: 12
description: Keeps a project's one register of questions for the client or the tech team — adds a card only after the sources fail to answer it, records the answer, closes the card into a Closed row once the work carries it, and lists what is open.
sources:
  - plugins/tsh-product-management/skills/managing-open-questions/
  - plugins/tsh-product-management/skills/initializing-project-context/templates/catalog/__SLUG__-context/questions/README.md.tmpl
  - plugins/tsh-product-management/skills/analyzing-discovery-context/SKILL.md
  - plugins/tsh-product-management/skills/processing-workshop-transcripts/SKILL.md
  - plugins/tsh-product-management/skills/reviewing-backlog-quality/SKILL.md
  - plugins/tsh-product-management/skills/detecting-scope-changes/SKILL.md
  - plugins/tsh-product-management/skills/preparing-refinement-agendas/SKILL.md
  - plugins/tsh-product-management/skills/orchestrating-business-analysis/references/review-gates-and-ledger.md
  - plugins/tsh-product-management/shared/locating-project-context.md
  - plugins/tsh-product-management/shared/before-creating-a-list.md
sources_hash: "bdcb079155d99508b36fcecf9d0b9cf97651ddbac6fffb7b503e21f53a589a71"
---

# Managing Open Questions

**Plugin:** [TSH Product Management](/docs/plugins/tsh-product-management/)  
**Invoke:** `/tsh-product-management:managing-open-questions` (also model-invocable: it routes on "add this to the open questions", "the client answered Q-007", "close Q-004", "what is still open with the client")  
**Used by:** [Analyzing Discovery Context](/docs/plugins/tsh-product-management/skills/analyzing-discovery-context), [Processing Workshop Transcripts](/docs/plugins/tsh-product-management/skills/processing-workshop-transcripts) and [Reviewing Backlog Quality](/docs/plugins/tsh-product-management/skills/reviewing-backlog-quality) offer it for the questions they leave unanswered. [Detecting Scope Changes](/docs/plugins/tsh-product-management/skills/detecting-scope-changes) adds a card by its rules for each question a change request raises, and [Preparing Refinement Agendas](/docs/plugins/tsh-product-management/skills/preparing-refinement-agendas) cites the cards on its agenda and offers it for a new one. [Orchestrating Business Analysis](/docs/plugins/tsh-product-management/skills/orchestrating-business-analysis) points its backlog check at the register it keeps. No agent loads it.

Keeps one register per project of the questions only the client or the tech team can answer. A question lives only there, never also as a list in a backlog: a backlog cites its ID. It prevents two failures: a register full of questions someone could have answered by reading, and an answer that arrives and never reaches the story it blocked. A card is written only after the sources are exhausted, and closed only once the work carries the answer.

## Where the register lives

| Project                  | Register                                                                                                                                                                                                                                                                                       |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| With a knowledge base    | `questions/README.md` in the `<project>-context` repository, and any file it lists. A new knowledge base gets it from the scaffold; an existing one gets it with its first question. Every change goes through the shared write flow: a branch `docs/questions-<topic>` in a worktree, and its own yes for each git step. While a register branch on this machine is not merged, new questions — Gate 1.5's after Gate 1's — go onto it once the person confirms its pull request is still open, and take IDs above both, because a second branch would conflict in `questions/README.md` |
| Without a knowledge base | `specifications/<workshop-name>/open-questions.md`, copied from the same template, with a line saying it is on this machine only. An existing `open-questions.md` in any workshop folder is used first, so a project keeps one. Before either register is created, the skill searches for one the project already keeps under another name or shape, such as a `faq.md` or a "Questions for the client" heading, shows what it found and asks; it never creates a second one silently                                                                    |
| Both                     | When a knowledge base exists and a workshop folder still holds a register, the skill offers to move it into `questions/`. The IDs stay as they are: a card added to the knowledge base's register meanwhile takes an ID above both on that machine; when the same ID is in both anyway — a teammate's card, or a register edited by hand — the skill shows both and asks. Until the move, nothing is written to either register. The local file then keeps only a note saying where the questions went; it is never deleted |

## The register

| Part       | What it holds                                                                                                                                                                                                                          |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Owners** | A business section, answered by the client, and a tech section, answered by the tech team or by the client when only the client knows a technical fact. Each section has an owner who asks, records answers and closes cards       |
| **Open**   | A count line, a summary table (ID, question, section, what it blocks, status), and one card per question under its section                                                                                                            |
| **Card**   | The question, why it matters, what was already checked, two or three options and a recommendation when the answer is a choice, what it blocks, who answers, and the answer with who gave it, when and where                           |
| **Closed** | One row per closed question: ID, the question in short, the answer in short, where it went, the date. A row is never deleted and an ID (`Q-001` and on) never reused, so the highest ID and everything already asked stay visible without git history |

Statuses are `open`, `asked` with the date and where, and `answered` while the work does not carry the answer yet. A project whose register grows can split it, for example one file per epic, with IDs running across all files.

## How it works

- **Add.** Restates the question in one sentence, then looks for the answer: the register itself, open and closed; the knowledge base, read by the rules of [Navigating Project Context](/docs/plugins/tsh-product-management/skills/navigating-project-context); the workshop material; and the code, for a technical question. A question the sources answer gets no card: the skill says where the answer is and offers to write it where the work reads it. Otherwise it fills the card, asks for a section owner that is not named yet, and adds the card with the next ID.
- **Answer.** Finds the card by ID or by content, checks the answer answers the question (a partial one keeps the card `asked`), and records it. An answer that contradicts a binding decision record or a live document is recorded as it came, with both sources and the owner who decides named.
- **Close.** The person names where the answer went. A file the skill can read, such as a local backlog file or a knowledge-base document, is checked for the answer; a tracker issue it cannot read is taken on the person's word. Every document under `docs/` that cites the question's ID then cites what carries the answer instead, in the same change; a decision record is only named, because it changes through `/tsh-core:managing-decision-records`, and so is any other file that cites the ID. The card and its summary row go, one row is added under **Closed**, and the count is recalculated. For a knowledge base the skill works out this whole change and shows it before asking to create the branch.
- **List.** Read only. One line per open card, filtered by section, status or what it blocks; "did we already ask about X" searches the closed rows too.

## Rules

| Severity | Rule                                                                                                                         |
| -------- | ---------------------------------------------------------------------------------------------------------------------------- |
| MUST | One register per project, and a question lives only there, never also as a list in a backlog; a register in a workshop folder moves into the knowledge base with its IDs unchanged |
| MUST     | Search the knowledge base and the workshop material before adding a card                                                    |
| MUST | One question per card, and a card only for a question the sources do not settle; a technical fact and the business choice it forces are two cards, the fact first. The one exception: a backlog question from a workshop that blocks one story of its epic, or none, is a point on that epic's one collective card, `Open points — Epic <n>`; the point names the story it blocks, and the story cites the card by its ID. A question that blocks two or more stories, a change-request row, a document or an agenda decision has a card of its own |
| NEVER    | Delete a closed row, reuse an ID, or add a card for a question the register already holds                                    |
| NEVER    | Close a card before the answer is where the work reads it                                                                    |
| NEVER    | Invent an answer, an owner, or who said something                                                                            |
| NEVER    | Write in a knowledge base outside the shared write flow, or send a question to the client: the person asks, the skill records |

## Related skills

- [Writing Project Knowledge](/docs/plugins/tsh-product-management/skills/writing-project-knowledge): writes documents and `todo/` findings, which the owner of a topic decides alone; a question here needs someone else's answer.
- [Navigating Project Context](/docs/plugins/tsh-product-management/skills/navigating-project-context): the reading rules this skill applies before adding a card.
- [Initializing Project Context](/docs/plugins/tsh-product-management/skills/initializing-project-context): scaffolds the empty register into every new knowledge base.

## Source

- [`SKILL.md`](https://github.com/TheSoftwareHouse/agentic-collections/blob/main/plugins/tsh-product-management/skills/managing-open-questions/SKILL.md)
- [`references/moving-a-local-register.md`](https://github.com/TheSoftwareHouse/agentic-collections/blob/main/plugins/tsh-product-management/skills/managing-open-questions/references/moving-a-local-register.md)
- Template: [`questions/README.md.tmpl`](https://github.com/TheSoftwareHouse/agentic-collections/blob/main/plugins/tsh-product-management/skills/initializing-project-context/templates/catalog/__SLUG__-context/questions/README.md.tmpl)
