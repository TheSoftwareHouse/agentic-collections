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
  assert.deepEqual(diff(task), { views: [], components: [], files: [], unrecorded: [] });
}));

test('an uncommitted edit to a view file names that view only', withRepo(({ d, task }) => {
  put(d, 'src/ui/notes/page.tsx', 'notes edited\n');
  assert.deepEqual(diff(task), { views: ['notes'], components: [], files: ['src/ui/notes/page.tsx'], unrecorded: [] });
}));

const bothViews = (file) => ({
  file,
  appearsIn: ['notes', 'settings'],
  check: [{ view: 'notes', pair: '375-light-en-default' }, { view: 'settings', pair: '1280-dark-en-default' }],
});

test('a shared file no view imports is a component in every view, not a view re-check', withRepo(({ d, task }) => {
  put(d, 'src/ui/tokens.css', ':root{--x:1}\n');
  assert.deepEqual(diff(task), { views: [], components: [bothViews('src/ui/tokens.css')], files: ['src/ui/tokens.css'], unrecorded: [] });
}));

test('a UI source file no view lists is a component, not a view re-check', withRepo(({ d, task }) => {
  put(d, 'src/ui/other/footer.tsx', 'footer edited\n');
  const r = diff(task);
  assert.deepEqual(r.views, []);
  assert.deepEqual(r.components, [bothViews('src/ui/other/footer.tsx')]);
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
  assert.deepEqual(diff(task), {
    views: [],
    components: [{ file: 'src/ui/tokens.css', appearsIn: ['notes'], check: [{ view: 'notes', pair: '375-light-en-default' }] }],
    files: ['src/ui/tokens.css'],
    unrecorded: ['settings'],
  });
}));

test('a view file outside uiSource counts only for its own view', withRepo(({ d, task }) => {
  const config = JSON.parse(readFileSync(join(task, 'ui-views.json'), 'utf8'));
  config.views[0].files.push('api/**');
  writeFileSync(join(task, 'ui-views.json'), JSON.stringify(config));
  for (const v of ['notes', 'settings']) assert.equal(run('record', task, v).status, 0);
  assert.deepEqual(diff(task), { views: [], components: [], files: [], unrecorded: [] });
  put(d, 'api/server.ts', 'server edited\n');
  assert.deepEqual(diff(task), { views: ['notes'], components: [], files: ['api/server.ts'], unrecorded: [] });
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

// Three views sharing a header and a global stylesheet, every view recorded as checked:
// home (375, 1280) imports the header by a relative path, list (375, 768) by an alias, detail
// (1280) not at all; detail imports the button by its directory.
const pair = (id, viewport) => ({ id, viewport, theme: 'light', locale: 'en', state: 'default', steps: 'Open it.', signIn: false, design: `${id}.dc.html` });
function threeViews() {
  const d = realpathSync(mkdtempSync(join(tmpdir(), 'recheck-3-')));
  const git = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { cwd: d });
  git('init', '-q');
  put(d, 'src/pages/home/Home.tsx', "import { Header } from '../../components/Header';\nimport './home.css';\n");
  put(d, 'src/pages/home/home.css', '.home{}\n');
  put(d, 'src/pages/list/List.tsx', "import Header from '@/components/Header';\nimport debounce from 'lodash/debounce';\n");
  put(d, 'src/pages/detail/Detail.tsx', "const { Button } = require('@/components/Button');\n");
  put(d, 'src/components/Header.tsx', 'export const Header = () => null;\n');
  put(d, 'src/components/Button/index.tsx', 'export const Button = () => null;\n');
  put(d, 'src/components/debounce.ts', 'export default () => null;\n');
  put(d, 'src/styles/global.css', 'body{}\n');
  const task = join(d, 'specifications/t2');
  put(d, 'specifications/t2/ui-views.json', JSON.stringify({
    uiSource: ['src/**'],
    sharedUi: ['src/components/**', 'src/styles/**'],
    views: [
      { id: 'home', route: '/', source: 'claude-design', files: ['src/pages/home/**'], pairs: [pair('home-375', 375), pair('home-1280', 1280)] },
      { id: 'list', route: '/list', source: 'claude-design', files: ['src/pages/list/**'], pairs: [pair('list-375', 375), pair('list-768', 768)] },
      { id: 'detail', route: '/detail', source: 'claude-design', files: ['src/pages/detail/**'], pairs: [pair('detail-1280', 1280)] },
    ],
  }, null, 2));
  git('add', '.');
  git('commit', '-q', '-m', 'init');
  for (const v of ['home', 'list', 'detail']) assert.equal(run('record', task, v).status, 0);
  return { d, task };
}
const withThree = (fn) => () => { const r = threeViews(); try { fn(r); } finally { rmSync(r.d, { recursive: true, force: true }); } };

test('an own-file change names that view only; a PASS view whose files did not change is not listed', withThree(({ d, task }) => {
  put(d, 'src/pages/list/List.tsx', "import Header from '@/components/Header';\n// edited\n");
  assert.deepEqual(diff(task), { views: ['list'], components: [], files: ['src/pages/list/List.tsx'], unrecorded: [] });
  put(d, 'src/pages/home/home.css', '.home{color:red}\n');
  assert.deepEqual(diff(task).views, ['home', 'list']);
  assert.equal(run('record', task, 'home').status, 0);
  assert.deepEqual(diff(task).views, ['list'], 'home passed again and is recorded: not listed');
}));

test('a shared component imported by two of three views appears in those two, one check pair per width', withThree(({ d, task }) => {
  put(d, 'src/components/Header.tsx', 'export const Header = () => "x";\n');
  assert.deepEqual(diff(task), {
    views: [],
    components: [{
      file: 'src/components/Header.tsx',
      appearsIn: ['home', 'list'],
      check: [{ view: 'home', pair: 'home-375' }, { view: 'home', pair: 'home-1280' }, { view: 'list', pair: 'list-768' }],
    }],
    files: ['src/components/Header.tsx'],
    unrecorded: [],
  });
}));

test('global CSS no view imports appears in every view, one check pair per width', withThree(({ d, task }) => {
  put(d, 'src/styles/global.css', 'body{margin:0}\n');
  assert.deepEqual(diff(task).components, [{
    file: 'src/styles/global.css',
    appearsIn: ['home', 'list', 'detail'],
    check: [{ view: 'home', pair: 'home-375' }, { view: 'home', pair: 'home-1280' }, { view: 'list', pair: 'list-768' }],
  }]);
}));

test('an index file matches by its directory; a package import does not match a same-named file', withThree(({ d, task }) => {
  put(d, 'src/components/Button/index.tsx', 'export const Button = () => "b";\n');
  put(d, 'src/components/debounce.ts', 'export default () => 1;\n');
  assert.deepEqual(diff(task).components, [
    { file: 'src/components/Button/index.tsx', appearsIn: ['detail'], check: [{ view: 'detail', pair: 'detail-1280' }] },
    { file: 'src/components/debounce.ts', appearsIn: ['home', 'list', 'detail'], check: [{ view: 'home', pair: 'home-375' }, { view: 'home', pair: 'home-1280' }, { view: 'list', pair: 'list-768' }] },
  ]);
}));

test('a shared change for a view recorded after it is not that view\'s change', withThree(({ d, task }) => {
  put(d, 'src/components/Header.tsx', 'export const Header = () => "x";\n');
  assert.equal(run('record', task, 'home').status, 0);
  assert.deepEqual(diff(task).components, [{ file: 'src/components/Header.tsx', appearsIn: ['list'], check: [{ view: 'list', pair: 'list-375' }, { view: 'list', pair: 'list-768' }] }]);
}));

test('check is grouped by view in ui-views.json order', withThree(({ d, task }) => {
  put(d, 'src/styles/global.css', 'body{margin:0}\n');
  const views = diff(task).components[0].check.map((c) => c.view);
  assert.deepEqual(views, ['home', 'home', 'list']);
  assert.deepEqual([...new Set(views)], ['home', 'list'], 'each view appears in one run');
}));

test('a shared file a barrel re-exports appears in every view: the import chain is not followed', withThree(({ d, task }) => {
  put(d, 'src/components/index.ts', "export { Header } from './Header';\n");
  put(d, 'src/pages/detail/Detail.tsx', "import { Header } from '@/components';\n");
  for (const v of ['home', 'list', 'detail']) assert.equal(run('record', task, v).status, 0);
  put(d, 'src/components/Header.tsx', 'export const Header = () => "x";\n');
  assert.deepEqual(diff(task).components.map((c) => [c.file, c.appearsIn]), [['src/components/Header.tsx', ['home', 'list', 'detail']]]);
}));

test('a scoped package import does not match a same-named local file; a project alias does', withThree(({ d, task }) => {
  put(d, 'src/components/Button.tsx', 'export const Button = () => null;\n');
  put(d, 'src/pages/home/Home.tsx', "import Button from '@mui/material/Button';\n");
  put(d, 'src/pages/list/List.tsx', "import { Button } from '~/components/Button';\n");
  for (const v of ['home', 'list', 'detail']) assert.equal(run('record', task, v).status, 0);
  put(d, 'src/components/Button.tsx', 'export const Button = () => "b";\n');
  assert.deepEqual(diff(task).components.map((c) => [c.file, c.appearsIn]), [['src/components/Button.tsx', ['list', 'detail']]], 'detail requires @/components/Button; home only imports MUI');
}));

test('a file in both sharedUi and a view\'s own files is a component, not that view\'s re-check', withThree(({ d, task }) => {
  const config = JSON.parse(readFileSync(join(task, 'ui-views.json'), 'utf8'));
  config.views[0].files.push('src/components/Header.tsx');
  writeFileSync(join(task, 'ui-views.json'), JSON.stringify(config));
  for (const v of ['home', 'list', 'detail']) assert.equal(run('record', task, v).status, 0);
  put(d, 'src/components/Header.tsx', 'export const Header = () => "x";\n');
  const r = diff(task);
  assert.deepEqual(r.views, []);
  assert.deepEqual(r.components.map((c) => [c.file, c.appearsIn]), [['src/components/Header.tsx', ['home', 'list']]]);
}));

test('a test or story file never counts as an importer', withThree(({ d, task }) => {
  put(d, 'src/components/Header.test.tsx', "import { Header } from './Header';\n");
  put(d, 'src/components/Header.stories.tsx', "import { Header } from './Header';\n");
  for (const v of ['home', 'list', 'detail']) assert.equal(run('record', task, v).status, 0);
  put(d, 'src/components/Header.tsx', 'export const Header = () => "x";\n');
  assert.deepEqual(diff(task).components.map((c) => [c.file, c.appearsIn]), [['src/components/Header.tsx', ['home', 'list']]]);
}));

test('check pairs come from the views that import the file directly, even when a barrel widens appearsIn', withThree(({ d, task }) => {
  put(d, 'src/components/index.ts', "export { Header } from './Header';\n");
  put(d, 'src/pages/detail/Detail.tsx', "import { Header } from '@/components';\n");
  for (const v of ['home', 'list', 'detail']) assert.equal(run('record', task, v).status, 0);
  put(d, 'src/components/Header.tsx', 'export const Header = () => "x";\n');
  const [c] = diff(task).components;
  assert.deepEqual(c.appearsIn, ['home', 'list', 'detail']);
  assert.ok(c.check.every((x) => ['home', 'list'].includes(x.view)), JSON.stringify(c.check));
}));
