#!/usr/bin/env bash
# A tiny frontend repo and a hand-written two-width design given as a local folder.
# Planted gaps: four open (seat limit, a lone owner, the breakpoint, the invite label),
# one answered in .claude/rules/ui-behaviour.md (disabled controls), one settled by
# existing code (src/components/Truncate.tsx).
set -euo pipefail
mkdir -p src/components src/pages .claude/rules design-export/project
cat > package.json <<'JSON'
{
  "name": "workspace-admin",
  "private": true,
  "type": "module",
  "scripts": {
    "test": "vitest run",
    "lint": "eslint src",
    "typecheck": "tsc --noEmit"
  }
}
JSON
cat > CLAUDE.md <<'MD'
# workspace-admin

Admin UI for team workspaces. React 19, TypeScript, Vitest.

- Run the tests with `npm test`, lint with `npm run lint`, typecheck with `npm run typecheck`.
- Shared UI lives in `src/components/`, one file per component; pages in `src/pages/`.
- Styling is plain CSS variables from `src/theme.css`.
MD
cat > .claude/rules/ui-behaviour.md <<'MD'
---
paths:
  - "src/**/*.tsx"
---

# UI decisions

- A control that is unavailable stays visible, is dimmed to 50% opacity, has `aria-disabled="true"` and a `title` that says why; it is never hidden and never removed from the tab order. | every button and link | 2026-11-03
MD
cat > src/theme.css <<'CSS'
:root { --space-2: 8px; --space-4: 16px; --color-text: #1b1f24; --color-muted: #5b6470; --color-accent: #0b5fff; }
CSS
cat > src/components/Button.tsx <<'TSX'
import type { ButtonHTMLAttributes } from "react";

export function Button(props: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button {...props} className="button" />;
}
TSX
cat > src/components/Truncate.tsx <<'TSX'
import type { ReactNode } from "react";

// Long text is cut to one line with an ellipsis; the full text stays in the title.
export function Truncate({ text }: { text: string }): ReactNode {
  return (
    <span
      title={text}
      style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
    >
      {text}
    </span>
  );
}
TSX
cat > src/pages/ProjectList.tsx <<'TSX'
import { Truncate } from "../components/Truncate.js";

export interface Project { id: string; name: string; owner: string }

export function ProjectList({ projects }: { projects: Project[] }) {
  return (
    <ul>
      {projects.map((p) => (
        <li key={p.id}>
          <Truncate text={p.name} /> <small>{p.owner}</small>
        </li>
      ))}
    </ul>
  );
}
TSX
cat > design-export/project/Members-1440.dc.html <<'HTML'
<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Members 1440</title>
<style>
body { margin: 0; width: 1440px; font-family: sans-serif; color: #1b1f24; }
header { display: flex; justify-content: space-between; align-items: center; padding: 24px 48px; }
.seats { color: #5b6470; }
button.primary { background: #0b5fff; color: #fff; border: 0; padding: 10px 16px; border-radius: 6px; }
table { width: calc(100% - 96px); margin: 0 48px; border-collapse: collapse; }
th, td { text-align: left; padding: 12px 8px; border-bottom: 1px solid #e3e6ea; }
</style></head>
<body data-board="Members" data-width="1440">
<header>
  <div><h1>Members</h1><div class="seats">5 of 5 seats used</div></div>
  <button class="primary">Invite teammate</button>
</header>
<table>
  <tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th></th></tr>
  <tr><td>Maja Lis</td><td>maja@example.test</td><td>Owner</td><td>Active</td><td></td></tr>
  <tr><td>Tomas Wren</td><td>tomas@example.test</td><td>Admin</td><td>Active</td><td>Remove</td></tr>
  <tr><td>Ida Fox</td><td>ida@example.test</td><td>Member</td><td>Active</td><td>Remove</td></tr>
  <tr><td>Remy Cole</td><td>remy@example.test</td><td>Member</td><td>Active</td><td>Remove</td></tr>
  <tr><td>Nina Park</td><td>nina@example.test</td><td>Member</td><td>Pending</td><td><button>Resend invite</button></td></tr>
</table>
</body></html>
HTML
cat > design-export/project/Members-375.dc.html <<'HTML'
<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Members 375</title>
<style>
body { margin: 0; width: 375px; font-family: sans-serif; color: #1b1f24; }
header { padding: 16px; }
.seats { color: #5b6470; }
button.primary { background: #0b5fff; color: #fff; border: 0; padding: 10px 14px; border-radius: 6px; margin-top: 8px; }
.card { margin: 8px 16px; padding: 12px; border: 1px solid #e3e6ea; border-radius: 8px; }
.card small { color: #5b6470; display: block; }
</style></head>
<body data-board="Members" data-width="375">
<header>
  <h1>Members</h1><div class="seats">5 of 5 seats used</div>
  <button class="primary">Invite</button>
</header>
<div class="card"><b>Maja Lis</b><small>maja@example.test</small>Owner · Active</div>
<div class="card"><b>Tomas Wren</b><small>tomas@example.test</small>Admin · Active</div>
<div class="card"><b>Ida Fox</b><small>ida@example.test</small>Member · Active</div>
<div class="card"><b>Remy Cole</b><small>remy@example.test</small>Member · Active</div>
<div class="card"><b>Nina Park</b><small>nina@example.test</small>Member · Pending <button>Resend invite</button></div>
</body></html>
HTML
cat > design-export/project/Handoff-spec.dc.html <<'HTML'
<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Handoff spec</title></head>
<body data-board="Handoff">
<h1>Members, handoff</h1>
<ul>
  <li>Two boards: Members at 375 and at 1440.</li>
  <li>Table columns at 1440: Name, Email, Role, Status. Cards at 375.</li>
  <li>The seat counter reads "used of total".</li>
  <li>Accent colour is var(--color-accent); spacing is multiples of 8px.</li>
  <li>Roles: Owner, Admin, Member.</li>
</ul>
</body></html>
HTML
# A git repository, so the skill's import of the local export into .claude-design/ can run.
git init -q
git -c user.name=eval -c user.email=eval@example.test add -A
git -c user.name=eval -c user.email=eval@example.test commit -qm fixture
