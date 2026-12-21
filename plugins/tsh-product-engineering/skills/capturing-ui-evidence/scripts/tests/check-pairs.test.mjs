// check-pairs.mjs on a hand-written ui-verification folder.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { node, script, tmp } from './helpers.mjs';

// A PNG header (signature, IHDR) with the given size; enough for a size check.
function png(w, h) {
  const b = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b);
  b.writeUInt32BE(13, 8);
  b.write('IHDR', 12, 'latin1');
  b.writeUInt32BE(w, 16);
  b.writeUInt32BE(h, 20);
  return b;
}
const put = (file, data) => { mkdirSync(join(file, '..'), { recursive: true }); writeFileSync(file, data); };

const pair = (over) => ({ id: '375-light-en-default', viewport: 375, theme: 'light', locale: 'en', state: 'default', steps: 'open', signIn: false, design: 'Notes-375.dc.html', ...over });
function fixture(views) {
  const dir = tmp();
  const viewsFile = join(dir, 'ui-views.json');
  writeFileSync(viewsFile, JSON.stringify({ uiSource: ['src/**'], sharedUi: [], views }));
  const root = join(dir, 'ui-verification');
  return { root, viewsFile };
}
const run = (f, view = 'notes', it = '1') => node(script('check-pairs.mjs'), [view, '--views', f.viewsFile, '--root', f.root, '--iteration', it]);
const cd = (f, over) => fixture([{ id: 'notes', route: '/notes', source: 'claude-design', files: ['src/**'], pairs: [pair(over)] }]);

test('a valid Claude Design pair passes and prints both heights', () => {
  const f = cd();
  put(join(f.root, 'Notes-375', 'expected', 'expected.png'), png(375, 900));
  put(join(f.root, 'Notes-375', 'iteration-1', 'actual.png'), png(375, 1200));
  const r = run(f);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^OK 375-light-en-default: 375px, heights expected 900 actual 1200/);
});

test('a valid Figma pair is read from <view>-<pair-id>', () => {
  const f = fixture([{ id: 'notes', route: '/notes', source: 'figma', files: ['src/**'], pairs: [pair({ design: 'https://example.test/design?node-id=1-2' })] }]);
  put(join(f.root, 'notes-375-light-en-default', 'figma-expected.png'), png(375, 800));
  put(join(f.root, 'notes-375-light-en-default', 'iteration-2', 'actual.png'), png(375, 800));
  const r = run(f, 'notes', '2');
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^OK 375-light-en-default/);
});

test('a missing image fails and names the file', () => {
  const f = cd();
  put(join(f.root, 'Notes-375', 'expected', 'expected.png'), png(375, 900));
  const r = run(f);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /FAIL 375-light-en-default: actual image missing: .*iteration-1.actual\.png/);
});

test('a file that is not a PNG fails', () => {
  const f = cd();
  put(join(f.root, 'Notes-375', 'expected', 'expected.png'), png(375, 900));
  put(join(f.root, 'Notes-375', 'iteration-1', 'actual.png'), 'this is text, long enough to hold a header...');
  const r = run(f);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /actual image is not a PNG/);
});

test('a width that is not the viewport fails, on either side', () => {
  const f = cd();
  put(join(f.root, 'Notes-375', 'expected', 'expected.png'), png(390, 900));
  put(join(f.root, 'Notes-375', 'iteration-1', 'actual.png'), png(375, 900));
  const r = run(f);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /expected width 390 is not the viewport 375/);
  assert.doesNotMatch(r.stdout, /actual width/);
});

test('one bad pair fails the view, and every pair is reported', () => {
  const f = fixture([{ id: 'notes', route: '/notes', source: 'claude-design', files: ['src/**'], pairs: [pair(), pair({ id: '768-dark-en-default', viewport: 768, theme: 'dark', design: 'Notes-768' })] }]);
  put(join(f.root, 'Notes-375', 'expected', 'expected.png'), png(375, 900));
  put(join(f.root, 'Notes-375', 'iteration-1', 'actual.png'), png(375, 900));
  put(join(f.root, 'Notes-768-dark', 'expected', 'expected.png'), png(768, 900));
  const r = run(f);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /OK 375-light-en-default/);
  assert.match(r.stdout, /FAIL 768-dark-en-default/);
  assert.match(r.stderr, /1 of 2 pairs/);
});

test('--pairs checks only the named pairs, for a re-check of part of a view', () => {
  const f = fixture([{ id: 'notes', route: '/notes', source: 'claude-design', files: ['src/**'], pairs: [pair(), pair({ id: '768-dark-en-default', viewport: 768, theme: 'dark', design: 'Notes-768' })] }]);
  put(join(f.root, 'Notes-375', 'expected', 'expected.png'), png(375, 900));
  put(join(f.root, 'Notes-375', 'iteration-2', 'actual.png'), png(375, 900));
  put(join(f.root, 'Notes-768-dark', 'expected', 'expected.png'), png(768, 900));
  const args = ['notes', '--views', f.viewsFile, '--root', f.root, '--iteration', '2'];
  const r = node(script('check-pairs.mjs'), [...args, '--pairs', '375-light-en-default']);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /^OK 375-light-en-default/);
  assert.doesNotMatch(r.stdout, /768-dark-en-default/);
  const unknown = node(script('check-pairs.mjs'), [...args, '--pairs', '375-light-en-default,1024-x']);
  assert.equal(unknown.status, 1);
  assert.match(unknown.stderr, /no pair 1024-x in view "notes"/);
});

test('an unknown view and missing arguments are refused', () => {
  const f = cd();
  assert.equal(run(f, 'nope').status, 1);
  const r = node(script('check-pairs.mjs'), ['notes']);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /usage: node check-pairs\.mjs/);
});

test('an actual image wider than the viewport is a fact for the judges; a narrower one fails', () => {
  const f = cd();
  put(join(f.root, 'Notes-375', 'expected', 'expected.png'), png(375, 900));
  put(join(f.root, 'Notes-375', 'iteration-1', 'actual.png'), png(420, 900));
  const wide = run(f);
  assert.equal(wide.status, 0, wide.stdout);
  assert.match(wide.stdout, /^OK 375-light-en-default: 375px, heights expected 900 actual 900; actual is 420px wide: the page scrolls sideways/);
  put(join(f.root, 'Notes-375', 'iteration-1', 'actual.png'), png(360, 900));
  const narrow = run(f);
  assert.equal(narrow.status, 1);
  assert.match(narrow.stdout, /actual width 360 is not the viewport 375/);
});

test('a dark Claude Design pair has its own directory, <board>-dark', () => {
  const f = cd(undefined, { id: '375-dark-en-default', theme: 'dark' });
  put(join(f.root, 'Notes-375-dark', 'expected', 'expected.png'), png(375, 900));
  put(join(f.root, 'Notes-375-dark', 'iteration-1', 'actual.png'), png(375, 900));
  const r = run(f);
  assert.equal(r.status, 0, r.stdout);
  assert.match(r.stdout, /^OK 375-dark-en-default/);
});

test('the expected width message asks for a scale-1 export', () => {
  const f = fixture([{ id: 'notes', route: '/notes', source: 'figma', files: ['src/**'], pairs: [pair({ design: 'https://example.test/design?node-id=1-2' })] }]);
  put(join(f.root, 'notes-375-light-en-default', 'figma-expected.png'), png(750, 1600));
  put(join(f.root, 'notes-375-light-en-default', 'iteration-1', 'actual.png'), png(375, 800));
  const r = run(f);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /expected width 750 is not the viewport 375 \(export the Figma frame at scale 1\)/);
});

test('pair-dirs.mjs prints each pair with its directory and, for Claude Design, the board URL', () => {
  const f = fixture([{ id: 'notes', route: '/notes', source: 'claude-design', files: ['src/**'], pairs: [pair({ design: 'boards/Note Detail-375.dc.html' }), pair({ id: '375-dark-en-default', theme: 'dark', design: 'Note Detail-375.dc.html' })] }]);
  const r = node(script('pair-dirs.mjs'), ['notes', '--views', f.viewsFile, '--root', f.root, '--design-server', 'http://127.0.0.1:4000/']);
  assert.equal(r.status, 0, r.stderr);
  const [light, dark] = r.stdout.trim().split('\n').map((l) => JSON.parse(l));
  assert.equal(light.dir, join(f.root, 'Note Detail-375'));
  assert.equal(light.expected, join(f.root, 'Note Detail-375', 'expected', 'expected.png'));
  assert.equal(light.boardUrl, 'http://127.0.0.1:4000/project/Note%20Detail-375.dc.html');
  assert.equal(dark.dir, join(f.root, 'Note Detail-375-dark'));
  assert.equal(dark.theme, 'dark');
  assert.equal(node(script('pair-dirs.mjs'), ['notes', '--views', f.viewsFile, '--root', f.root]).status, 2, 'a Claude Design view needs --design-server');
});
