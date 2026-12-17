import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), '..', 'register.mjs');
const made = [];
process.on('exit', () => made.forEach((d) => rmSync(d, { recursive: true, force: true })));

function project(index, extra = {}) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'reg-')));
  made.push(root);
  const files = { 'src/ui/Table.tsx': '//', 'src/ui/forms/Field.ts': '//', 'docs/ui-decisions/tables.md': '# t', '.claude/rules/ui-behaviour.md': index, ...extra };
  for (const [p, c] of Object.entries(files)) {
    mkdirSync(join(root, dirname(p)), { recursive: true });
    writeFileSync(join(root, p), c);
  }
  return root;
}
const run = (root, args = ['check']) => spawnSync(process.execPath, [SCRIPT, ...args], { cwd: root, encoding: 'utf8' });
const fm = (globs) => `---\npaths:\n${globs.map((g) => `  - "${g}"`).join('\n')}\n---\n\n# UI behaviour\n\n`;

test('a valid index passes', () => {
  const root = project(`${fm(['src/**/*.{ts,tsx}'])}- Disabled buttons stay visible with reduced contrast | all forms | 2026-12-01\n- Tables scroll sideways below 768 px | data tables | 2026-12-02 | \`docs/ui-decisions/tables.md\`\n`);
  const r = run(root);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^OK/);
});

test('globs: ** , * and braces match existing files', () => {
  for (const g of ['src/**/*.ts', 'src/ui/*.tsx', 'src/ui/forms/Field.{ts,js}', '**/Table.tsx', 'src/**']) {
    const root = project(`${fm([g])}- d | w | 2026-12-01\n`);
    assert.equal(run(root).status, 0, g);
  }
});

test('a glob that matches nothing is reported', () => {
  const root = project(`${fm(['src/**/*.vue', 'src/ui/*.ts'])}- d | w | 2026-12-01\n`);
  const r = run(root);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /glob matches no existing file: src\/\*\*\/\*\.vue/);
  assert.match(r.stderr, /glob matches no existing file: src\/ui\/\*\.ts/);
});

test('missing frontmatter or paths is reported', () => {
  assert.match(run(project('- d | w | 2026-12-01\n')).stderr, /no `paths:` globs/);
  assert.match(run(project('---\ndescription: x\n---\n- d | w | 2026-12-01\n')).stderr, /no `paths:` globs/);
});

test('every broken line is listed, not only the first', () => {
  const root = project(`${fm(['src/**/*.ts'])}- only one field\n- d | w | 2026-13-40\n- d | w | 12/01/2026\n- d | w | 2026-12-01 | docs/ui-decisions/tables.md\n- d | w | 2026-12-01 | \`docs/ui-decisions/gone.md\`\n- | w | 2026-12-01\n- a | b | 2026-12-01 | \`x\` | extra\n`);
  const r = run(root);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /7 problem\(s\)/);
  assert.match(r.stderr, /line 8: expected "decision \| where it applies/);
  assert.match(r.stderr, /line 9: date must be a real YYYY-MM-DD, found "2026-13-40"/);
  assert.match(r.stderr, /line 14: expected/);
  assert.match(r.stderr, /date must be a real YYYY-MM-DD, found "2026-13-40"/);
  assert.match(r.stderr, /found "12\/01\/2026"/);
  assert.match(r.stderr, /pointer must be one path in backticks/);
  assert.match(r.stderr, /pointer does not resolve: docs\/ui-decisions\/gone\.md/);
  assert.match(r.stderr, /empty decision/);
});

test('an index without decision lines fails; a missing index fails', () => {
  assert.match(run(project(`${fm(['src/**/*.ts'])}Just prose.\n`)).stderr, /no decision lines/);
  const r = run(project('x'), ['check', 'nope.md']);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /index not found: nope\.md/);
});

test('an explicit index path and --root work from another directory', () => {
  const root = project(`${fm(['src/**/*.ts'])}- d | w | 2026-12-01\n`, { 'other/index.md': `${fm(['src/**/*.ts'])}- d | w | 2026-12-01\n` });
  const r = spawnSync(process.execPath, [SCRIPT, 'check', 'other/index.md', '--root', root], { cwd: tmpdir(), encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
});

test('an unknown command exits 2', () => {
  assert.equal(run(project('x'), ['nope']).status, 2);
});

test('paths accepts unindented items, a flow list and trailing comments', () => {
  const body = '- d | w | 2026-12-01\n';
  const variants = {
    unindented: `---\npaths:\n- "src/**/*.ts"\n- 'docs/**'\n---\n${body}`,
    flow: `---\npaths: ["src/**/*.ts", 'docs/**']\n---\n${body}`,
    'comment on item': `---\npaths:\n  - "src/**/*.ts"   # the sources\n  - docs/** # the docs\n---\n${body}`,
    'comment on flow list': `---\npaths: ["src/**/*.ts", "docs/**"] # all\n---\n${body}`,
    'comment on scalar': `---\npaths: src/**/*.ts # sources\n---\n${body}`,
  };
  for (const [name, index] of Object.entries(variants)) {
    const r = run(project(index));
    assert.equal(r.status, 0, `${name}: ${r.stderr}`);
  }
});
