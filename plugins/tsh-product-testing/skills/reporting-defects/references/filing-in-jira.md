# Filing in Jira

All Jira access goes through the Atlassian MCP server available in the session.
**Find the exact tool names before the first call rather than assuming them**: they
vary by server and version, and a server may offer a catalogue of operations or a
runner that takes an operation name instead of one tool per action. Reads are safe at
any point. The one write this skill makes is
creating one issue, after a yes for that report.

With no Atlassian server in the session, skip this file: hand the report over as text.

## 1. The project and the Bug type (reads)

- **Project key.** Take it from the project's knowledge base (`CLAUDE.md`, or the
  space that names the tracker) or from the story the report cites (`PROJ-123#4` is
  project `PROJ`). If neither settles it, ask. Never pick a project from a list on
  your own.
- **Issue type.** Read the project's issue types. Use `Bug` when it exists. When it
  does not, show the types and ask which one the team uses for defects.
- **Required fields.** Read the create metadata for that type. A required field the
  report cannot fill (a component, a version) is a question for the person, not a
  guess.

## 2. Duplicates (read)

Search the project's unresolved issues for the report's key words, for example:

```text
project = PROJ AND statusCategory != Done AND text ~ "sign-up already registered" ORDER BY created DESC
```

Show at most five hits with key, title and status, and say which look like the same
defect and why. When one does, ask whether to file anyway, to add the new evidence to
the existing issue by hand, or to stop. This skill never comments on or edits the
existing issue.

## 3. The create (one write, after a yes)

Ask once, with the whole report shown: "Create a Bug in `PROJ` with this report?" Only
a clear yes for **this** report counts; a yes given earlier for another report does
not.

- **Summary**: the report's title.
- **Description**: the rest of the report, in the format the tool accepts. Keep the
  section headings; put the story and criterion in the description as text
  (`Related: PROJ-124#2`) rather than as an issue link.
- **Severity field**: only when the project has a field for severity and
  its values map one to one; otherwise severity stays in the description.
- **Attachments**: this skill does not upload files. Leave the evidence paths or links
  in the description and tell the person which files to attach by hand.

Call the create once. Do not retry a failed create without asking: a create that timed
out may still have made the issue, so search for it first.

## 4. Read it back (read)

Fetch the new issue and compare its summary, type and description with what was sent.
Give the person the key and the link. A difference is shown to the person, never
corrected with a silent edit.

## When a write is refused

A `PreToolUse` hook or a permission rule may refuse the create. One example:
`tsh-product-management` ships a Jira write guard. It counts any `jira-tasks.md`,
`extracted-tasks.md` or `.gates.md` up to six folders below the working folder, and
not under a `sessions/` folder, as a business-analysis session in progress, and then
allows Jira writes only for a project whose push was approved at that session's
Gate 2. The backlog file the stories were read from is enough to set it off, even
when no one is running a session, and with no `.gates.md` beside it there is no
Gate 2 to wait for. Do not work around a refusal: quote what refused it, explain that the
guard read the backlog files as a session in progress, name the ways out (the person
files the Bug by hand, or the business analyst archives the session's files under
`sessions/` once no session is running), and hand the report over as text.
