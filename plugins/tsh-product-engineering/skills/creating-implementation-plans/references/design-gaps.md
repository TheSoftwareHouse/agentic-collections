# Design gaps

Use this reference when a task has a design (Figma or Claude Design). A design shows
looks for the states and widths someone drew; the rest is a gap. Find the gaps while
planning, answer them in one fixed order, and record each answer with its source, so
an implementer never improvises and nobody is asked the same thing twice.

`<plan-scripts>` and `<capture-scripts>` below are the `creating-implementation-plans`
and `capturing-ui-evidence` script folders, with the full paths that step 5 of
`creating-implementation-plans`' `SKILL.md` gives.

## 1. Gap types

- **States the design does not draw** — hover, focus, disabled, loading, error,
  success, selected, a modal's close path.
- **Behaviour between designed widths** — two widths drawn say nothing about the width
  in between; settle where each layout switches, and which side of the threshold a
  boundary value belongs to.
- **The same control named or structured differently per width** — a label, an order
  or a grouping that changes between the drawn widths: one control or two, and which
  name the code and tests use.
- **Data edge cases** — empty, very long, missing, error, many items.
- **Interaction after a click** — where it navigates, what stays open, what the focus
  does, what is saved and when.
- **Conflicts with the ticket** — the design shows what the acceptance criteria forbid
  or omit, or the reverse.

## 2. Answer order

Answer every gap in this order and stop at the first source that settles it:

1. **The UI decision register** — read its index by path (section 5). A decision there
   applies unless the ticket contradicts it.
2. **How the application already does it** — an existing table, empty state, disabled
   control or breakpoint. Follow it and name the file.
3. **Otherwise** — a *critical* gap goes to the plan's question round; any other gap
   gets the platform-convention recommendation, recorded in the plan and reported
   later under "Decisions taken without you". A non-critical gap is never also put in
   Open Questions or asked in the final message: the recommendation is the answer,
   and the user changes it at the end if they disagree.

Never invent data, limits or copy to fill a gap.

## 3. Critical gaps

A gap is critical when the wrong guess is expensive or silent: a business rule, data
shown or stored, money, permissions or authentication, legal copy, an irreversible
action, or anything that contradicts the plan or the ticket. Ask these. Ask them in
the question round the plan already has — one round is the default; a harder topic may
need a second, but do not trickle questions one at a time.

Ask only the critical part. A business rule often comes with a look — a limit and how
the blocked control appears: the rule is the question, the look is a gap of its own,
settled by the answer order above and stated with its source. Never offer the look as
a choice inside the question ("a countdown, or a disabled button?").

## 4. Recording

One row per gap in the plan's Design Reference block
([plan building blocks](./plan-building-blocks.md#design-reference)): the gap, the
screen it concerns, the answer, and the source (`register`, `code: <file>`,
`user`, or `recommendation — reported`).

## 5. The UI decision register

Two layers, so it stays cheap:

- **Index** — `.claude/rules/ui-behaviour.md`, with `paths:` frontmatter listing globs
  over the project's UI source files, so it loads only when a matching file is read.
  One decision per list line, in exactly this form (the pointer is optional):

  ```text
  - <decision in one sentence> | <where it applies> | <YYYY-MM-DD> | `<detail file>`
  ```

- **Detail** — `docs/ui-decisions/<topic>.md`, only when one line is not enough
  (examples, exceptions, screenshots). Reference it in backticks and read it on
  demand; never `@`-import it, which loads the whole file at launch.

Read the index **explicitly by path** while planning: a path-scoped rule fires only
when a matching file is read, and planning may read none. If the project has no
register, skip step 1.

Create or change the register through `/tsh-core:managing-claude-context`. Create it
on first need, after asking the user whether to have one and where. Enter only
decisions the user answered or confirmed that hold beyond one module. Product and
business rules stay where the project keeps them (the ticket, the plan, a context
repository); a register line may point to them, never copy them. Validate with
`node <plan-scripts>/register.mjs check`
from the repository root (add an index path to check another file).

## 6. Reading the design

**The screen table** — for both sources, one row per screen:
`screen (Figma node or Claude Design board) | route | width | state shown | steps to
reach it in the app | sign-in needed`. Its rows become the comparison pairs of
section 7.

**Figma** — read it live through the Figma MCP; record the link and the read date.

**A native iOS screen takes Figma only.** The UI verification gate measures a Claude
Design board against the app's DOM, which a native screen does not have, so a board
cannot verify it. When the user offers a board for one, ask for the Figma frame; with
none, record that the screen will close as VERIFICATION NOT RUN and be checked by hand.
It never goes into `ui-views.json` (section 7): record each state's Figma node in the
Design Reference block and name its capture test in the task instead.

**Claude Design** — download a local copy through the Claude Design (artifacts)
connector from the artifact link the user gave. The connector behaviour below is what
its `list_files` and `read_file` tool descriptions state as of December 2026; where the
connector's own schema now says otherwise, follow it. Read the boards' files from the
copy for the gap questions. Planning only downloads and reads: serving and rendering the boards
belong to verification, which serves this copy and opens each board at
`http://127.0.0.1:<port>/project/<board>.dc.html`, so the copy must hold everything a
board loads. Never write to the artifact.

1. List the artifact's files. Download only what a board needs to render: every entry
   not marked `of_type` (the artifact's own files, under `project/`), plus
   `artifact-type/dc-runtime.js`, the runtime the boards load as `./support.js`. The
   type's other files (`index.html`, `SKILL.md`, the rest of `artifact-type/`) are not
   needed, and some exceed what one read returns. An own entry with `ref` and no
   `sha256` lives in another artifact and cannot be read: report it as a blocker. When
   `artifact-type/dc-runtime.js` is not listed or its read is refused (the connector
   may serve type files only to the artifact's owner), report a blocker and ask the
   user for the local export folder, then `import` it as below.
2. Write those entries, with `path`, `size` and `sha256` as the listing gives them, as
   a JSON array to a file outside the copy (for example in the system temp directory).
   Build it from the listing, never from the saved files: a list made from what was
   saved cannot catch a wrong or missing file.
3. Read the files with `paths`, within the per-call limit `read_file`'s schema states
   (32 paths and 4 MiB in all as of December 2026); split larger sets.
   The client saves each file as `<saved-root>/<listed path>` in its own folder and
   returns that location; `<saved-root>` is the part before the listed path. When the
   files it names are not at `<saved-root>/<listed path>`, copy each to
   `<copy-dir>/<listed path>` and run step 4's `verify` without `--from`. Note the
   version the connector reports with the files, never one an earlier plan or copy
   recorded.
4. Place and check the copy in one call, with `<copy-dir>` the absolute path of
   `.claude-design/<slug>@<version>` at the repository root and `--link` the artifact
   link the user gave:
   `node <capture-scripts>/design-copy.mjs verify <copy-dir> --from <saved-root> --list <file-list.json> --link <url> --slug <slug> --version <version>`.
   It copies exactly the listed files from `<saved-root>`, refusing before any write a
   path that leaves it or is a symlink, then fails on a missing or unlisted file and on
   a size or sha256 that differs from the list, writes `SOURCE.md` and keeps the folder
   out of git: a `.claude-design/.gitignore` of `*`, plus this clone's exclude file.

**Download once, at the start of the task.** The gap questions need the copy, so it is
made here and used through implementation and verification: nothing checks the live
version later and nothing downloads again on its own. Refresh it only when the user
asks (for example "the designs changed"). When the connector reports the same
version, nothing changed: keep the copy and never run `remove` on it. Otherwise
download the new version into a new `<slug>@<new-version>` copy, remove the old one
with `design-copy.mjs remove` (it deletes `.claude-design/` too when no other copy is
left), re-render the `expected/` references and record the new version in the plan.
When implementation starts in a clone without the copy, download it then; when that
version differs from the plan's, tell the user once, record the new version and copy
path in the plan and forward that version, so the `expected/` references re-render.
The connector cannot serve an old version, so the copy stays until the task closes.

**A local export folder** — when the connector is unavailable, or the user hands you
the folder — is imported, never used in place:
`node <capture-scripts>/design-copy.mjs import <src-dir> .claude-design/<slug>@<version> [--slug <slug>] [--version <version>] [--link <url>]`.
Take the slug and version from the user or from the folder name when it carries them
(`<slug>@<version>`); with neither, the slug is the folder name and the version is
`local`. `import` copies the folder, builds the file list from the copied files, and
then does what `verify` does. The original folder is only read, never changed or
deleted. Everything after this point, including `remove`, is the same as for the
connector path.

The copy is local only: never committed, never uploaded, removed when the task
closes. With no connector and no local folder, verification is
`VERIFICATION NOT RUN`, reported to the user as a blocker — never a guessed design.

## 7. Comparison pairs and `ui-views.json`

The plan's final phase checks each view against its design pair by pair. A **pair**
is one combination the design actually draws: width × theme × locale × state. Derive
the pairs from the drawn frames or boards, one per drawn combination — never the
cartesian product of every width, theme, locale and state the design uses somewhere.
A dark frame drawn only at 375 px is one dark pair, not a dark pair per width. A state
or width the design does not draw is a gap (section 1), never a pair.

A Figma pair's `design` is a **full-width frame** drawn at the pair's viewport: the
check exports it at scale 1 and fails any image that is not the viewport wide. A
component-only node (a card, a dialog) is not a pair: record it in the Design Reference
block as a gap to resolve — find the frame that holds it at that width, or ask the user
for one.

Write the pairs, with the screen table's routes and steps, to
`specifications/<task-id>/ui-views.json` next to the plan, in this shape:

```ts
type UiViews = {
  uiSource: string[];          // globs of the project's UI source files
  sharedUi: string[];          // globs of files many views use (tokens, shared components, global styles)
  views: Array<{
    id: string;                // kebab-case, e.g. "cart"
    route: string;
    source: "figma" | "claude-design";
    files: string[];           // globs of files this view depends on (from the plan's UI tasks)
    pairs: Array<{
      id: string;              // e.g. "375-light-en-default"
      viewport: number;        // CSS px width
      theme: "light" | "dark";
      locale: string;          // as the design shows it
      state: string;           // "default" or the drawn state's name
      steps: string;           // how to reach the state in the app
      signIn: boolean;
      design: string;          // Figma URL of a full-width frame, or the Claude Design board file name
    }>;
  }>;
};
```

One view per screen the plan's UI tasks change. `files` comes from those tasks'
`**Files:**` fields; `sharedUi` names what many views use, and `uiSource` covers all
the project's UI source. A changed file in a view's `files` re-checks that view; a
changed `sharedUi` file, or a `uiSource` file no view lists, is checked once per viewport
width, on one pair of a view that uses it. The file drives the re-check after a fix, so a view
whose `files` miss a file it depends on is not re-checked when that file changes.

Validate it, one command, from the repository root:
`node <plan-scripts>/views.mjs check <repo-root>/specifications/<task-id>/ui-views.json --root <repo-root>`.
It checks the shape, unique ids, a `design` on every pair, that every glob matches an
existing file, that no two pairs resolve to one pair directory, and that no existing
file matches two views' `files` unless `sharedUi` covers it. A glob that names only files a task will create fails until that
task lands: put the same command in the Definition of Done of the last task that
creates them, and run it now anyway to confirm those globs are its only failures.
