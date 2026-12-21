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

const inScope = { region: [10, 20, 100, 40], category: 'Layout', description: 'The card is 8px too low.', scope: 'in-scope', severity: 'major' };
const minor = { region: [10, 70, 100, 20], category: 'Dimensions', description: 'The title is 1px taller.', scope: 'in-scope', severity: 'minor' };
const outOfScope = { region: [0, 0, 375, 56], category: 'Components', description: 'Header icon differs.', scope: 'out-of-scope', severity: 'major', reason: 'Task 2 does not touch the header.' };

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
  assert.match(bad.verdict.visual.problems.join(), /no in-scope finding is critical or major/);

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
  assert.match(text, /^Iterations judged: 3 \(1, 2, 10\)$/m, 'distinct iteration numbers with a PASS or FAIL; c-1280 is not run, d-1280 has no verdict');
  assert.match(text, /\| Pair \| Iteration \| Verdict \| Numeric judge \| Visual judge \| Open Critical\/Major \|/);
  assert.match(text, /\| a-375 \| 1 \| FAIL \| FAIL \| FAIL \| 2 \|/);
  assert.match(text, /\| a-375 \| 2 \| PASS \| PASS \| PASS \| 0 \|/);
  assert.match(text, /\| b-768 \| 10 \| FAIL \| FAIL \| FAIL \| 2 \|/);
  assert.match(text, /\| c-1280 \| 1 \| VERIFICATION NOT RUN \| VERIFICATION NOT RUN \| PASS \| - \|/);
  assert.match(text, /\| d-1280 \| 1 \| no verdict\.json \| - \| - \| - \|/);

  const progress = text.split('## Progress per pair (last iteration against the previous one)')[1].split('## Open')[0];
  assert.match(progress, /- a-375: PASS \(iteration 2: 0 open Critical\/Major\)/);
  assert.match(progress, /^\n\nIterations compared: 1 and later\.\n/);
  assert.match(progress, /- b-768: NO PROGRESS \(iteration 10: 2 open Critical\/Major; iteration 1: 0\)/, 'with no --since the whole history is one run');
  assert.match(progress, /- c-1280: UNKNOWN \(iteration 1: - open Critical\/Major, VERIFICATION NOT RUN; no count to compare\)/);
  assert.match(progress, /- d-1280: UNKNOWN /);
  assert.ok(text.indexOf('| b-768 | 1 |') < text.indexOf('| b-768 | 10 |'), 'iterations sorted numerically');

  const openSection = text.split('## Out-of-scope findings')[0].split('## Open in-scope differences (last iteration)')[1];
  assert.match(openSection, /b-768 \(iteration 10\), visual, Major, Layout at \[10,20,100,40\]: Title \\\| weight is wrong\./);
  assert.match(openSection, /b-768 \(iteration 10\), numeric, Major: Card padding: expected 24px, actual 16px/);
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
  assert.match(text, /## Minor differences — fix in one batch or accept\n\nNone\./);
  assert.match(text, /## Out-of-scope findings\n\nNone\./);
});

test('--summary lists in-scope Minor differences in their own section, not as open differences', () => {
  merge(iteration('minor', 'p', 1, 'pass-minor', visual('PASS', [minor, outOfScope])));
  summary('minor', writeViews([figmaView('minor', ['p'])]));
  const text = readFileSync(join(root, 'minor.summary.md'), 'utf8');
  assert.match(text, /last iteration of every pair: PASS/);
  assert.match(text, /\| p \| 1 \| PASS \| PASS \| PASS \| 0 \|/);
  assert.match(text, /## Open in-scope differences \(last iteration\)\n\nNone\./);
  const minorSection = text.split('## Minor differences — fix in one batch or accept')[1].split('## Out-of-scope')[0];
  assert.match(minorSection, /- p \(iteration 1\), numeric: Title line height: expected 24px, actual 25px/);
  assert.match(minorSection, /- p \(iteration 1\), visual, Dimensions at \[10,70,100,20\]: The title is 1px taller\./);
  assert.match(text.split('## Out-of-scope findings')[1], /Header icon differs/);
});

test('--summary states per pair whether the last iteration lowered the open Critical/Major count', () => {
  const second = { ...inScope, region: [10, 100, 100, 40], description: 'The button is the wrong colour.', severity: 'critical' };
  // better: 1 numeric + 2 visual = 3, then 1 numeric + 1 visual = 2.
  merge(iteration('loop', 'better', 1, 'fail', visual('FAIL', [inScope, second])));
  merge(iteration('loop', 'better', 2, 'fail', visual('FAIL', [inScope, minor])));
  // stuck: 2, then a capture that did not run, then 2 again: compared with iteration 1.
  merge(iteration('loop', 'stuck', 1, 'fail', visual('FAIL', [inScope])));
  merge(iteration('loop', 'stuck', 2, 'not-run', visual('FAIL', [inScope])));
  merge(iteration('loop', 'stuck', 3, 'fail', visual('FAIL', [second])));
  merge(iteration('loop', 'first', 1, 'fail', visual('FAIL', [inScope])));
  summary('loop', writeViews([figmaView('loop', ['better', 'stuck', 'first'])]));
  const text = readFileSync(join(root, 'loop.summary.md'), 'utf8');
  assert.match(text, /\| better \| 1 \| FAIL \| FAIL \| FAIL \| 3 \|/);
  assert.match(text, /\| better \| 2 \| FAIL \| FAIL \| FAIL \| 2 \|/);
  assert.match(text, /- better: PROGRESS \(iteration 2: 2 open Critical\/Major; iteration 1: 3\)/);
  assert.match(text, /- stuck: NO PROGRESS \(iteration 3: 2 open Critical\/Major; iteration 1: 2\)/);
  assert.match(text, /- first: FIRST ITERATION \(iteration 1: 2 open Critical\/Major\)/);
  const openSection = text.split('## Open in-scope differences (last iteration)')[1].split('## Minor')[0];
  assert.match(openSection, /stuck \(iteration 3\), visual, Critical, Layout at \[10,100,100,40\]: The button is the wrong colour\./);
  assert.doesNotMatch(openSection, /1px taller/, 'a Minor finding is not open');
  assert.match(text.split('## Minor differences — fix in one batch or accept')[1], /better \(iteration 2\), visual, Dimensions/);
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
  assert.match(text, /\| mobile \| 1 \| PASS \| PASS \| PASS \| 0 \|/);
  assert.match(text, /last iteration of every pair: PASS/);
});

test('--summary lists a pair with no iteration and keeps the view from PASS', () => {
  merge(iteration('partial', 'done', 1, 'pass', visual('PASS')));
  assert.equal(summary('partial', writeViews([figmaView('partial', ['done', 'todo'])])).status, 0);
  const text = readFileSync(join(root, 'partial.summary.md'), 'utf8');
  assert.match(text, /\| todo \| - \| no iteration \| - \| - \| - \|/);
  assert.match(text, /- todo: NO ITERATION/);
  assert.match(text, /last iteration of every pair: INCOMPLETE/);
  assert.match(text, /- todo: no iteration-<N>\/ in /);
});

test('--since starts a fresh comparison: a re-check or a Continue reads FIRST ITERATION, not NO PROGRESS', () => {
  // Run 1: iteration 1 passes. A later re-check (run 2) starts at iteration 2 and fails.
  merge(iteration('since', 'recheck', 1, 'pass', visual('PASS')));
  merge(iteration('since', 'recheck', 2, 'fail', visual('FAIL', [inScope])));
  // Run 1 ended with no progress at 2 and 2; Continue (run 2) starts at iteration 3, still 2.
  merge(iteration('since', 'cont', 1, 'fail', visual('FAIL', [inScope])));
  merge(iteration('since', 'cont', 2, 'fail', visual('FAIL', [inScope])));
  merge(iteration('since', 'cont', 3, 'fail', visual('FAIL', [inScope])));
  // Not part of this run at all.
  merge(iteration('since', 'other', 1, 'pass', visual('PASS')));
  const views = writeViews([figmaView('since', ['recheck', 'cont', 'other'])]);
  const read = () => readFileSync(join(root, 'since.summary.md'), 'utf8');

  summary('since', views);
  assert.match(read(), /- recheck: NO PROGRESS \(iteration 2: 2 open Critical\/Major; iteration 1: 0\)/);

  assert.equal(summary('since', views, '--since', '2').status, 0);
  assert.match(read(), /Iterations compared: 2 and later\./);
  assert.match(read(), /- recheck: FIRST ITERATION \(iteration 2: 2 open Critical\/Major\)/);
  assert.match(read(), /- cont: NO PROGRESS \(iteration 3: 2 open Critical\/Major; iteration 2: 2\)/);
  assert.match(read(), /- other: NOT CHECKED SINCE 2 \(last: iteration 1, PASS\)/);

  summary('since', views, '--since', '3');
  assert.match(read(), /- cont: FIRST ITERATION \(iteration 3: 2 open Critical\/Major\)/);
  assert.match(read(), /\| cont \| 1 \| FAIL \| FAIL \| FAIL \| 2 \|/, 'the table keeps the whole history');

  merge(iteration('since', 'recheck', 3, 'fail', visual('PASS', [minor, outOfScope])));
  summary('since', views, '--since', '2');
  assert.match(read(), /- recheck: PROGRESS \(iteration 3: 1 open Critical\/Major; iteration 2: 2\)/);

  for (const bad of ['0', 'x', '1.5']) assert.equal(summary('since', views, '--since', bad).status, 2, bad);
});
