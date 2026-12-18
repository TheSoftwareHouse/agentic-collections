import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const script = join(dirname(fileURLToPath(import.meta.url)), '..', 'check-report.mjs');

function report({ verdict = 'PASS', drop = [], fixes = '- Set the card padding to 24px.', clarification = '- NONE', heading } = {}) {
  const sections = {
    Component: 'Order summary card\n\n**Confidence:** HIGH',
    Sources: '- Design source: example link\n- Verified page URL: http://localhost:3000/cart',
    'Artifact Directory': '- Path: specifications/t/ui-verification/iteration-1/',
    'Artifact Status': '| Artifact | Status | Path or blocker |\n| --- | --- | --- |\n| actual.png | present | iteration-1/actual.png |',
    Differences: '| Property | Expected | Actual | Severity |\n| --- | --- | --- | --- |\n| NONE | N/A | N/A | N/A |',
    'Clarification Needed': clarification,
    'Blocker Resolution': '- Blocker Type: none\n- Blocking Step: NONE\n- Next Required Action: none',
    'Recommended Fixes': fixes,
  };
  const body = Object.entries(sections)
    .filter(([name]) => !drop.includes(name))
    .map(([name, content]) => `### ${name}\n\n${content}\n`)
    .join('\n');
  return `${heading ?? `## Verification Result: ${verdict}`}\n\n${body}`;
}

const dir = mkdtempSync(join(tmpdir(), 'check-report-'));
after(() => rmSync(dir, { recursive: true, force: true }));

function run(text) {
  const file = join(dir, 'numeric-design-review.md');
  writeFileSync(file, text);
  const r = spawnSync(process.execPath, [script, file], { encoding: 'utf8' });
  return { code: r.status, out: r.stdout.trim() };
}

test('valid PASS report', () => {
  const r = run(report({ verdict: 'PASS', fixes: '- NONE' }));
  assert.deepEqual(r, { code: 0, out: 'OK' });
});

test('valid FAIL report with fixes', () => {
  assert.equal(run(report({ verdict: 'FAIL' })).code, 0);
});

test('valid VERIFICATION NOT RUN report', () => {
  const r = run(report({ verdict: 'VERIFICATION NOT RUN', fixes: '- NONE' }));
  assert.deepEqual(r, { code: 0, out: 'OK' });
});

test('missing verdict heading', () => {
  const r = run(report({ heading: '# Report' }));
  assert.equal(r.code, 1);
  assert.match(r.out, /missing the literal heading/);
});

test('verdict not in the vocabulary', () => {
  const r = run(report({ verdict: 'ACCEPTED DEVIATION' }));
  assert.equal(r.code, 1);
  assert.match(r.out, /not one of PASS, FAIL, VERIFICATION NOT RUN/);
});

test('verdict heading at the wrong level or with brackets', () => {
  assert.equal(run(report({ heading: '### Verification Result: PASS' })).code, 1);
  assert.equal(run(report({ heading: '## Verification Result: [PASS]' })).code, 1);
});

for (const name of ['Component', 'Artifact Directory', 'Artifact Status', 'Blocker Resolution', 'Recommended Fixes']) {
  test(`missing section ${name}`, () => {
    const r = run(report({ drop: [name] }));
    assert.equal(r.code, 1);
    assert.match(r.out, new RegExp(`missing required section "### ${name}"`));
  });
}

test('every problem is listed, not only the first', () => {
  const r = run(report({ drop: ['Component', 'Blocker Resolution'], heading: '# Report' }));
  assert.equal(r.code, 1);
  assert.equal(r.out.split('\n').length, 3);
});

test('empty required section', () => {
  const r = run(report({ fixes: '' }));
  assert.equal(r.code, 1);
  assert.match(r.out, /"### Recommended Fixes" is empty/);
});

test('FAIL with NONE as fixes', () => {
  for (const fixes of ['- NONE', 'NONE', '- `NONE`']) {
    const r = run(report({ verdict: 'FAIL', fixes }));
    assert.equal(r.code, 1, fixes);
    assert.match(r.out, /verdict is FAIL but "Recommended Fixes" is empty, NONE or only placeholders/);
  }
});

test('FAIL whose Recommended Fixes holds only placeholders', () => {
  const table = (cell) => `| Fix | Severity |\n| --- | --- |\n| ${cell} | ${cell} |`;
  for (const fixes of ['N/A', '_None_', 'None', 'No fixes needed', '- NONE - nothing to change', table('N/A'), table('_None_'), table('NONE')]) {
    const r = run(report({ verdict: 'FAIL', fixes }));
    assert.equal(r.code, 1, fixes);
    assert.match(r.out, /empty, NONE or only placeholders/);
  }
  assert.equal(run(report({ verdict: 'FAIL', fixes: `${'| Fix | Severity |\n| --- | --- |\n'}| Set padding to 24px | HIGH |` })).code, 0);
  assert.equal(run(report({ verdict: 'FAIL', fixes: '- None of the tokens match; set the card padding to 24px.' })).code, 0);
});

test('FAIL with no fixes is accepted when Clarification Needed holds a real item', () => {
  const ask = '- Is the delivery fee a flat amount or per item? The design does not say.';
  for (const fixes of ['- NONE', 'N/A']) {
    assert.equal(run(report({ verdict: 'FAIL', fixes, clarification: ask })).code, 0, fixes);
  }
  const deeper = report({ verdict: 'FAIL', fixes: '- NONE', clarification: ask }).replace('### Clarification Needed', '#### Clarification Needed');
  assert.equal(run(deeper).code, 0);
  const top = report({ verdict: 'FAIL', fixes: '- NONE', clarification: ask }).replace('### Clarification Needed', '## Clarification Needed');
  assert.equal(run(top).code, 0);
});

test('FAIL with no fixes is still rejected when Clarification Needed holds nothing real', () => {
  for (const clarification of ['- NONE', 'N/A', '_None_', '']) {
    const r = run(report({ verdict: 'FAIL', fixes: '- NONE', clarification }));
    assert.equal(r.code, 1, clarification);
    assert.match(r.out, /empty, NONE or only placeholders, and "Clarification Needed" holds no item: treat it as VERIFICATION NOT RUN/);
  }
});

test('duplicated verdict heading', () => {
  const r = run(`${report()}\n## Verification Result: FAIL\n`);
  assert.equal(r.code, 1);
  assert.match(r.out, /appears 2 times/);
});

test('unreadable file', () => {
  const r = spawnSync(process.execPath, [script, '/nonexistent/numeric-design-review.md'], { encoding: 'utf8' });
  assert.equal(r.status, 2);
});
