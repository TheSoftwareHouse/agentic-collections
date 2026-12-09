# Case types

For each criterion, go down this list and write a case for every line that applies.
One positive case per criterion is the floor, not the goal: most defects sit in the
negative and boundary cases.

| Criterion says | Cases to write |
| --- | --- |
| Something is possible | **positive**: it works with typical valid data. **negative**: the same action by someone not allowed, or in a state where it is not allowed |
| Input is validated | **negative** per rule broken (missing, wrong format, wrong type). **boundary**: the last value accepted and the first refused on each side of every limit |
| A number, a limit, a time or a date | **boundary**: at the limit, one below, one above; the empty value; for time, the moment it starts and ends and the time zone it is counted in |
| Something is refused or rejected | **negative**: the message the person sees, and that nothing was saved or changed |
| A state changes (status, balance, stock) | **positive**: the new state. **negative**: the change from a state that forbids it. Doing it twice, when a repeat could happen (double click, retry) |
| Roles or permissions | **negative** per role that must not: refused, and nothing changed. **positive** for each role that may |
| Something is sent (e-mail, notification, event) | **positive**: it arrives with the right content, to the right recipient. **negative**: it is not sent when it must not be |
| A list, search or filter | **positive**: the right items in the right order. **boundary**: empty result, one item, the page-size limit |
| Text shown to people | **positive** per language the product supports, when the criterion names the text; right-to-left layout when one of them needs it. A language whose wording no source gives is one question for the whole file, not one per story |
| Something is not offered or does not exist | **negative**: where it would show, it is absent, and the call that would reach it is refused |
| No behaviour of the product: a scope rule, a document to deliver, a decision | No case: a `Not covered:` line naming who checks it instead, such as a review of the document |

Two more to consider on every story with priority `critical` or `high`:

- **Failure of a dependency**: what the person sees when a service the story calls is
  down or slow, when the criterion or a project rule says what should happen.
- **Concurrency**: two people, or two tabs, changing the same thing.

Write such a case only when a criterion or a project document says what should
happen. When none does, do not raise a question per story: name the gap once in the
handover, and let the person decide whether to ask.

## Rules from outside the story

Cases come from the story's criteria and from what the story cites. Do not read
through other stories or project documents looking for more rules: what one session
happens to find the next does not, and the counts stop being comparable. A rule the
project applies to every story, such as accessibility, languages or permissions,
gets a `Source` case only when the story cites it or the quality space's README
lists it. One met elsewhere is named once in the handover, for the person to decide.
An accessibility audit of a page is `auditing-accessibility`, not a manual case in
every story.
