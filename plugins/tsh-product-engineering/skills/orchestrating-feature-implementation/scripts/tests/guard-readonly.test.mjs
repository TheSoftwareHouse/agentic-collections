import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('../guard-readonly.mjs', import.meta.url));

function repo() {
  const d = mkdtempSync(join(tmpdir(), 'guard-ro-'));
  const git = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { cwd: d });
  git('init', '-q');
  put(d, 'src/app.ts', 'one\n');
  put(d, 'src/keep.ts', 'keep\n');
  put(d, '.gitignore', 'dist/\n');
  put(d, 'specifications/t1/plan.md', 'plan\n');
  git('add', '.');
  git('commit', '-q', '-m', 'init');
  mkdirSync(join(d, 'specifications/t1'), { recursive: true });
  return d;
}
const put = (d, f, c) => { mkdirSync(dirname(join(d, f)), { recursive: true }); writeFileSync(join(d, f), c); };
const guard = (mode, d) => spawnSync('node', [SCRIPT, mode, join(d, 'specifications/t1')], { encoding: 'utf8' });

test('an untouched tree passes', () => {
  const d = repo();
  try {
    assert.equal(guard('snapshot', d).status, 0);
    const r = guard('check', d);
    assert.equal(r.status, 0, r.stdout + r.stderr);
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('an uncommitted edit, a new untracked file and a deleted file are listed; exit 1', () => {
  const d = repo();
  try {
    guard('snapshot', d);
    put(d, 'src/app.ts', 'two\n');
    put(d, 'src/new.ts', 'new\n');
    unlinkSync(join(d, 'src/keep.ts'));
    const r = guard('check', d);
    assert.equal(r.status, 1);
    assert.deepEqual(r.stdout.trim().split('\n'), ['changed src/app.ts', 'removed src/keep.ts', 'added src/new.ts']);
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('changes under specifications/, in .playwright-cli/ and in ignored paths are not reported', () => {
  const d = repo();
  try {
    guard('snapshot', d);
    put(d, 'specifications/t1/plan.md', 'edited\n');
    put(d, 'specifications/t1/reports/code-review-1.md', 'r\n');
    put(d, 'specifications/other/x.md', 'x\n');
    put(d, 'dist/out.js', 'built\n');
    // Browser sessions write .playwright-cli/ wherever they were opened.
    put(d, '.playwright-cli/page-1.yml', 'snapshot\n');
    put(d, 'apps/web/.playwright-cli/console.log', 'log\n');
    const r = guard('check', d);
    assert.equal(r.status, 0, r.stdout + r.stderr);
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('a file already dirty at snapshot time is not a change; the check leaves the tree as it found it', () => {
  const d = repo();
  try {
    put(d, 'src/app.ts', 'dirty\n');
    guard('snapshot', d);
    put(d, 'src/app.ts', 'dirty\n');
    assert.equal(guard('check', d).status, 0);
    const status = execFileSync('git', ['status', '--porcelain'], { cwd: d, encoding: 'utf8' });
    assert.match(status, / M src\/app\.ts/);
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('check without a snapshot fails with exit 2', () => {
  const d = repo();
  try {
    const r = guard('check', d);
    assert.equal(r.status, 2);
  } finally { rmSync(d, { recursive: true, force: true }); }
});
