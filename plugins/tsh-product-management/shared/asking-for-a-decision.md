# Asking someone to decide

A question that asks a person to decide is a briefing, not a prompt. They decide; they
are not reviewing your draft. Assume they have read none of what you read, remember
nothing from earlier in the session, and do not read code. If they have to ask what
the question means, it failed.

**Where it applies.** Every question in which a person chooses or sets something with
consequences: a review gate, a choice between options, a missing value that changes
the work. The same six blocks shape a decision request written for a meeting, such as
an item of a refinement agenda. It does not apply to the fixed consent questions of
the knowledge-base write flow (`Create`, `Commit`, `Push`), whose wording
`locating-project-context.md` sets, nor to a plain lookup such as "which file?".
**Nor to a technical choice about how the session runs** — how many helper agents,
the order of steps, a working file's name: take the sensible default, say it in one
line, and go on. Six blocks are for decisions about the project.

## The six blocks: all of them, in this order, every time

| # | Lead | What it holds |
| --- | --- | --- |
| 1 | **The decision.** | What is being decided, in one plain sentence, naming the feature the way the person would say it: "freezing a membership", not an epic code. |
| 2 | **Today.** | How it works now: in the running system, in the current process, or in the agreed documents. Say who does what and what they see. When nobody knows, write that it is unknown. |
| 3 | **Already decided.** | Only what binds, in plain words, with its date and kind: "a decision accepted on 12 August", "the client said at the refinement on 24 August". A record number goes at the end, never alone. A record that does not bind, such as a `Proposed` one, is not a decision: it goes under Today, as what someone suggested, or under The problem. |
| 4 | **The problem.** | Why this cannot be settled without them, and what goes wrong if we guess. Two sources that disagree are two sentences anyone in the meeting would understand. |
| 5 | **Options.** | At most three that genuinely differ. Each says what it means for the people who use the product, what it costs, what it rules out, and whose approval it needs: "needs the client's approval", never a bare "the client agrees", which reads as if they already did. |
| 6 | **My recommendation.** | One option, the reason, and what would change your mind. Never "it depends". |

A block you cannot fill says "I do not know this". Write the leads in the language of
the question.

**Length follows the weight of the decision.** For a small choice each block is one
line. A decision that changes scope, cost or what the client sees gets the detail it
needs. The order of the blocks and the recommendation stay, whatever the length.

## Words

- **Every term the person would not use in a meeting is replaced or explained in the
  same sentence**, in every question, even if explained before: an acceptance
  criterion ("the condition a tester checks"), a decision record number ("the decision
  of 12 August about refunds, record 0004"), a tracker key ("the Jira ticket for gift
  cards, PAY-12"), a question ID, and technical words such as endpoint, migration,
  payload or webhook.
- **A file path is never an explanation**: at most a pointer at the end.
- **A concrete example beats a general rule**: "A member freezes on 3 March and cancels
  on 10 March: do they get the March fee back?"
- **Cut jargon, not context.** Length is not the problem.
- **Ask in the language the person writes in.** A document you produce keeps the
  language the project writes it in.

## Asking in a session

- **Exhaust the sources first.** Never ask what the materials, the knowledge base or
  the code already answer.
- **The `AskUserQuestion` tool cannot carry the briefing.** Write the six blocks as text
  in the message right before the call. The tool's `question` restates the decision as
  one full sentence; every option has a `description` of what happens if it is picked;
  the recommended option comes first, with "(Recommended)" after its label. A bare
  "Option A / Option B" fails, even after a good message.
- **One decision per question.** Batch only decisions that are truly independent.
- **When the person does not understand, start again from zero**, with a concrete
  example and no shorthand, never the same words again.
