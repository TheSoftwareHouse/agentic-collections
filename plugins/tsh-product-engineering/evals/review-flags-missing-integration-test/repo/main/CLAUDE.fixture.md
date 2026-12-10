# reservations-service

Stock reservations for the shop. Node 24, plain JavaScript (ES modules), node:test, SQLite through the built-in `node:sqlite`.

- Run the tests with `npm test`. There are no dependencies to install.
- `src/db.js` opens the database and creates the schema.
- Code that runs SQL is tested against a real in-memory database (`openDb()`), as in `test/reservations.test.js`.
