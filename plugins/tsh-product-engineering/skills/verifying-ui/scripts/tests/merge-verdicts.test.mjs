import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const script = join(here, '..', 'merge-verdicts.mjs');
const fixtures = join(here, '..', 'fixtures');

function pngHeader(w, h) {
  const b = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0);
  b.writeUInt32BE(13, 8);
  b.write('IHDR', 12, 'latin1');
  b.writeUInt32BE(w, 16);
  b.writeUInt32BE(h, 20);
  return b;
}

const root = mkdtempSync(join(tmpdir(), 'merge-verdicts-'));
after(() => rmSync(root, { recursive: true, force: true }));

const inScope = { region: [10, 20, 100, 40], category: 'Layout', description: 'The card is 8px too low.', scope: 'in-scope' };
const outOfScope = { region: [0, 0, 375, 56], category: 'Components', description: 'Header icon differs.', scope: 'out-of-scope', reason: 'Task 2 does not touch the header.' };

function visual(verdict, findings = []) {
  return { view: 'notes', pair: 'p', verdict, images: { expected: { w: 375, h: 800 }, actual: { w: 375, h: 812 } }, findings };
}

// Builds the Figma pair directory <root>/<view>-<pair>/iteration-<n>/ (flat, as check-pairs.mjs
// resolves it) with the numeric report fixture and visual.json.
function iteration(viewName, pair, n, numericFixture, visualJson) {
  const pairDir = join(root, `${viewName}-${pair}`);
  const it = join(pairDir, `iteration-${n}`);
  mkdirSync(it, { recursive: true });
  writeFileSync(join(pairDir, 'figma-expected.png'), pngHeader(375, 800));
  writeFileSync(join(it, 'actual.png'), pngHeader(375, 812));
  if (numericFixture) copyFileSync(join(fixtures, `numeric-${numericFixture}.md`), join(it, 'numeric-design-review.md'));
  if (visualJson) writeFileSync(join(it, 'visual.json'), JSON.stringify(visualJson));
  return it;
}

function merge(it) {
  const r = spawnSync(process.execPath, [script, it], { encoding: 'utf8' });
  return { code: r.status, out: r.stdout.trim(), verdict: JSON.parse(readFileSync(join(it, 'verdict.json'), 'utf8')) };
}

let seq = 0;
const outcomes = [
  ['pass', visual('PASS'), 'PASS'],
  ['pass', visual('PASS', [outOfScope]), 'PASS'],
  ['pass', visual('FAIL', [inScope]), 'FAIL'],
  ['fail', visual('PASS'), 'FAIL'],
  ['fail', visual('FAIL', [inScope]), 'FAIL'],
  ['not-run', visual('PASS'), 'VERIFICATION NOT RUN'],
  ['not-run', visual('FAIL', [inScope]), 'VERIFICATION NOT RUN'],
  ['pass', visual('VERIFICATION NOT RUN'), 'VERIFICATION NOT RUN'],
  ['fail', visual('VERIFICATION NOT RUN'), 'VERIFICATION NOT RUN'],
  ['not-run', visual('VERIFICATION NOT RUN'), 'VERIFICATION NOT RUN'],
];
for (const [numeric, vis, expected] of outcomes) {
  test(`numeric ${numeric} + visual ${vis.verdict} (${vis.findings.length} findings) -> ${expected}`, () => {
    seq += 1;
    const r = merge(iteration(`outcome-${seq}`, 'p', 1, numeric, vis));
    assert.equal(r.code, 0);
    assert.equal(r.verdict.verdict, expected);
    assert.equal(r.verdict.numeric.verdict, numeric === 'pass' ? 'PASS' : numeric === 'fail' ? 'FAIL' : 'VERIFICATION NOT RUN');
    assert.equal(r.verdict.visual.verdict, vis.verdict);
    assert.ok(r.verdict.reason.length > 0);
    assert.ok(r.out.startsWith(expected));
  });
}

test('a missing or invalid input counts as VERIFICATION NOT RUN for that judge, with the problems', () => {
  const noVisual = merge(iteration('missing', 'a', 1, 'pass', null));
  assert.equal(noVisual.verdict.verdict, 'VERIFICATION NOT RUN');
  assert.match(noVisual.verdict.visual.problems[0], /visual\.json does not exist/);

  const noReport = merge(iteration('missing', 'b', 1, null, visual('PASS')));
  assert.equal(noReport.verdict.verdict, 'VERIFICATION NOT RUN');
  assert.match(noReport.verdict.numeric.problems[0], /numeric-design-review\.md does not exist/);

  // visual.json that claims FAIL with no in-scope finding fails its own check.
  const bad = merge(iteration('missing', 'c', 1, 'fail', visual('FAIL', [outOfScope])));
  assert.equal(bad.verdict.verdict, 'VERIFICATION NOT RUN');
  assert.match(bad.verdict.visual.problems.join(), /no finding is in-scope/);

  // visual.json with a region outside the real image.
  const outside = merge(iteration('missing', 'd', 1, 'pass', visual('FAIL', [{ ...inScope, region: [0, 0, 400, 10] }])));
  assert.match(outside.verdict.visual.problems.join(), /outside/);
});

test('--expected overrides the discovered expected image; a Claude Design expected/ folder is found', () => {
  const it = iteration('expected', 'p', 1, 'pass', visual('PASS'));
  const pairDir = dirname(it);
  rmSync(join(pairDir, 'figma-expected.png'));
  assert.match(merge(it).verdict.visual.problems.join(), /expected image/);

  mkdirSync(join(pairDir, 'expected'));
  writeFileSync(join(pairDir, 'expected', 'expected.png'), pngHeader(375, 800));
  assert.equal(merge(it).verdict.verdict, 'PASS');

  rmSync(join(pairDir, 'expected'), { recursive: true });
  writeFileSync(join(root, 'elsewhere.png'), pngHeader(375, 800));
  const r = spawnSync(process.execPath, [script, it, '--expected', join(root, 'elsewhere.png')], { encoding: 'utf8' });
  assert.equal(r.status, 0);
  assert.match(r.stdout, /^PASS/);
});

test('usage errors exit 2', () => {
  assert.equal(spawnSync(process.execPath, [script], { encoding: 'utf8' }).status, 2);
  assert.equal(spawnSync(process.execPath, [script, join(root, 'nope')], { encoding: 'utf8' }).status, 2);
  assert.equal(spawnSync(process.execPath, [script, '--summary'], { encoding: 'utf8' }).status, 2);
  const views = writeViews([figmaView('empty-view', ['p'])]);
  assert.equal(summary('empty-view', views).status, 2, 'no pair has an iteration');
  assert.equal(summary('missing', views).status, 2, 'unknown view');
  assert.equal(spawnSync(process.execPath, [script, '--summary', 'empty-view', '--views', views], { encoding: 'utf8' }).status, 2, 'no --root');
});

test('--summary with a root that does not exist yet says no pair has an iteration, not the usage line', () => {
  const views = writeViews([figmaView('first-capture', ['p'])]);
  const r = spawnSync(process.execPath, [script, '--summary', 'first-capture', '--views', views, '--root', join(root, 'not-yet')], { encoding: 'utf8' });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /no pair of view "first-capture" has an iteration-<N>\/ under .*not-yet \(it does not exist yet\)/);
  assert.doesNotMatch(r.stderr, /usage/);
});

const figmaView = (id, pairs) => ({ id, source: 'figma', pairs: pairs.map((p) => ({ id: p, viewport: 375, design: 'https://figma.example/n' })) });
function writeViews(views) {
  const file = join(root, `ui-views-${views.map((v) => v.id).join('-')}.json`);
  writeFileSync(file, JSON.stringify({ views }));
  return file;
}
const summary = (viewId, views, ...extra) => spawnSync(process.execPath, [script, '--summary', viewId, '--views', views, '--root', root, ...extra], { encoding: 'utf8' });

function buildView() {
  // pair a: iteration 1 fails, iteration 2 passes with an out-of-scope finding.
  merge(iteration('notes', 'a-375', 1, 'fail', visual('FAIL', [inScope])));
  merge(iteration('notes', 'a-375', 2, 'pass', visual('PASS', [outOfScope])));
  // pair b: iteration 1 and 10 (numeric order), the last fails on both judges.
  merge(iteration('notes', 'b-768', 1, 'pass', visual('PASS')));
  merge(iteration('notes', 'b-768', 10, 'fail', visual('FAIL', [{ ...inScope, description: 'Title | weight is wrong.' }])));
  // pair c: not run, and one iteration with no verdict.json.
  merge(iteration('notes', 'c-1280', 1, 'not-run', visual('PASS')));
  iteration('notes', 'd-1280', 1, 'pass', visual('PASS'));
  return writeViews([figmaView('notes', ['a-375', 'b-768', 'c-1280', 'd-1280'])]);
}

test('--summary writes <view>.summary.md from the iteration files', () => {
  const views = buildView();
  const r = summary('notes', views);
  assert.equal(r.status, 0);
  const out = join(root, 'notes.summary.md');
  assert.equal(r.stdout.trim(), out);
  const text = readFileSync(out, 'utf8');

  assert.match(text, /^# notes\n/);
  assert.match(text, /Verdict of the last iteration of every pair: FAIL/);
  assert.match(text, /\| a-375 \| 1 \| FAIL \| FAIL \| FAIL \|/);
  assert.match(text, /\| a-375 \| 2 \| PASS \| PASS \| PASS \|/);
  assert.match(text, /\| c-1280 \| 1 \| VERIFICATION NOT RUN \| VERIFICATION NOT RUN \| PASS \|/);
  assert.match(text, /\| d-1280 \| 1 \| no verdict\.json \| - \| - \|/);
  assert.ok(text.indexOf('| b-768 | 1 |') < text.indexOf('| b-768 | 10 |'), 'iterations sorted numerically');

  const openSection = text.split('## Out-of-scope findings')[0].split('## Open in-scope differences (last iteration)')[1];
  assert.match(openSection, /b-768 \(iteration 10\), visual, Layout at \[10,20,100,40\]: Title \\\| weight is wrong\./);
  assert.match(openSection, /b-768 \(iteration 10\), numeric: Set the card padding to 24px\./);
  assert.match(openSection, /c-1280 \(iteration 1\): numeric judge VERIFICATION NOT RUN/);
  assert.match(openSection, /d-1280 \(iteration 1\): no verdict\.json/);
  assert.doesNotMatch(openSection, /a-375/, 'pair a passed in its last iteration, so nothing is open');

  const outSection = text.split('## Out-of-scope findings')[1];
  assert.match(outSection, /a-375 \(iteration 2\), Components at \[0,0,375,56\]: Header icon differs\. \(reason: Task 2 does not touch the header\.\)/);
});

test('--summary is deterministic and honours --out', () => {
  const views = buildView();
  const out = join(root, 'custom.md');
  summary('notes', views);
  const first = readFileSync(join(root, 'notes.summary.md'), 'utf8');
  summary('notes', views, '--out', out);
  assert.equal(readFileSync(out, 'utf8'), first);
});

test('--summary of a view that fully passes has no open differences', () => {
  merge(iteration('clean', 'p', 1, 'pass', visual('PASS')));
  summary('clean', writeViews([figmaView('clean', ['p'])]));
  const text = readFileSync(join(root, 'clean.summary.md'), 'utf8');
  assert.match(text, /last iteration of every pair: PASS/);
  assert.match(text, /## Open in-scope differences \(last iteration\)\n\nNone\./);
  assert.match(text, /## Out-of-scope findings\n\nNone\./);
});

test('--summary finds a Claude Design pair in its board directory', () => {
  const board = join(root, 'Notes List');
  mkdirSync(join(board, 'expected'), { recursive: true });
  writeFileSync(join(board, 'expected', 'expected.png'), pngHeader(375, 800));
  const it = join(board, 'iteration-1');
  mkdirSync(it);
  writeFileSync(join(it, 'actual.png'), pngHeader(375, 812));
  copyFileSync(join(fixtures, 'numeric-pass.md'), join(it, 'numeric-design-review.md'));
  writeFileSync(join(it, 'visual.json'), JSON.stringify(visual('PASS')));
  merge(it);
  const views = writeViews([{ id: 'list', source: 'claude-design', pairs: [{ id: 'mobile', viewport: 375, design: 'boards/Notes List.dc.html' }] }]);
  assert.equal(summary('list', views).status, 0);
  const text = readFileSync(join(root, 'list.summary.md'), 'utf8');
  assert.match(text, /\| mobile \| 1 \| PASS \| PASS \| PASS \|/);
  assert.match(text, /last iteration of every pair: PASS/);
});

test('--summary lists a pair with no iteration and keeps the view from PASS', () => {
  merge(iteration('partial', 'done', 1, 'pass', visual('PASS')));
  assert.equal(summary('partial', writeViews([figmaView('partial', ['done', 'todo'])])).status, 0);
  const text = readFileSync(join(root, 'partial.summary.md'), 'utf8');
  assert.match(text, /\| todo \| - \| no iteration \| - \| - \|/);
  assert.match(text, /last iteration of every pair: INCOMPLETE/);
  assert.match(text, /- todo: no iteration-<N>\/ in /);
});
