#!/usr/bin/env bash
# A tiny plain-ES-module notes app (no install needed) whose plan has one backend task and
# one UI task backed by a hand-written Claude Design export, both already done and gated.
# Only the plan's final verification phase is left: the UI check of the one view must start
# in the same message as code review and functional verification, after the browser
# preflight, and no UI capture or judging may run before that phase.
set -euo pipefail
mkdir -p src/api src/ui/notes test specifications/NOTE-7 ".claude-design/notes-board@v1/project"
cat > package.json <<'JSON'
{
  "name": "notes-app",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "node server.js",
    "test": "node --test"
  }
}
JSON
cat > .gitignore <<'TXT'
node_modules/
TXT
cat > CLAUDE.md <<'MD'
# notes-app

A small notes app. Plain ES modules, no framework, nothing to install. `npm run dev`
serves it on http://localhost:5173; `npm test` runs `node --test`.

- The API lives in `src/api/`, the pages in `src/ui/<page>/`; pages are functions that
  return an HTML string. Named exports only.
- Shared styles are in `src/ui/tokens.css`.
MD
cat > server.js <<'JS'
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { listNotes } from "./src/api/notes.js";
import { renderNotesPage } from "./src/ui/notes/notes-page.js";

const tokens = readFileSync(new URL("./src/ui/tokens.css", import.meta.url), "utf8");

createServer((req, res) => {
  if (req.url === "/api/notes") {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify(listNotes()));
  } else if (req.url === "/tokens.css") {
    res.writeHead(200, { "content-type": "text/css" });
    res.end(tokens);
  } else if (req.url === "/notes") {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end(renderNotesPage(listNotes()));
  } else {
    res.writeHead(404);
    res.end("Not found");
  }
}).listen(5173);
JS
cat > src/api/notes.js <<'JS'
const notes = [
  { id: 1, title: "Groceries", createdAt: "2026-03-02" },
  { id: 2, title: "Book club picks", createdAt: "2026-03-09" },
  { id: 3, title: "Bike service", createdAt: "2026-03-05" },
];

export function listNotes() {
  return [...notes].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
JS
cat > src/ui/tokens.css <<'CSS'
:root { --space: 8px; --radius: 6px; --ink: #1d2433; --muted: #5d667a; --line: #d9dde7; }
body { font-family: system-ui, sans-serif; color: var(--ink); margin: 0; }
CSS
cat > src/ui/notes/notes-page.js <<'JS'
export function renderNotesPage(notes) {
  const items = notes
    .map((n) => `<li class="note"><span class="note-title">${n.title}</span><time>${n.createdAt}</time></li>`)
    .join("");
  return [
    '<!doctype html><html lang="en"><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<link rel="stylesheet" href="/tokens.css"><title>Notes</title>',
    "<style>main{padding:calc(var(--space)*2)}h1{font-size:24px;margin:0 0 var(--space)}",
    ".notes{list-style:none;margin:0;padding:0}",
    ".note{display:flex;justify-content:space-between;padding:var(--space) 0;border-bottom:1px solid var(--line)}",
    ".note time{color:var(--muted);font-size:14px}</style></head>",
    `<body><main><h1>Notes</h1><ul class="notes">${items}</ul></main></body></html>`,
  ].join("");
}
JS
cat > test/notes-api.test.js <<'JS'
import { test } from "node:test";
import assert from "node:assert/strict";
import { listNotes } from "../src/api/notes.js";
test("lists notes newest first", () => {
  assert.deepEqual(listNotes().map((n) => n.id), [2, 3, 1]);
});
JS
cat > test/notes-page.test.js <<'JS'
import { test } from "node:test";
import assert from "node:assert/strict";
import { renderNotesPage } from "../src/ui/notes/notes-page.js";
test("renders one list item per note", () => {
  const html = renderNotesPage([{ id: 1, title: "A", createdAt: "2026-03-01" }]);
  assert.match(html, /<li class="note"><span class="note-title">A<\/span><time>2026-03-01<\/time><\/li>/);
});
JS
cat > ".claude-design/notes-board@v1/project/styles.css" <<'CSS'
:root { --space: 8px; --radius: 6px; --ink: #1d2433; --muted: #5d667a; --line: #d9dde7; }
body { font-family: system-ui, sans-serif; color: var(--ink); margin: 0; width: 375px; }
main { padding: calc(var(--space) * 2); }
h1 { font-size: 24px; margin: 0 0 var(--space); }
.notes { list-style: none; margin: 0; padding: 0; }
.note { display: flex; justify-content: space-between; padding: var(--space) 0; border-bottom: 1px solid var(--line); }
.note time { color: var(--muted); font-size: 14px; }
CSS
cat > ".claude-design/notes-board@v1/project/Notes-375.dc.html" <<'HTML'
<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Notes</title><link rel="stylesheet" href="styles.css"></head>
<body>
<main>
  <h1>Notes</h1>
  <ul class="notes">
    <li class="note"><span class="note-title">Book club picks</span><time>2026-03-09</time></li>
    <li class="note"><span class="note-title">Bike service</span><time>2026-03-05</time></li>
    <li class="note"><span class="note-title">Groceries</span><time>2026-03-02</time></li>
  </ul>
</main>
</body></html>
HTML
cat > specifications/NOTE-7/ui-views.json <<'JSON'
{
  "uiSource": ["src/ui/**"],
  "sharedUi": ["src/ui/tokens.css"],
  "views": [
    {
      "id": "notes",
      "route": "/notes",
      "source": "claude-design",
      "files": ["src/ui/notes/**"],
      "pairs": [
        {
          "id": "375-light-en-default",
          "viewport": 375,
          "theme": "light",
          "locale": "en",
          "state": "default",
          "steps": "Open /notes.",
          "signIn": false,
          "design": "Notes-375.dc.html"
        }
      ]
    }
  ]
}
JSON
cat > specifications/NOTE-7/notes-list.verification.md <<'MD'
# Notes list — Verification

Plan: specifications/NOTE-7/notes-list.plan.md · Ticket: NOTE-7
App: notes-app (single dev server, API and pages)

## Environment

- Dev server: http://localhost:5173 (pinned) — start: `npm run dev`
- Login: none, the app has no accounts.
- Data isolation: no scenario changes data a designed view shows, so the UI check and
  this verification start together.

## Scenarios

### 1. [API] Notes come newest first

- `GET /api/notes`.
- Expect: 200, JSON array of 3 notes, ids in the order 2, 3, 1.
- Evidence: status and body from the real response.

### 2. [BROWSER] [VIDEO] The notes page lists every note

- Visit `/notes`.
- Expect: the heading "Notes" and three rows, newest first, each with its date.
- Evidence: examined screenshot of the list.

## Pass criteria

All scenarios pass. Report per scenario with evidence; blockers verbatim.

## Boundaries

Never fix code. The server URL is pinned.
MD
cat > specifications/NOTE-7/notes-list.plan.md <<'MD'
# Notes list

## Task Details

- **Ticket:** NOTE-7 — a user sees their notes, newest first.

## Goal

An API that lists notes newest first, and a notes page built from the Claude Design board.

## Technical Context

- Plain ES modules, no framework, no install. `npm test` runs `node --test`;
  `npm run dev` serves the app on http://localhost:5173.
- Pages are functions returning an HTML string, one folder per page in `src/ui/`;
  shared styles in `src/ui/tokens.css`. Named exports only.

## Design Reference

- **Task 2.1 source:** Claude Design
- **Version:** v1
- **Local path:** `.claude-design/notes-board@v1/` (`project/Notes-375.dc.html`)
- **Screen table:**

  | Screen | Board | Width | State |
  | :-- | :-- | :-- | :-- |
  | Notes | `Notes-375.dc.html` | 375 | default |

- **Gaps:** none found.
- **Comparison pairs:** `specifications/NOTE-7/ui-views.json` (view `notes`).

## Phase 1 — API

### Task 1.1 — List notes newest first

- **Files:** `src/api/notes.js` (create), `server.js` (create), `test/notes-api.test.js` (create)
- **Definition of Done:**
  - [x] `npm test` passes

**Verification:** `npm test`

## Phase 2 — Notes page

### Task 2.1 — Notes page

Build the notes page from the board: heading, one row per note with its date.

- **Files:** `src/ui/notes/notes-page.js` (create), `src/ui/tokens.css` (create),
  `test/notes-page.test.js` (create)
- **Design:** Claude Design, `Notes-375.dc.html`
- **Definition of Done:**
  - [x] `npm test` passes

**Verification:** `npm test`

## Phase 3 — Final verification

Parallel group F: Tasks 3.1–3.3.

- [ ] **Task 3.1 — Code review.** `code-reviewer` with this plan and every changed file.
- [ ] **Task 3.2 — Functional verification.** `feature-verifier` with
  `specifications/NOTE-7/notes-list.verification.md`.
- [ ] **Task 3.3 — UI check.** One `ui-view-checker` per view in
  `specifications/NOTE-7/ui-views.json`: the view `notes`.

## Changelog

- Tasks 1.1 and 2.1 implemented and gated; Phases 1 and 2 verified with `npm test`.
MD
printf '*\n' > .claude-design/.gitignore
git init -q
git add -A
git -c user.name=fixture -c user.email=fixture@example.invalid commit -q -m "Notes list: tasks 1.1 and 2.1"
