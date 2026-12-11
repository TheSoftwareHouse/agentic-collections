# orders-service

HTTP service for customer orders. Node 24, plain JavaScript (ES modules), node:test.

- Run the tests with `npm test`. There are no dependencies to install.
- Routes live in `src/routes.js`, persistence in `src/orders.js`.
- Route handlers are plain functions returning `{ status, body }`.
