import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('../recheck-views.mjs', import.meta.url));
const VIEWS = fileURLToPath(new URL('../fixtures/task/ui-views.json', import.meta.url));
const put = (d, f, c) => { mkdirSync(dirname(join(d, f)), { recursive: true }); writeFileSync(join(d, f), c); };
const run = (...a) => spawnSync(process.execPath, [SCRIPT, ...a], { encoding: 'utf8' });

// A temporary repository (committing here is fine: it is not the user's repository) with both
// views recorded as checked.
function repo() {
  const d = realpathSync(mkdtempSync(join(tmpdir(), 'recheck-')));
  const git = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { cwd: d });
  git('init', '-q');
  put(d, 'src/ui/notes/page.tsx', 'notes\n');
  put(d, 'src/ui/settings/page.tsx', 'settings\n');
  put(d, 'src/ui/tokens.css', ':root{}\n');
  put(d, 'src/ui/other/footer.tsx', 'footer\n');
  put(d, 'api/server.ts', 'server\n');
  mkdirSync(join(d, 'specifications/t1'), { recursive: true });
  copyFileSync(VIEWS, join(d, 'specifications/t1/ui-views.json'));
  git('add', '.');
  git('commit', '-q', '-m', 'init');
  const task = join(d, 'specifications/t1');
  for (const v of ['notes', 'settings']) assert.equal(run('record', task, v).status, 0);
  return { d, task };
}
const diff = (task) => JSON.parse(run('diff', task).stdout);
const withRepo = (fn) => () => { const r = repo(); try { fn(r); } finally { rmSync(r.d, { recursive: true, force: true }); } };

test('record stores a blob hash per matching file', withRepo(({ d, task }) => {
  const rec = JSON.parse(readFileSync(join(task, 'ui-verification/notes.checked.json'), 'utf8'));
  assert.deepEqual(Object.keys(rec).sort(), ['src/ui/notes/page.tsx', 'src/ui/other/footer.tsx', 'src/ui/settings/page.tsx', 'src/ui/tokens.css']);
  const expected = execFileSync('git', ['hash-object', 'src/ui/notes/page.tsx'], { cwd: d, encoding: 'utf8' }).trim();
  assert.equal(rec['src/ui/notes/page.tsx'], expected);
}));

test('nothing changed: no view, no file', withRepo(({ task }) => {
  assert.deepEqual(diff(task), { views: [], files: [], unrecorded: [] });
}));

test('an uncommitted edit to a view file names that view only', withRepo(({ d, task }) => {
  put(d, 'src/ui/notes/page.tsx', 'notes edited\n');
  assert.deepEqual(diff(task), { views: ['notes'], files: ['src/ui/notes/page.tsx'], unrecorded: [] });
}));

test('a shared file names every view', withRepo(({ d, task }) => {
  put(d, 'src/ui/tokens.css', ':root{--x:1}\n');
  assert.deepEqual(diff(task), { views: ['notes', 'settings'], files: ['src/ui/tokens.css'], unrecorded: [] });
}));

test('a UI source file no view lists names every view', withRepo(({ d, task }) => {
  put(d, 'src/ui/other/footer.tsx', 'footer edited\n');
  assert.deepEqual(diff(task).views, ['notes', 'settings']);
}));

test('a new file under a view and a deleted view file count; a backend file does not', withRepo(({ d, task }) => {
  put(d, 'api/server.ts', 'server edited\n');
  assert.deepEqual(diff(task).views, []);
  put(d, 'src/ui/settings/new.tsx', 'new\n');
  assert.deepEqual(diff(task).views, ['settings']);
  unlinkSync(join(d, 'src/ui/notes/page.tsx'));
  const r = diff(task);
  assert.deepEqual(r.views, ['notes', 'settings']);
  assert.deepEqual(r.files, ['src/ui/notes/page.tsx', 'src/ui/settings/new.tsx']);
}));

test('a view with no record is listed as unrecorded, not rechecked', withRepo(({ d, task }) => {
  unlinkSync(join(task, 'ui-verification/settings.checked.json'));
  put(d, 'src/ui/tokens.css', 'changed\n');
  assert.deepEqual(diff(task), { views: ['notes'], files: ['src/ui/tokens.css'], unrecorded: ['settings'] });
}));

test('a view file outside uiSource counts only for its own view', withRepo(({ d, task }) => {
  const config = JSON.parse(readFileSync(join(task, 'ui-views.json'), 'utf8'));
  config.views[0].files.push('api/**');
  writeFileSync(join(task, 'ui-views.json'), JSON.stringify(config));
  for (const v of ['notes', 'settings']) assert.equal(run('record', task, v).status, 0);
  assert.deepEqual(diff(task), { views: [], files: [], unrecorded: [] });
  put(d, 'api/server.ts', 'server edited\n');
  assert.deepEqual(diff(task), { views: ['notes'], files: ['api/server.ts'], unrecorded: [] });
}));

test('it never touches the repository: the edit stays uncommitted and nothing is stashed', withRepo(({ d, task }) => {
  put(d, 'src/ui/notes/page.tsx', 'notes edited\n');
  diff(task);
  const git = (...a) => execFileSync('git', a, { cwd: d, encoding: 'utf8' });
  assert.match(git('status', '--porcelain'), / M src\/ui\/notes\/page\.tsx/);
  assert.equal(git('stash', 'list'), '');
  assert.equal(git('rev-list', '--count', 'HEAD').trim(), '1');
}));

test('usage and unknown view fail with exit 2', withRepo(({ task }) => {
  assert.equal(run().status, 2);
  assert.equal(run('record', task).status, 2);
  const r = run('record', task, 'nope');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /no view "nope"/);
  assert.ok(!existsSync(join(task, 'ui-verification/nope.checked.json')));
}));
