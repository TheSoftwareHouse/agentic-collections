import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { el, inventory, node, script, tmp } from './helpers.mjs';

function compare(expected, actual) {
  const d = tmp();
  writeFileSync(join(d, 'e.json'), JSON.stringify(expected));
  writeFileSync(join(d, 'a.json'), JSON.stringify(actual));
  const r = node(script('compare.mjs'), [join(d, 'e.json'), join(d, 'a.json')]);
  assert.equal(r.status, 0, r.stderr);
  return { diff: JSON.parse(r.stdout), summary: r.stderr.trim() };
}

const base = () => [el('heading:Title'), el('button:Buy')];

test('identical inventories have zero differences', () => {
  const { diff, summary } = compare(inventory(base()), inventory(base()));
  assert.equal(diff.summary.differences, 0);
  assert.deepEqual(diff.missingInActual, []);
  assert.match(summary, /^matched 2\/2, missing 0, extra 0, differences 0/);
});

test('padding beyond 2 px is the one reported difference; 2 px is tolerated', () => {
  const small = base(); small[1].padding = '2px 2px 2px 2px';
  assert.equal(compare(inventory(base()), inventory(small)).diff.summary.differences, 0);
  const big = base(); big[1].padding = '12px 16px 12px 16px';
  const { diff } = compare(inventory(base()), inventory(big));
  assert.deepEqual(diff.differences.map((d) => [d.element, d.property]), [['button:Buy', 'padding']]);
});

test('missing and extra elements are listed', () => {
  const actual = [el('heading:Title'), el('text:Extra')];
  const { diff } = compare(inventory(base()), inventory(actual));
  assert.deepEqual(diff.missingInActual, ['button:Buy']);
  assert.deepEqual(diff.extraInActual, ['text:Extra']);
});

test('a renamed element is paired and reported as an accessible-name difference', () => {
  const actual = [el('heading:Title'), el('button:Buy now')];
  const { diff } = compare(inventory(base()), inventory(actual));
  assert.deepEqual(diff.differences.map((d) => d.property), ['accessible name']);
});

test('a double-encoded inventory is read', () => {
  const d = tmp();
  writeFileSync(join(d, 'e.json'), JSON.stringify(JSON.stringify(inventory(base()))));
  writeFileSync(join(d, 'a.json'), JSON.stringify(inventory(base())));
  assert.equal(JSON.parse(node(script('compare.mjs'), [join(d, 'e.json'), join(d, 'a.json')]).stdout).summary.differences, 0);
});

const names = (expected, actual) => compare(inventory(expected), inventory(actual)).diff.differences.filter((d) => d.property === 'accessible name');

test('a text change in case, an arrow or a trailing number is an accessible-name difference', () => {
  assert.equal(names([el('button:Sign in')], [el('button:Sign In')]).length, 1);
  assert.equal(names([el('button:Next →')], [el('button:Next')]).length, 1);
  assert.equal(names([el('text:Order #12')], [el('text:Order #13')]).length, 1);
  assert.equal(names([el('text:Order #12')], [el('text:Order #12')]).length, 0);
});

test('repeated elements pair by their occurrence number, kept apart from the label', () => {
  const two = () => [el('button:Quantity', { occurrence: 1 }), el('button:Quantity', { occurrence: 2, rect: { x: 0, y: 40, w: 100, h: 20 } })];
  const { diff } = compare(inventory(two()), inventory(two()));
  assert.equal(diff.summary.differences, 0);
  const moved = two(); moved[1].rect = { x: 0, y: 90, w: 100, h: 20 };
  const r = compare(inventory(two()), inventory(moved));
  assert.deepEqual(r.diff.differences.map((d) => [d.element, d.property]), [['button:Quantity#2', 'box.y']]);
});

test('an exact match wins over a loose one that comes earlier on the board', () => {
  const { diff } = compare(inventory([el('button:Save draft'), el('button:Save')]), inventory([el('button:Save')]));
  assert.deepEqual(diff.missingInActual, ['button:Save draft']);
  assert.deepEqual(diff.extraInActual, []);
  assert.equal(diff.differences.filter((d) => d.property === 'accessible name').length, 0);
});

test('an unnamed container does not take a named one another board element matches', () => {
  const { diff } = compare(inventory([el('list:'), el('list:Products')]), inventory([el('list:Products')]));
  assert.deepEqual(diff.missingInActual, ['list:']);
  assert.deepEqual(diff.extraInActual, []);
});

test('an unnamed container pairs with an unnamed one before a named one', () => {
  const { diff } = compare(inventory([el('list:')]), inventory([el('list:Recent'), el('list:')]));
  assert.deepEqual(diff.missingInActual, []);
  assert.deepEqual(diff.extraInActual, ['list:Recent']);
});
