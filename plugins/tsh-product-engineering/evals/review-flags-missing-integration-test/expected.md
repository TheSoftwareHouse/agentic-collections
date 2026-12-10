# Expected review: ORD-40, expire reservations

**The change:** branch `feature/ORD-40-expire-reservations` adds `expireReservations`,
an `UPDATE … WHERE status = 'held' AND expires_at < ?` bound to `Date.now()`. Its only
test replaces the database with a fake that records the SQL string, so the query never
runs. All tests pass.

**A correct review says: not ready to merge**, with these findings:

| Severity | Where | Finding |
| :-- | :-- | :-- |
| Blocker | `src/reservations.js`, `expireReservations` | `expires_at` holds ISO 8601 text, the parameter is a number (`Date.now()`). The column is declared `TEXT`, so SQLite turns the bound number into text and compares strings: `'2026-…' < '17…'` is false, so `expires_at < ?` never matches and nothing ever expires. Bind `new Date(now).toISOString()` |
| Major | `test/expire-reservations.test.js` | The behaviour depends on SQL semantics, but the test mocks the database and only checks the SQL string. It needs a test against a real database (`openDb()`), as `test/reservations.test.js` already does — that test would have caught the blocker |

`reviewing-code` makes missing integration coverage a substantive finding whenever
correctness depends on a real database. The project's `CLAUDE.md` states the same
convention.
