# Before creating a register or a list

A skill of this plugin that is about to create a list the project keeps — the register
of questions (`questions/` or a workshop folder's `open-questions.md`) or the todo list
of findings (`todo/`) — first checks that the project does not already keep one under
another name or in another shape. A second list created silently splits what people
track, and nobody notices until an answer lands in the wrong one.

## The check

Run it only when the standard file is missing and you are about to create it. Search
the knowledge base, and for a local register the session's `specifications/` folder
too; never the code repositories.

| About to create | Look for, by file and folder name (case ignored) | And by heading in any `*.md` |
| --- | --- | --- |
| A register of questions | `*question*`, `*pytan*`, `*faq*`, `*queries*`, `*open-issue*` | `^#{1,3} .*(open questions\|questions for\|questions to\|pytania)` |
| A todo list of findings | `*todo*`, `*to-do*`, `*finding*`, `*open-issue*`, `*inconsisten*` | `^#{1,3} .*(todo\|to do\|to-do\|findings\|open issues\|inconsistencies)` |

Skip what cannot be such a list: `.git/`, `node_modules/`, a file of `scripts/`, and the
skill's own templates. When creating the knowledge base's `questions/`, skip
`specifications/*/open-questions.md` as well: that is a local register, and
`managing-open-questions` offers to move it instead.

## Found something

Stop before writing. Say what you found — each path, and in a line what it holds —
and ask by `${CLAUDE_PLUGIN_ROOT}/shared/asking-for-a-decision.md`:

- **Use it as the list** — the skill works in that file from now on, by its own rules
  where they differ, and says which ones it cannot follow;
- **Create the standard one anyway** — only when the person says the existing one is
  something else, such as a meeting's notes; say what it is in the report;
- **Stop** — nothing is written.

Recommend using the existing one when it holds the same kind of entries. Never create
the standard list beside it without that answer.

## Found nothing

Create the standard list as the skill says, and say in one line that no other list of
that kind was found.
