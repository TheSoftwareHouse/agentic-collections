import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SCRIPTS, el, inventory, node, script, tmp } from './helpers.mjs';

const check = (args) => node(script('check-evidence.mjs'), args);
const png = Buffer.from('89504e470d0a1a0a', 'hex');

function figmaDir(styles = { root: { label: 'root', rect: {} } }) {
  const d = tmp();
  writeFileSync(join(d, 'actual.png'), png);
  writeFileSync(join(d, 'computed-styles.json'), JSON.stringify(styles));
  writeFileSync(join(d, 'a11y-snapshot.yml'), '- heading "x"\n');
  return d;
}
function cdDirs() {
  const root = tmp();
  const it = join(root, 'iteration-1');
  const exp = join(root, 'expected');
  mkdirSync(it); mkdirSync(exp);
  const inv = JSON.stringify(inventory([el('heading:T')]));
  const old = new Date(Date.now() - 120000);
  for (const [d, files] of [[exp, { 'expected.png': png, 'inventory.json': inv, 'a11y-snapshot.yml': '- x', 'version.txt': 'v1\n' }], [it, { 'actual.png': png, 'inventory.json': inv, 'a11y-snapshot.yml': '- x', 'diff.json': '{}' }]]) {
    for (const [n, c] of Object.entries(files)) writeFileSync(join(d, n), c);
  }
  for (const n of ['expected.png', 'inventory.json', 'a11y-snapshot.yml', 'version.txt']) utimesSync(join(exp, n), old, old);
  return { it, exp };
}
const figma = (d) => check([d, '--source', 'figma']);
const cd = ({ it, exp }, version = 'v1') => check([it, '--source', 'claude-design', '--expected-dir', exp, ...(version ? ['--version', version] : [])]);

test('figma: a complete iteration passes', () => {
  const r = figma(figmaDir());
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout.trim(), 'OK');
});

test('figma: missing and empty files are listed together', () => {
  const d = figmaDir();
  rmSync(join(d, 'actual.png'));
  writeFileSync(join(d, 'a11y-snapshot.yml'), '');
  const r = figma(d);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /missing: .*actual\.png/);
  assert.match(r.stderr, /empty: .*a11y-snapshot\.yml/);
});

test('figma: computed-styles must be an object without null or error entries', () => {
  const d = figmaDir();
  writeFileSync(join(d, 'computed-styles.json'), JSON.stringify(JSON.stringify({ a: 1 })));
  assert.match(figma(d).stderr, /double-encoded/);
  writeFileSync(join(d, 'computed-styles.json'), '{not json');
  assert.match(figma(d).stderr, /does not parse/);
  const bad = figma(figmaDir({ ok: { label: 'ok' }, nul: null, err: { error: 'Element not found' } }));
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /"nul" is null/);
  assert.match(bad.stderr, /"err" carries an error: Element not found/);
});

test('claude-design: a complete iteration passes', () => {
  const r = cd(cdDirs());
  assert.equal(r.status, 0, r.stderr);
});

test('claude-design: each broken form is reported', () => {
  const t = cdDirs();
  writeFileSync(join(t.it, 'inventory.json'), JSON.stringify(inventory([])));
  writeFileSync(join(t.it, 'diff.json'), 'nope');
  rmSync(join(t.exp, 'expected.png'));
  writeFileSync(join(t.exp, 'inventory.json'), JSON.stringify(inventory([])));
  const r = cd(t);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /inventory\.json has no elements/);
  assert.match(r.stderr, /diff\.json does not parse/);
  assert.match(r.stderr, /missing: .*expected\.png/);
  assert.match(r.stderr, /expected inventory\.json has no elements/);
});

test('claude-design: the expected side must carry the version the caller names', () => {
  const t = cdDirs();
  assert.equal(cd(t, null).status, 2);
  const other = cd(t, 'v2');
  assert.equal(other.status, 1);
  assert.match(other.stderr, /version\.txt is "v1", expected "v2"/);
  rmSync(join(t.exp, 'version.txt'));
  assert.match(cd(t).stderr, /missing: .*version\.txt/);
});

test('claude-design needs --expected-dir; an unknown source is a usage error', () => {
  assert.equal(check([cdDirs().it, '--source', 'claude-design']).status, 2);
  assert.equal(check([figmaDir(), '--source', 'other']).status, 2);
});

test('the docs never tell the agent to write computed-styles.json through JSON.stringify', () => {
  const skill = join(SCRIPTS, '..');
  for (const f of ['SKILL.md', 'references/playwright-cli-commands.md']) {
    const text = readFileSync(join(skill, f), 'utf8');
    assert.doesNotMatch(text, /JSON\.stringify/, f);
  }
});

test('actual.png and expected.png must carry the PNG signature', () => {
  const d = figmaDir();
  writeFileSync(join(d, 'actual.png'), 'not a png');
  assert.match(figma(d).stderr, /actual\.png is not a PNG/);
  const t = cdDirs();
  writeFileSync(join(t.exp, 'expected.png'), '<html>');
  writeFileSync(join(t.it, 'actual.png'), '<html>');
  const r = cd(t);
  assert.match(r.stderr, /actual\.png is not a PNG/);
  assert.match(r.stderr, /expected\.png is not a PNG/);
});

test('claude-design: a diff.json older than inventory.json is stale', () => {
  const t = cdDirs();
  utimesSync(join(t.it, 'diff.json'), new Date(Date.now() - 60000), new Date(Date.now() - 60000));
  assert.match(cd(t).stderr, /diff\.json is older than inventory\.json/);
});

test('claude-design: a diff.json older than the expected inventory.json is stale', () => {
  const t = cdDirs();
  const now = new Date();
  utimesSync(join(t.exp, 'inventory.json'), now, now);
  const old = new Date(Date.now() - 60000);
  utimesSync(join(t.it, 'diff.json'), old, old);
  utimesSync(join(t.it, 'inventory.json'), old, old);
  assert.match(cd(t).stderr, /diff\.json is older than the expected inventory\.json/);
});

test('figma: computed-styles.json must hold at least one entry, each an object with a rect', () => {
  for (const [styles, what] of [[{}, 'empty object'], [[], 'empty array'], [{ a: { label: 'a' } }, 'no rect'], [[{ label: 'a', rect: 'x' }], 'rect not an object'], [{ a: 1 }, 'entry not an object']]) {
    const r = figma(figmaDir(styles));
    assert.equal(r.status, 1, what);
    assert.match(r.stderr, /computed-styles\.json/, what);
  }
  assert.equal(figma(figmaDir([{ label: 'a', rect: { x: 0 } }])).status, 0);
});
