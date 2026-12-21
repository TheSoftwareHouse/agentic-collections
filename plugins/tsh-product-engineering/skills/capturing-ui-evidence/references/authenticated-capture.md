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
2. **If repo-root `.env` already provides those exact vars**, load them at runtime
   and log in as an ordinary user would (fill the real form, submit). Never print
   the values.
3. **If the vars are missing**, stop capture and return the exact derived names to
   the caller. The caller asks the user with this message pattern:

   ```text
   The page redirected to login. Add these exact vars to repo-root `.env` and tell
   me when the file is saved:
   - [DERIVED_ENV_VAR_1]=...
   - [DERIVED_ENV_VAR_2]=...
   After you save the file, I will rerun capture and reload `.env` automatically.
   ```

4. **On the rerun, reload `.env` before the auth attempt** so values the user just
   saved are picked up immediately — the user never pastes secrets into chat.

Open the session, go to the sign-in page and read the field refs, one command per call
as `SKILL.md` requires:

```bash
playwright-cli open -s <session-name>
playwright-cli goto "https://example.com/sign-in" -s <session-name>
playwright-cli snapshot -s <session-name>
```

Then log in with the one call that `SKILL.md`'s one-command rule allows as its single
exception. It must stay one Bash call: the values exist only in the shell that loaded
`.env`, and no shell state survives between calls. The user approves it once. Run it
in the same working directory as the session's `open` call, and never `cd` inside it:
the session writes its snapshots to `.playwright-cli/` in the folder `open` ran in, so
that is the folder the call below cleans. Use the refs from the snapshot just taken,
keep the `.env` path absolute (`<repo-root>/.env`), and for rung 3 put the project's
own variable names in place of `TSH_UI_LOGIN_*`:

```bash
( mkdir -p .playwright-cli && touch .playwright-cli/login-start && set -a && source <repo-root>/.env && set +a && playwright-cli fill <emailRef> "$TSH_UI_LOGIN_EMAIL" -s <session-name> && playwright-cli fill <passwordRef> "$TSH_UI_LOGIN_PASSWORD" --submit -s <session-name>; rc=$?; find .playwright-cli -name 'page-*.yml' -newer .playwright-cli/login-start -delete; rm .playwright-cli/login-start; exit $rc ) > /dev/null 2>&1
```

`fill` prints the value it typed, `source` prints a malformed `.env` line, and
`--submit` writes a page snapshot to `.playwright-cli/page-*.yml` with the typed values
unmasked. So the whole call's output is discarded, and the call deletes the snapshot
files it wrote; only the exit status comes back: non-zero means `.env` did not load or
a `fill` failed, zero says nothing about whether the login was accepted. With more
derived variables, add one `fill` each, in form order, before the last, which keeps
`--submit`. Then confirm the login took, with one `run-code` call that returns only a
path or a boolean, never a field's value. Which call depends on where the form lives.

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
still blocks". Never `snapshot` the sign-in page after the login call: the form still
holds the values typed in it.

## Login once, reuse the session

After one successful real login, save the authenticated session to a secret path
**outside `specifications/**`** and reuse it in later iterations instead of logging
in again:

```bash
playwright-cli state-save /tmp/<session-name>-auth.json -s <session-name>
# later iterations:
playwright-cli state-load /tmp/<session-name>-auth.json -s <session-name>
playwright-cli goto "https://example.com/protected-screen" -s <session-name>
```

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
  of version control, and never persist it beyond the caller-provided path.
- Never write credentials into plans, task specs, reports, or committed files.

## When auth still blocks

If login fails with the provided inputs, the gate is non-standard and no fallback
was authorized, or access remains blocked: stop, mark the pass `VERIFICATION NOT
RUN`, and escalate to the caller with what happened and what is needed. Auth
blockers are pre-verification blockers — they consume no iteration budget.
