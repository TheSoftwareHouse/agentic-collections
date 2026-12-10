# orders-service

HTTP service for customer orders. Node 24, plain JavaScript (ES modules), node:test.

- Run the tests with `npm test`. There are no dependencies to install.
- `src/orders.js` holds the orders and the list query; `scripts/export-orders.js` is a
  stand-alone CLI that writes orders as CSV and shares no code with `src/`.
