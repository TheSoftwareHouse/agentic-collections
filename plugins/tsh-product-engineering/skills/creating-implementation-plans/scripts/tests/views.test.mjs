import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(HERE, '..', 'views.mjs');
const ROOT = join(HERE, '..', 'fixtures', 'views');
const VALID = join(ROOT, 'ui-views.json');
const made = [];
process.on('exit', () => made.forEach((d) => rmSync(d, { recursive: true, force: true })));

// Writes a mutated copy of the valid fixture to a temporary file and checks it against the fixture project.
function check(mutate) {
  const doc = JSON.parse(readFileSync(VALID, 'utf8'));
  mutate(doc);
  const dir = mkdtempSync(join(tmpdir(), 'views-'));
  made.push(dir);
  const file = join(dir, 'ui-views.json');
  writeFileSync(file, JSON.stringify(doc));
  return spawnSync(process.execPath, [SCRIPT, 'check', file, '--root', ROOT], { encoding: 'utf8' });
}

function failsWith(r, pattern) {
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, pattern);
}

test('the valid file passes with a one-line summary', () => {
  const r = spawnSync(process.execPath, [SCRIPT, 'check', VALID, '--root', ROOT], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(r.stdout.trim(), 'OK: 1 view(s), 2 pair(s)');
});

test('a duplicate view id is reported with its path', () => {
  failsWith(check((d) => d.views.push(structuredClone(d.views[0]))), /\$\.views\[1\]\.id: duplicate view id "notes"/);
});

test('a duplicate pair id inside one view is reported', () => {
  failsWith(check((d) => { d.views[0].pairs[1].id = d.views[0].pairs[0].id; }), /\$\.views\[0\]\.pairs\[1\]\.id: duplicate pair id/);
});

test('the same pair id in two views is allowed', () => {
  const r = check((d) => { const v = structuredClone(d.views[0]); v.id = 'archive'; d.views.push(v); });
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test('a glob matching nothing is reported in uiSource, sharedUi and a view', () => {
  failsWith(check((d) => { d.uiSource.push('nowhere/**/*.tsx'); }), /\$\.uiSource\[2\].*matches no file/);
  failsWith(check((d) => { d.sharedUi = ['nowhere/*.css']; }), /\$\.sharedUi\[0\].*matches no file/);
  failsWith(check((d) => { d.views[0].files = ['src/ui/Missing.tsx']; }), /\$\.views\[0\]\.files\[0\].*matches no file/);
});

test('a pair without a design is reported', () => {
  failsWith(check((d) => { d.views[0].pairs[0].design = ''; }), /\$\.views\[0\]\.pairs\[0\]\.design/);
  failsWith(check((d) => { delete d.views[0].pairs[1].design; }), /\$\.views\[0\]\.pairs\[1\]\.design/);
});

test('field values outside the contract are reported', () => {
  const r = check((d) => {
    d.views[0].id = 'Not_Kebab';
    d.views[0].source = 'sketch';
    d.views[0].pairs[0].viewport = 37.5;
    d.views[0].pairs[1].viewport = 0;
    d.views[0].pairs[1].theme = 'sepia';
    d.views[0].pairs[1].signIn = 'no';
  });
  failsWith(r, /views\[0\]\.id/);
  assert.match(r.stdout, /views\[0\]\.source/);
  assert.match(r.stdout, /pairs\[0\]\.viewport/);
  assert.match(r.stdout, /pairs\[1\]\.viewport/);
  assert.match(r.stdout, /pairs\[1\]\.theme/);
  assert.match(r.stdout, /pairs\[1\]\.signIn/);
});

test('a missing required field is reported', () => {
  failsWith(check((d) => { delete d.uiSource; delete d.views[0].route; }), /\$\.uiSource/);
  failsWith(check((d) => { delete d.views[0].route; }), /\$\.views\[0\]\.route/);
  failsWith(check((d) => { delete d.views; }), /\$\.views: must be an array/);
});

test('a file that is not JSON fails with a problem line, not a crash', () => {
  const dir = mkdtempSync(join(tmpdir(), 'views-'));
  made.push(dir);
  const file = join(dir, 'ui-views.json');
  writeFileSync(file, '{ nope');
  const r = spawnSync(process.execPath, [SCRIPT, 'check', file, '--root', ROOT], { encoding: 'utf8' });
  failsWith(r, /cannot read/);
});
