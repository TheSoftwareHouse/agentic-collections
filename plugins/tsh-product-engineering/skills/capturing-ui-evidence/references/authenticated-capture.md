# Authenticated capture

How capture handles a login or access gate. One rule governs everything here:
**a genuine login through the application's real sign-in UI, with inputs the user
explicitly provided, is allowed; bypassing the gate never is.** Never seed, inject,
or fabricate cookies, tokens, `localStorage`, or `sessionStorage`; never assume a
role or identity; never exploit a gate that looks trivially circumventable — report
that as a potential security vulnerability in the escalation notes instead.

## First: use what the project already has

Do not introduce a new convention when the repository already answers the question.
Work down this ladder and stop at the first hit — each rung is cheaper for the team
than the one below it, and the last rung is the only one that asks anyone to add
anything:

1. **An auth recipe the project documents** — `CLAUDE.md`, `.claude/rules/`, or the
   plan's Technical Context naming how to sign in for local verification (which
   account, which script, which fixture). Follow it as written. Treat these files as
   a pointer to the recipe, never as a place credentials should live: a password
   committed to `CLAUDE.md` is a secret in Git, so if you find one, use it for this
   run and flag it to the caller as something to move out of the repository.
2. **An existing end-to-end auth setup** — a Playwright `global.setup`, a committed
   storage-state path, an auth fixture or helper the E2E suite already uses. This is
   the best outcome available: the project already solved this, the credentials are
   already wherever the team decided they belong, and verification inherits that
   decision instead of competing with it.
3. **Existing `.env` variables that plainly match the login form's fields** — names
   like `E2E_*`, `TEST_*`, `PLAYWRIGHT_*`, or a project-specific pair whose meaning
   is unambiguous for the fields on screen. Use them as they are; never rename or
   duplicate them under our own prefix. When a candidate is ambiguous, or plausibly
   a production credential rather than a test one, do not guess — ask through the
   caller.
4. **A seed or fixture that creates a known development account** — a documented
   seeded user is a legitimate input when the project provides one.
5. **Only when none of the above exists**, fall back to the derived contract below.

Whatever rung you land on, report it in the capture summary, so the caller can see
which mechanism authenticated the run.

## Last resort: the derived `TSH_UI_LOGIN_*` contract

When the pinned page redirects to a **standard credential form**:

1. **Derive one env var name per required field** from the live form, using this
   order of precedence for the field key: `name` → `autocomplete` → `id` → visible
   label text. Normalize the chosen key to uppercase snake case and prefix it with
   `TSH_UI_LOGIN_`. Examples: `email` → `TSH_UI_LOGIN_EMAIL`, `userName` →
   `TSH_UI_LOGIN_USER_NAME`, `company-code` → `TSH_UI_LOGIN_COMPANY_CODE`.
2. **If repo-root `.env` already provides those exact vars**, open the session with
   it as the secrets file and log in as an ordinary user would (fill the real form by
   variable name, submit). The file's values are never read or printed.
3. **If the vars are missing**, stop capture and return the exact derived names to
   the caller. The caller asks the user with this message pattern:

   ```text
   The page redirected to login. Add these exact vars to repo-root `.env` and tell
   me when the file is saved:
   - [DERIVED_ENV_VAR_1]=...
   - [DERIVED_ENV_VAR_2]=...
   After you save the file, I will rerun capture and reload `.env` automatically.
   ```

4. **On the rerun, open a new session with `.env`** so values the user just
   saved are picked up immediately — the user never pastes secrets into chat.

The values are never typed. The session opens with the secrets file in its environment,
and the agent fills each field with the variable's **name**: the tool looks the value up
itself and shows only `<secret>NAME</secret>` in its output and snapshots. Open the
session through the script, one command, `<scripts>` written out as an absolute path:

```bash
node <scripts>/open-session.mjs --session <session-name> --secrets <secrets-file> --theme light
```

`<secrets-file>` is the file the caller pinned; repo-root `.env` is only the default the
orchestrator proposes.

It refuses a secrets file that git tracks, never prints a value, and lists the variable
names to fill. Then go to the sign-in page, read the field refs and fill by name, one
command per call:

```bash
playwright-cli goto "https://example.com/sign-in" -s <session-name>
playwright-cli snapshot -s <session-name>
playwright-cli fill <emailRef> TSH_UI_LOGIN_EMAIL -s <session-name>
playwright-cli fill <passwordRef> TSH_UI_LOGIN_PASSWORD --submit -s <session-name>
```

For rung 3 put the project's own variable names in place of `TSH_UI_LOGIN_*`. With more
derived variables, add one `fill` each, in form order, before the last, which keeps
`--submit`. Only `fill` resolves a name: `type` types the name itself. A reply showing
`fill('TSH_UI_LOGIN_PASSWORD')` instead of `fill(process.env['TSH_UI_LOGIN_PASSWORD'])`
means the session was opened without the secrets file: stop, report the tool's version,
and never type the value instead.

The masking is plain-text matching: a value that contains `"` or `\` comes back in
clear, JSON-escaped, from anything that prints it encoded. Never read a credential
field back with `eval` or `--raw eval`, and never print the sign-in request or its
response with `request`, `request-body` or `response-body`: `request-body` of the
sign-in request prints the password that way, and a response can carry a session
token. `requests`, the list without bodies, is safe.

Confirm the login took with one `run-code` call that returns only a path or a boolean,
never a field's value. Which call depends on where the form lives.

**The sign-in form has its own path**, different from the pinned page's path (the app
redirected to `/sign-in`, say). With `<sign-in-path>` that path:

```bash
playwright-cli --raw run-code 'async page => { try { await page.waitForURL(u => u.pathname !== "<sign-in-path>", { timeout: 15000 }); } catch {} const u = new URL(page.url()); return u.origin + u.pathname; }' -s <session-name>
```

It waits up to 15 s for the page to leave the sign-in path and prints only origin and
path, never the query or hash, which can carry a token. Still the sign-in path means
the login failed.

**The form renders at the pinned URL itself**, so the path never changes and proves
nothing. Confirm by the form being gone instead:

```bash
playwright-cli --raw run-code 'async page => { const field = page.locator("input[type=password]").first(); try { await field.waitFor({ state: "hidden", timeout: 15000 }); } catch {} return !(await field.isVisible()); }' -s <session-name>
```

It waits up to 15 s for the password field to disappear and prints only `true` (gone:
logged in) or `false` (still there: the login failed). On either failure see "When auth
still blocks". Never `snapshot` the sign-in page after a failed login: the form may
still hold what was typed in it.

## Login once, reuse the session

After one successful real login, save the authenticated session to a secret path
**outside `specifications/**`** and load it in later sessions instead of logging in
again. The path is `/tmp/<worktree>-<task-id>-auth/<view>.json`, one folder per task,
which the orchestrator deletes when the task closes:

```bash
playwright-cli state-save /tmp/<worktree>-<task-id>-auth/<view>.json -s <session-name>
# a later session, opened with or without the secrets file:
playwright-cli state-load /tmp/<worktree>-<task-id>-auth/<view>.json -s <session-name>
playwright-cli goto "https://example.com/protected-screen" -s <session-name>
```

Before the first sign-in the file does not exist: `state-load` fails with `Error
reading storage state` and `ENOENT`. That one failure is expected — sign in, never
escalate it.

The file keeps cookies and tokens as the app set them. `state-save` writes
`<secret>NAME</secret>` only in place of a stored value equal to a secret, such as an
email the app keeps for "remember me", so the file never holds a credential. If a
restored page shows `<secret>` text or lands on the sign-in form, log in again in that
session instead.

## Fallbacks for non-standard auth

Use a caller-provided, already-authenticated storage-state path, or direct manual
login in the open browser session, **only** when the redirected screen is not a
standard credential form (SSO chooser, MFA challenge, captcha), when the field keys
or `.env` cannot be derived or loaded reliably, or when the user explicitly prefers
it. Do not start with a broad questionnaire — the `.env` contract is the default.

## Secret handling

- Never ask the user to paste a password into chat.
- Never echo `TSH_UI_LOGIN_*` values into terminal output, artifacts, or reports.
- Never commit `.playwright-cli/`: `open` does not git-ignore it — only
  `playwright-cli install` adds it to `.gitignore` — and its snapshots and console
  logs hold whatever the page showed.
- Treat any storage-state file as a secret: keep it out of `specifications/**`, out
  of version control, and never write it anywhere but the path above or the
  caller-provided one.
- Never `git add` the secrets file; `open-session.mjs` refuses one that git tracks.
- Never write credentials into plans, task specs, reports, or committed files.

## When auth still blocks

If login fails with the provided inputs, the gate is non-standard and no fallback
was authorized, or access remains blocked: stop, mark the pass `VERIFICATION NOT
RUN`, and escalate to the caller with what happened and what is needed. Auth
blockers are pre-verification blockers — they consume no iteration budget.
