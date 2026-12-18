import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const script = join(dirname(fileURLToPath(import.meta.url)), '..', 'check-visual-report.mjs');

// A PNG signature plus an IHDR chunk is all the checker reads.
export function pngHeader(w, h) {
  const b = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0);
  b.writeUInt32BE(13, 8);
  b.write('IHDR', 12, 'latin1');
  b.writeUInt32BE(w, 16);
  b.writeUInt32BE(h, 20);
  return b;
}

const dir = mkdtempSync(join(tmpdir(), 'check-visual-'));
after(() => rmSync(dir, { recursive: true, force: true }));
writeFileSync(join(dir, 'expected.png'), pngHeader(375, 800));
writeFileSync(join(dir, 'actual.png'), pngHeader(375, 812));
writeFileSync(join(dir, 'not-a-png.png'), 'hello');

const inScope = { region: [10, 20, 100, 40], category: 'Layout', description: 'The card is 8px too low.', scope: 'in-scope', severity: 'major' };
const minor = { region: [10, 70, 100, 20], category: 'Dimensions', description: 'The title is 1px taller.', scope: 'in-scope', severity: 'minor' };
const outOfScope = { region: [0, 0, 375, 56], category: 'Components', description: 'Header icon differs.', scope: 'out-of-scope', severity: 'critical', reason: 'Task 2 does not touch the header.' };

function visual(overrides = {}) {
  return {
    view: 'notes', pair: '375-light-en-default', verdict: 'FAIL',
    images: { expected: { w: 375, h: 800 }, actual: { w: 375, h: 812 } },
    findings: [inScope],
    ...overrides,
  };
}

function run(report, { expected = 'expected.png', actual = 'actual.png' } = {}) {
  const file = join(dir, 'visual.json');
  writeFileSync(file, typeof report === 'string' ? report : JSON.stringify(report));
  const r = spawnSync(process.execPath, [script, file, '--expected', join(dir, expected), '--actual', join(dir, actual)], { encoding: 'utf8' });
  return { code: r.status, out: r.stdout.trim() };
}

test('valid FAIL with an in-scope finding', () => {
  assert.deepEqual(run(visual()), { code: 0, out: 'OK' });
});

test('valid PASS with no findings, and PASS with only out-of-scope findings', () => {
  assert.equal(run(visual({ verdict: 'PASS', findings: [] })).code, 0);
  assert.equal(run(visual({ verdict: 'PASS', findings: [outOfScope] })).code, 0);
});

test('valid VERIFICATION NOT RUN', () => {
  assert.equal(run(visual({ verdict: 'VERIFICATION NOT RUN', findings: [] })).code, 0);
});

test('region outside the actual image', () => {
  for (const region of [[300, 20, 100, 40], [10, 800, 50, 50], [-1, 0, 10, 10]]) {
    const r = run(visual({ findings: [{ ...inScope, region }] }));
    assert.equal(r.code, 1, String(region));
    assert.match(r.out, /outside/);
  }
  assert.equal(run(visual({ findings: [{ ...inScope, region: [0, 0, 375, 812] }] })).code, 0);
});

test('region of the wrong shape or with no area', () => {
  for (const region of [[1, 2, 3], 'x', [0, 0, 0, 10], [0, 0, 10, '5']]) {
    assert.equal(run(visual({ findings: [{ ...inScope, region }] })).code, 1, JSON.stringify(region));
  }
});

test('FAIL without an in-scope critical or major finding', () => {
  for (const findings of [[], [outOfScope], [minor], [outOfScope, minor]]) {
    const r = run(visual({ findings }));
    assert.equal(r.code, 1, JSON.stringify(findings));
    assert.match(r.out, /FAIL but no in-scope finding is critical or major/);
  }
  assert.equal(run(visual({ findings: [{ ...inScope, severity: 'critical' }, minor] })).code, 0);
});

test('PASS with an in-scope critical or major finding; PASS may carry in-scope minor findings', () => {
  for (const severity of ['major', 'critical']) {
    const r = run(visual({ verdict: 'PASS', findings: [{ ...inScope, severity }] }));
    assert.equal(r.code, 1, severity);
    assert.match(r.out, /PASS but 1 in-scope finding\(s\) are critical or major/);
  }
  assert.deepEqual(run(visual({ verdict: 'PASS', findings: [minor, outOfScope] })), { code: 0, out: 'OK' });
});

test('every finding needs a severity of critical, major or minor', () => {
  for (const severity of [undefined, '', 'Major', 'high']) {
    const r = run(visual({ verdict: 'PASS', findings: [{ ...outOfScope, severity }] }));
    assert.equal(r.code, 1, String(severity));
    assert.match(r.out, /finding 1: severity ".*" is not one of critical, major, minor/);
  }
});

test('out-of-scope without a reason', () => {
  for (const reason of [undefined, '', '   ']) {
    const r = run(visual({ verdict: 'PASS', findings: [{ ...outOfScope, reason }] }));
    assert.equal(r.code, 1, String(reason));
    assert.match(r.out, /out-of-scope finding needs a "reason"/);
  }
});

test('unknown verdict, category and scope', () => {
  assert.match(run(visual({ verdict: 'MAYBE' })).out, /not one of PASS, FAIL, VERIFICATION NOT RUN/);
  assert.match(run(visual({ findings: [{ ...inScope, category: 'Mood' }] })).out, /category "Mood"/);
  assert.match(run(visual({ findings: [{ ...inScope, scope: 'sort-of' }] })).out, /scope "sort-of"/);
});

test('missing description, view and pair', () => {
  assert.match(run(visual({ findings: [{ ...inScope, description: '' }] })).out, /"description"/);
  const r = run(visual({ view: '', pair: undefined }));
  assert.match(r.out, /"view"/);
  assert.match(r.out, /"pair"/);
});

test('recorded image sizes must equal the real PNG sizes', () => {
  const r = run(visual({ images: { expected: { w: 375, h: 800 }, actual: { w: 375, h: 900 } } }));
  assert.equal(r.code, 1);
  assert.match(r.out, /"images.actual" says 375x900 but the PNG is 375x812/);
  assert.match(run(visual({ images: undefined })).out, /"images"/);
});

test('an image that is not a PNG', () => {
  const r = run(visual(), { actual: 'not-a-png.png' });
  assert.equal(r.code, 1);
  assert.match(r.out, /actual image is not a readable PNG/);
});

test('every problem is listed, not only the first', () => {
  const r = run(visual({ verdict: 'FAIL', findings: [{ ...outOfScope, reason: '' }] }));
  assert.equal(r.out.split('\n').length, 2);
});

test('not JSON, and unreadable file', () => {
  assert.equal(run('{ nope').code, 1);
  const r = spawnSync(process.execPath, [script, '/nonexistent/visual.json', '--expected', join(dir, 'expected.png'), '--actual', join(dir, 'actual.png')], { encoding: 'utf8' });
  assert.equal(r.status, 1);
});

test('missing arguments', () => {
  assert.equal(spawnSync(process.execPath, [script, join(dir, 'visual.json')], { encoding: 'utf8' }).status, 2);
});
