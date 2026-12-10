# billing-service

Customer invoices. Node 24, plain JavaScript (ES modules), node:test.

- Run the tests with `npm test`. There are no dependencies to install.
- Route handlers are plain functions returning `{ status, body }`. The HTTP layer
  authenticates the caller and passes the signed-in user as the first argument, or
  `null` when nobody is signed in.
- Persistence is `src/invoices.js`.
