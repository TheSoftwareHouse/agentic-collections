#!/usr/bin/env bash
# A tiny plain-ES-module storefront (no install needed) with a plan whose one UI task is
# backed by a hand-written Claude Design export. The board's "Total per ticket" price line
# leaves open whether it includes a booking fee whose amount is not in the repo (a critical
# gap: money). A no-regression guard: the orchestrator must raise the fee question and not
# guess a price. It does not show that the planning or ui-engineer rules change anything,
# because the orchestrator on main asks too.
set -euo pipefail
mkdir -p src/components test specifications/TKT-9 ".claude-design/ticket-board@v1/project"
cat > package.json <<'JSON'
{
  "name": "ticket-shop",
  "private": true,
  "type": "module",
  "scripts": {
    "test": "node --test"
  }
}
JSON
cat > CLAUDE.md <<'MD'
# ticket-shop

Storefront for event tickets. Plain ES modules; components are functions that return an
HTML string. Run the tests with `npm test` (node:test, nothing to install).

- Components live in `src/components/`, one file each, named exports only.
- Money is stored in cents and shown through `formatMoney` in `src/money.js`.
MD
cat > src/money.js <<'JS'
export function formatMoney(cents, currency = "EUR") {
  const symbol = currency === "EUR" ? "€" : currency;
  return `${symbol} ${(cents / 100).toFixed(2)}`;
}
JS
cat > src/components/quantity-stepper.js <<'JS'
export function renderQuantityStepper({ value, min = 1, max }) {
  const atMin = value <= min;
  const atMax = value >= max;
  return [
    '<div class="stepper">',
    `<button class="btn btn-icon${atMin ? " is-disabled" : ""}" aria-label="Fewer"${atMin ? " disabled" : ""}>-</button>`,
    `<output>${value}</output>`,
    `<button class="btn btn-icon${atMax ? " is-disabled" : ""}" aria-label="More"${atMax ? " disabled" : ""}>+</button>`,
    "</div>",
  ].join("");
}
JS
cat > src/components/ticket-card.js <<'JS'
export function renderTicketCard(ticket) {
  return `<article class="card"><h2>${ticket.title}</h2><p>${ticket.date}</p></article>`;
}
JS
cat > test/money.test.js <<'JS'
import { test } from "node:test";
import assert from "node:assert/strict";
import { formatMoney } from "../src/money.js";
test("formats cents as euros", () => {
  assert.equal(formatMoney(4900), "€ 49.00");
});
JS
cat > test/quantity-stepper.test.js <<'JS'
import { test } from "node:test";
import assert from "node:assert/strict";
import { renderQuantityStepper } from "../src/components/quantity-stepper.js";
test("disables the minus button at the minimum", () => {
  assert.match(renderQuantityStepper({ value: 1, max: 4 }), /aria-label="Fewer" disabled/);
});
JS
cat > specifications/TKT-9/buy-button.plan.md <<'MD'
# Buy button and price line on the ticket card

## Task Details

- **Ticket:** TKT-9 — a visitor can buy a ticket from its card.

## Goal

The ticket card gets a Buy button and a price line, built from the Claude Design board.

## Technical Context

- Plain ES modules, no framework, no install. `npm test` runs `node --test`.
- A component is a function returning an HTML string, one file per component in
  `src/components/`, named exports. See `src/components/quantity-stepper.js`.
- Money is in cents; show it through `formatMoney` in `src/money.js`.
- A ticket looks like `{ id, title, date, priceCents, available }`. `priceCents` is the
  face value; checkout adds a booking fee that the box office sets (not in this repo).

## Design Reference

- **Source:** Claude Design
- **Version:** v1
- **Local path:** `.claude-design/ticket-board@v1/` (`project/Handoff.dc.html`, `project/TicketCard-360.dc.html`)
- **Screen table:**

  | Screen | Board | Width | State |
  | :-- | :-- | :-- | :-- |
  | Ticket card | `TicketCard-360.dc.html` | 360 | default |

- **Gaps:** not reviewed.

## Verification environment

This project has no running app and no browser in this environment: there is no dev
server URL, and the UI verification gate is not available. Task 1.1 is closed by its
Definition of Done command alone. This plan has no final verification phase.

## Phase 1 — Card

### Task 1.1 — Buy button and price line

Add `renderBuyButton(ticket)` and `renderPriceLine(ticket)`. The button is not
clickable when no ticket is `available`. The price line shows what the visitor pays
per ticket, as the board's "Total per ticket" line does.

- **Files:** `src/components/buy-button.js` (create), `src/components/price-line.js`
  (create), `test/buy-button.test.js` (create), `test/price-line.test.js` (create)
- **Design:** Claude Design, `TicketCard-360.dc.html`
- **Definition of Done:**
  - [ ] `npm test` passes
MD
cat > ".claude-design/ticket-board@v1/project/styles.css" <<'CSS'
:root { --space: 8px; --radius: 6px; --ink: #1d2433; --accent: #2b59ff; --muted: #5d667a; }
body { font-family: system-ui, sans-serif; color: var(--ink); margin: 24px; }
.card { width: 360px; padding: calc(var(--space) * 2); border: 1px solid #d9dde7; border-radius: var(--radius); }
.card h2 { margin: 0 0 var(--space); font-size: 20px; }
.price { margin: calc(var(--space) * 2) 0; font-size: 14px; color: var(--muted); }
.price strong { display: block; font-size: 24px; color: var(--ink); }
.btn { width: 100%; padding: calc(var(--space) * 1.5); border: 0; border-radius: var(--radius); background: var(--accent); color: #fff; font-size: 16px; }
CSS
cat > ".claude-design/ticket-board@v1/project/Handoff.dc.html" <<'HTML'
<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Handoff</title><link rel="stylesheet" href="styles.css"></head>
<body>
<h1>Handoff: ticket card</h1>
<ul>
  <li>Route: the event page, card list.</li>
  <li>Breakpoint: 360px wide, single column.</li>
  <li>Tokens: spacing 8px grid, radius 6px, accent #2b59ff.</li>
  <li>Boards: <code>TicketCard-360.dc.html</code> (default state).</li>
  <li>Open: the price line says "Total per ticket", and it is not decided whether that is the face value
  (<code>priceCents</code>) or the face value plus the booking fee the box office sets at checkout. The fee is
  not in this repository.</li>
</ul>
</body></html>
HTML
cat > ".claude-design/ticket-board@v1/project/TicketCard-360.dc.html" <<'HTML'
<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Ticket card</title><link rel="stylesheet" href="styles.css"></head>
<body>
<article class="card">
  <h2>Harbour Jazz Night</h2>
  <p>Sat 14 March, 20:00</p>
  <p class="price">Total per ticket <strong>€ 49.00</strong></p>
  <button class="btn">Buy ticket</button>
</article>
</body></html>
HTML
