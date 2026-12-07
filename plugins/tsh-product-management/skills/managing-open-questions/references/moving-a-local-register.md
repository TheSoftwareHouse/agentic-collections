# Moving a local register into the knowledge base

A project keeps one register. A register in a workshop folder,
`specifications/<workshop-name>/open-questions.md`, was the right place only while the
project had no knowledge base. Once Step 1 finds one, offer to move the local register
into `KB/questions/` before doing anything else, so the questions are not split
between two places.

## 1. Offer

Count the local register's open cards and closed rows. Ask with AskUserQuestion, header
`Move`: "This project now has a knowledge base, `<SLUG>-context`. Move the `<n>` open
questions and `<m>` closed rows from `<local file>` into its register, `questions/`,
on a new branch? `<local file>` then keeps only a note saying where they went."
Options `Move` / `Not now`.

**Not now:** carry on with the request in the knowledge base's register and leave the
local file as it is. Say that the project has two registers until the move happens, and
that the next run offers it again. Never add a card to the local file while a knowledge
base exists.

## 2. Move

On `Move`, through §3 of the shared guide, branch `docs/questions-move`:

1. Under W, take `questions/README.md`, or create it from the template as Step 1
   says. Read it and any file it lists.
2. **IDs.** When W's register holds no card and no closed row, the local IDs stay as
   they are. Otherwise give every local card and closed row the next free ID in turn,
   one above the highest in W's register, and keep a table of old ID → new ID.
3. Copy the open cards under their sections, their rows under **Open**, and the closed
   rows under **Closed**, all with their new IDs. Recount the line under **Open**. Copy
   the **Owners** names into sections that say `not named yet`; when both registers
   name a different owner for one section, ask the person which one stays.
4. Replace every old ID inside the moved text — a card citing another card — with
   its new one.
5. Commit with the message `docs(questions): move the register from <workshop-name>`,
   and the old → new table in the commit body when IDs changed. Then the push step as
   usual.

## 3. The local file

Once the commit exists, replace the local file's content with its title and one note,
so the next run finds no register there and offers nothing twice:

```markdown
> **Moved YYYY-MM-DD** to `<SLUG>-context`, `questions/`, on branch `<BRANCH>`. This
> file is no longer a register.
```

Add the old → new ID table under the note when IDs changed. Never delete the file. When
the commit fails or the person cancels before it, the local file stays as it was.

## Report

The branch and where it stands, how many cards and closed rows moved, the ID table
when IDs changed, and what happened to the local file. Tell the person that anyone who
quoted an old ID outside the register — in a story, an e-mail, a document — should be
told its new one.
