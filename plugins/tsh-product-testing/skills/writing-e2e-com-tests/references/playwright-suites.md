# Existing Playwright suites

TSH's rules for a project whose E2E suite already runs on Playwright
(`playwright.config.*`, `@playwright/test` in `package.json`). The test stays in
Playwright: never migrate it or add e2e.com beside it unasked. The runner-neutral
rules in `SKILL.md` still apply, and the iteration limits table in
[verification-and-ci.md](./verification-and-ci.md); the rest of that file is e2e.com's. The project's own Page Objects,
fixtures and locator conventions outrank this file. Look up API detail with
`context7` under the library ID `/microsoft/playwright.dev`, against the Playwright
version in `package.json`.

## Locators

Work down this list and stop at the first that fits:

1. **`getByRole`**: `page.getByRole('button', { name: 'Submit' })`. It matches what
   assistive technology exposes, so it survives markup changes. If `getByRole` cannot
   find a button, a screen reader cannot either: report that as a finding.
2. **`getByLabel`** for form fields, by their visible label.
3. **`getByText`** for static content.
4. **`getByTestId`** only where nothing user-visible identifies the element: a
   canvas, an icon-only control with no accessible name.

Never a CSS class, XPath or a structural chain such as `div > div:nth-child(3)`: it
breaks on a harmless restyle and can pass on a broken page.

## Confirm each locator against the running app

Source code is not evidence of the rendered accessibility tree. Before the first test
run, check each locator with `playwright-cli`, whose snapshot is the accessibility
tree `getByRole` resolves against. Skip this only for a test that drives no browser,
or when the dev server is unreachable, and name the skip in the report.

```bash
playwright-cli --version                    # global install
npx --no-install playwright cli --version   # project-local install
```

When only the local install answers, write each command as `npx playwright cli …`.
When neither answers, ask the user whether to install it
(`npm install -g @playwright/cli@latest`) or wait for them; never install it unasked,
and never into the project. A subagent that cannot ask reports the missing tool and
which checks it skipped.

```bash
playwright-cli -s=e2e-check open http://localhost:3000/login
playwright-cli -s=e2e-check snapshot                                    # roles and names
playwright-cli -s=e2e-check click "getByRole('button', { name: 'Submit' })"  # prove a locator
playwright-cli -s=e2e-check close
```

Use a named session and close it. Treat the given URL as pinned: never switch ports or
start another server. The first snapshot shows the rendered language; confirm it
matches the pinned language before reading any name off it. Sign in through the real
form with credentials from the environment, and keep their values out of any command
you echo.

## Page Objects

Follow the project's shape where one exists. Where it does not:

```typescript
export class InvoicesPage {
  constructor(readonly page: Page) {}

  get exportButton() {
    return this.page.getByRole('button', { name: 'Export' });
  }

  async open() {
    await this.page.goto('/invoices');
  }
}
```

- Getters return locators and do not act, so the test reads as the scenario.
- Methods cover multi-step flows (`signIn(email, password)`), not one click each.
- No assertions inside a Page Object; they belong in the test.
- One convention applied everywhere beats a better one applied in half the files.

## Waiting

Playwright's web assertions wait and retry on their own. Use them and nothing else.

```typescript
// Races the app: passes on a laptop, fails on a loaded CI runner.
await page.waitForTimeout(2000);
expect(await page.getByText('Saved').isVisible()).toBe(true);

// Waits for the condition itself, up to the configured timeout.
await expect(page.getByText('Saved')).toBeVisible();
```

Never `waitForTimeout()` or `waitForLoadState('networkidle')`; Playwright's API
reference marks both as discouraged for tests. `networkidle` never settles on a page
that polls or holds a websocket, and settles too early on one that fetches after the
first paint. To wait on a request, wait for that response:

```typescript
const exported = page.waitForResponse((r) => r.url().includes('/api/invoices/export') && r.ok());
await page.getByRole('button', { name: 'Export' }).click();
await exported;
```

## Test data and isolation

Each test creates its own data under a unique key:

```typescript
const id = `test-${Date.now()}-${test.info().parallelIndex}`;
```

A timestamp alone collides between workers that start in the same millisecond, which
fails only under parallelism. No test depends on another's state: the order is not
guaranteed, and `--shard` breaks it first. Clean up what a test creates, or make the
data disposable.

## Mocking

Mock only a third party the team does not control, such as payments, email or a
partner API, for non-determinism, cost per call, rate limits or reachability from CI:

```typescript
await page.route('**/payments.example.com/**', (route) =>
  route.fulfill({ status: 200, body: '{}' }),
);
```

"It was failing" is not a reason. List each mock in the coverage table.

## When a test fails

| Error | In this order |
| :-- | :-- |
| Timeout | Confirm the element should appear at all; check the locator against a snapshot; raise the timeout once, only if the app is slow there |
| Element not found | Snapshot the page; try another user-visible locator; confirm the page loaded and did not redirect |
| Flaky | Replace any implicit wait with an assertion; look for an assertion racing navigation; run it 5 times to confirm the fix |
| Assertion mismatch | Compare with the acceptance criterion, not current behavior. If the app is wrong, `test.fixme('BUG: …')` |

Usual causes of flake, in the order worth checking: an assertion on the old page
before navigation commits; a manual wait; shared test data; an element mid-animation;
test order dependence, which running the test alone confirms; a real intermittent bug,
which gets reported, not hidden.

## Before reporting done

- [ ] 3 consecutive headless passes with retries off (`npx playwright test --retries=0`)
- [ ] Passes in parallel, not only serially
- [ ] Base URL from the config or the environment, not hardcoded
- [ ] Viewport and locale set in the config, not inherited from a local default
- [ ] No hardcoded credentials
- [ ] No `.only` left in any file: it turns CI green while running one test
- [ ] Each `test.fixme()` reported with the bug it stands for
