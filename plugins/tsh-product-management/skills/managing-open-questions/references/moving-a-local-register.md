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

**Not now:** write nothing — no card added, answered or closed in either register —
because a question is kept in one place, and a card written now would split them. Say
that the move comes first and that the next run offers it again. A list request still
reads both. At Gate 1 the backlog's draft questions stay drafts, with no ID, and are
handed over again once the move is done.

## 2. Move

On `Move`, through §3 of the shared guide, branch `docs/questions-move`:

1. Under W, take `questions/README.md`, or create it from the template as Step 1
   says. Read it and any file it lists.
2. **IDs stay as they are**, so every backlog, story and e-mail that cites one stays
   right. On this machine they do not collide: a card added to W's register while the
   local one existed took an ID above both. A teammate's clone cannot see this local
   register, though, and a register edited by hand can hold one ID twice; when the
   same ID is in both, stop, show both cards, and ask the person — never renumber on
   your own.
3. Copy the open cards under their sections, their rows under **Open**, and the closed
   rows under **Closed**, in ID order. Recount the line under **Open**. Copy the
   **Owners** names into sections that say `not named yet`; when both registers name
   a different owner for one section, ask the person which one stays.
4. Commit with the message `docs(questions): move the register from <workshop-name>`.
   Then the push step as usual.

## 3. The local file

Once the commit exists, replace the local file's content with its title and one note,
so the next run finds no register there and offers nothing twice:

```markdown
> **Moved YYYY-MM-DD** to `<SLUG>-context`, `questions/`, on branch `<BRANCH>`. This
> file is no longer a register.
```

Never delete the file. When the commit fails or the person cancels before it, the local
file stays as it was.

## Report

The branch and where it stands, how many cards and closed rows moved with their IDs
unchanged, and what happened to the local file.
