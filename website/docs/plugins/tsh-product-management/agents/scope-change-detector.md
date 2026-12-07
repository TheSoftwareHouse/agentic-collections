---
title: Scope Change Detector
sidebar_label: scope-change-detector
sidebar_position: 9
description: Read-only worker agent that compares one refinement transcript with a fixed-scope project's frozen agreed scope and returns every difference as a proposed change-request row.
sources:
  - plugins/tsh-product-management/agents/scope-change-detector.md
  - plugins/tsh-product-management/skills/detecting-scope-changes/SKILL.md
sources_hash: "30ff67196c2c7371e6d9a4c62d5ebecae5cf657a0fb2e6f23a095af67f398179"
---

# Scope Change Detector

**Plugin:** `tsh-product-management`  
**Mention:** `@tsh-product-management:scope-change-detector`  
**Model:** `opus`  
**Tools:** `Read, Grep, Glob`

Compares what one refinement agreed with what a fixed-scope project agreed before, and proposes a change-request register row for every difference. It is the comparing worker of [`detecting-scope-changes`](/docs/plugins/tsh-product-management/skills/detecting-scope-changes): the skill freezes the inputs, writes the rows and reports. A change-request check starts with that skill, not with this agent. Detecting a difference and calling it a change request are two separate steps: it misses no difference, and says when one is not a change request. It proposes; people decide.

## Responsibilities

| Area | Coverage |
| :-- | :-- |
| **Inputs** | The transcript and the meeting date, the folder holding the agreed scope as frozen at its tag, the knowledge base, and the register with its highest ID. Anything missing stops it. The live documents are never the agreed scope; it opens them only to note that a change is already reflected there |
| **What came before** | A decision record with a binding status and `Scope: baseline` wins where it changed the frozen scope; the frozen scope holds for the rest; the transcript is what was agreed now. A decision that contradicts the frozen scope is reported as an input problem |
| **Four steps per point** | Detect the counterpart in the agreed scope; set the category (`new`, `extended`, `reduced`, `clarification`); propose a verdict by business meaning (`CR candidate`, `Not a CR, small logical change`, `Not a CR, backlog gap`, `Clarification`, `Unclear`); propose a size from the limits in `docs/baseline/README.md`. A small logical change must pass every one of five tests; a backlog gap must cite the scope file or decision it rests on |
| **Rules in force** | Only the rules `docs/baseline/README.md` lists under **Rules in force**. A rule shown there as an example is off, so an XS change is judged by its meaning unless the project turned on "XS is never a change request" |
| **One topic, one row** | Several points within one story, or one feature, are one row; a row with mixed parts takes the strongest verdict and says which part decides it |
| **Duplicates** | The whole register, a binding baseline decision that already settled the point, and the open-questions register are checked first; what they already hold gets no row |
| **Boundaries** | No write tools and no shell. It never invents a point, never changes an existing row, never fills the people's columns or infers their decision, and writes no names and no quotes |

## What it returns

Its final message is the return value: the proposed rows as a table in the register's fourteen columns, with **Questions** and the three people's columns empty, then the questions per row (at most three, each marked `[Business]` or `[Tech]`, or the card it repeats), and the sections Already in the register, Settled by a decision, Clarifications without a row and Input problems, each with "none" when empty.

## Used by

[`detecting-scope-changes`](/docs/plugins/tsh-product-management/skills/detecting-scope-changes) sends it every comparison, and checks the rows it returns before writing them.

## Source

[`plugins/tsh-product-management/agents/scope-change-detector.md`](https://github.com/TheSoftwareHouse/agentic-collections/blob/main/plugins/tsh-product-management/agents/scope-change-detector.md)
