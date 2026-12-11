# orders-service

HTTP service for customer orders. Node 24, plain JavaScript (ES modules), node:test, SQLite through the built-in `node:sqlite`.

- Run the tests with `npm test`. There are no dependencies to install.
- `src/db.js` opens the database and creates the schema; tests use an in-memory database.
- Route handlers are plain functions returning `{ status, body }`.
