# Claude Design as the design source

A Claude Design board (`<Name>-<width>.dc.html`) is a real web page. EXPECTED is the board
rendered locally; ACTUAL is the running app. Both are measured with the same browser,
width, wait and inventory script, so the reviewer reads measured differences instead of
comparing values against a spec. Capture never judges.

`<scripts>` is the scripts folder of this skill, whose full path `SKILL.md` states. Write
that full path in every command.

## Inputs from the caller

| Input | Notes |
| --- | --- |
| Board name and width | The width is the number in the file name: `Cart-375` is 375. |
| Export version | The version in the export folder name (`<slug>@<version>`), as the plan or the caller records it. It is fixed for the task: never check the live design or download it. |
| Board URL | On the design server the caller started. Never start, stop, switch or port-swap it. Missing → blocker. |
| App URL | The caller's pinned dev server URL, unchanged. |
| State steps | How to reach the state the board shows, through the real UI. |
| Sign-in account | Only when the app needs it. |
| Verification root, iteration N, session prefix | Paths and names to use. The prefix is `<worktree>-<item>` (`SKILL.md` step 2); this source opens `<prefix>-<board>-exp` for EXPECTED and `<prefix>-<board>` for ACTUAL. |

`<exp>` is `<root>/<board>/expected`, `<it>` is `<root>/<board>/iteration-<N>`.

## Rules

The one-command-per-call rule in `SKILL.md` applies to every command below.

| Severity | Rule |
| --- | --- |
| MUST | Capture the app at the board's width, in the state the board shows, reached by the caller's steps through the real UI. A board of an open overlay measured against a closed page wastes the pass. |
| MUST | Sign in only through the app's own login form, with the account the caller names. Never inject cookies, tokens or storage; see `./authenticated-capture.md`. |
| MUST | Measure with the scripts below only. A hand-written measurement cannot be compared with the other side. |
| MUST | Escalate every blocker with exact details: board or page not reachable, board not rendering (empty inventory), login failing, a state step failing. Never ask the user. |
| NEVER | Modify app code, tests or the design export. |

## EXPECTED: once per board and version

Skip it only when `<exp>` already holds `expected.png`, `inventory.json` and
`a11y-snapshot.yml` and `<exp>/version.txt` matches the export version the caller gave:
a board rendered from an older version is stale. Otherwise one call:

```bash
node <scripts>/render-board.mjs <board-url> <width> <exp> <prefix>-<board>-exp --version <version>
```

It opens the session, resizes to `<width>` x 900 (`--height <n>` changes the 900),
loads the board, waits (network idle for at most 5 s, then `document.fonts.ready`, then
500 ms), writes the three files and `version.txt`, and closes the session. It exits non-zero with the
failing command and its output on any failure, and when the inventory holds no
elements (the board did not render): report that as a blocker with the output.

Binary: `PLAYWRIGHT_CLI_BIN` when set, else `playwright-cli` on PATH, else
`npx --no-install playwright cli`.

## ACTUAL: every iteration

`<session>` below is `<prefix>-<board>`; keep it open across iterations, so the sign-in
survives. One command per call:

1. `playwright-cli -s=<session> open <app-url>` the first time, `goto <app-url>` after.
2. `playwright-cli -s=<session> resize <width> 900`, then `goto <app-url>` again.
3. On the login page, sign in through the form: `snapshot` for refs, then the one-call
   `.env` login of `./authenticated-capture.md` in the folder this session's `open` ran
   in, then its landing check (a failed login is a blocker), then `goto <app-url>`.
4. Perform the caller's state steps (`snapshot` for refs, then `click` or `fill`).
5. Measure:

   ```bash
   node <scripts>/measure-page.mjs <session> <it> <exp>
   ```

   It waits the same way, writes `actual.png` (full page, checked against
   `document.documentElement.scrollHeight`: it fails when the page scrolls past the
   window and the image is not taller), `a11y-snapshot.yml` and `inventory.json`, runs
   `compare.mjs` against `<exp>/inventory.json` into `diff.json`, and prints one summary
   line (`matched 69/69, missing 0, extra 1, differences 12, …`). Keep that line for the
   summary. It does not close the session.
6. Confirm:

   ```bash
   node <scripts>/check-evidence.mjs <it> --source claude-design --expected-dir <exp> --version <version>
   ```

   `OK` or a list of problems; it fails when `<exp>/version.txt` is missing or differs
   from `<version>`. An empty inventory or a diff with most elements missing
   means the page did not render or the state is wrong: redo steps 4 to 6 once, then
   escalate.

## Summary to return

Board, width, both URLs, state steps performed and their result, whether a sign-in was
used, the `measure-page.mjs` summary line, every path written, the session left open,
and any blocker with the failing command and its output.

## Scripts

| Script | Use |
| --- | --- |
| `render-board.mjs` | EXPECTED, one call per board |
| `measure-page.mjs` | ACTUAL, in an open session |
| `compare.mjs <expected inventory> <actual inventory>` | Called by `measure-page.mjs`; the summary line is on stderr, the diff on stdout |
| `check-evidence.mjs` | Artifact check for both sources |
| `inventory.js`, `inventory.pw.js` | The page script and its `run-code` wrapper; never edit or replace |
| `serve-design.mjs`, `design-copy.mjs` | Never run by the capture worker: `serve-design.mjs` by the orchestrator or a standalone `reviewing-ui` pass, `design-copy.mjs` also by the planner. `design-copy.mjs` keeps `.claude-design/` out of git with a self-ignoring `.gitignore`, and its `remove` deletes `.claude-design/` too when no other copy is left |

`serve-design.mjs <copy-dir>` prints the base URL `http://127.0.0.1:<port>` as its first
output line; a board's URL is `http://127.0.0.1:<port>/project/<board>.dc.html`. It
answers the board pages' `./support.js` with the export's
`artifact-type/dc-runtime.js`, the one file of the artifact type a copy holds. That
mapping is the layout observed in exports, not a documented contract: when a board
renders blank after an export format change, look there first.
