#!/usr/bin/env node
// Joins the board's element inventory (EXPECTED) with the app's (ACTUAL) by role and
// accessible name, and lists every difference beyond the verifying-ui tolerances:
// box and spacing ±2 px; typography, colours, borders, radii and shadows exact.
// Usage: node compare.mjs <expected/inventory.json> <actual/inventory.json> > diff.json
import { readFileSync } from 'node:fs';

const load = (p) => {
  let v = JSON.parse(readFileSync(p, 'utf8'));
  if (typeof v === 'string') v = JSON.parse(v); // `--raw eval` may print the JSON string quoted
  return v;
};
const [expPath, actPath] = process.argv.slice(2);
if (!expPath || !actPath) {
  console.error('usage: node compare.mjs <expected/inventory.json> <actual/inventory.json>');
  process.exit(2);
}
const E = load(expPath);
const A = load(actPath);

// The accessible name is compared as written: a case, arrow or number change is a difference.
// Only spacing is normalised, and the inventory already collapses it.
const norm = (l) => l.toLowerCase().replace(/\s+/g, ' ').trim();
// A repeated role and name carries its 1-based occurrence in its own field, not in the label.
const occ = (e) => e.occurrence || 1;
const show = (e) => (occ(e) > 1 ? `${e.label}#${occ(e)}` : e.label);
const masked = (l) => nameOf(l).replace(/\d+/g, '#');
const roleOf = (l) => l.split(':')[0];
const nameOf = (l) => norm(l.slice(l.indexOf(':') + 1));
const px = (v) => parseFloat(v);
// Typography and text colour are compared only where the board element shows text: an
// icon-only control renders no glyphs, so its font is invisible on both sides.
const hasText = (e) => e.typed;

// 1. Join, in two rounds so a loose match can never take an app element that another board
// element matches exactly. Round one, over every board element: the exact label and
// occurrence, then the same label ignoring case (in order of appearance). Round two, over
// what is left: the same role with a name that contains or is contained in the other, or
// that differs only in its digits; an unnamed container; the same words on another role.
const used = new Set();
const matched = new Map(); // board index -> [app index, how]
const missing = [];
const byLabel = new Map(A.elements.map((e, i) => [`${e.label}\0${occ(e)}`, i]));
const byNorm = new Map();
A.elements.forEach((e, i) => { const k = norm(e.label); if (!byNorm.has(k)) byNorm.set(k, []); byNorm.get(k).push(i); });
const take = (ei, i, how) => { used.add(i); matched.set(ei, [i, how]); };
E.elements.forEach((e, ei) => {
  const i = byLabel.get(`${e.label}\0${occ(e)}`);
  if (i !== undefined && !used.has(i)) take(ei, i, 'same label');
});
E.elements.forEach((e, ei) => {
  if (matched.has(ei)) return;
  const i = (byNorm.get(norm(e.label)) || []).find((j) => !used.has(j));
  if (i !== undefined) take(ei, i, 'renamed');
});
E.elements.forEach((e, ei) => {
  if (matched.has(ei)) return;
  let i;
  let how = 'renamed';
  const n = nameOf(e.label);
  const cands = A.elements.map((a, j) => [a, j]).filter(([a, j]) => !used.has(j) && roleOf(a.label) === roleOf(e.label) && n.length > 2 && (nameOf(a.label).includes(n) || n.includes(nameOf(a.label))) && nameOf(a.label).length > 2);
  // Text must match one candidate only; a repeated control (three "Quantity" steppers) pairs in page order.
  if (cands.length === 1 || (cands.length > 1 && roleOf(e.label) !== 'text')) i = cands[0][1];
  if (i === undefined && /\d/.test(e.label)) {
    // The same words with other digits ("Order #12" and "Order #13").
    const digits = A.elements.map((a, j) => [a, j]).filter(([a, j]) => !used.has(j) && roleOf(a.label) === roleOf(e.label) && masked(a.label) === masked(e.label));
    if (digits.length === 1 || (digits.length > 1 && roleOf(e.label) !== 'text')) i = digits[0][1];
  }
  if (i === undefined && n === '') {
    // An unnamed container pairs with the next unused container of the same role, in page
    // order, an unnamed one first: a named one is more likely another board element's match.
    const sameRole = (a, k) => !used.has(k) && roleOf(a.label) === roleOf(e.label);
    let j = A.elements.findIndex((a, k) => sameRole(a, k) && nameOf(a.label) === '');
    if (j < 0) j = A.elements.findIndex(sameRole);
    if (j >= 0) { i = j; how = 'container'; }
  }
  if (i === undefined) {
    // The same words on an element of another role (a plain text label vs a <label>).
    const TEXTISH = ['text', 'label', 'status', 'paragraph', 'generic'];
    let roles = A.elements.map((a, j) => [a, j]).filter(([a, j]) => !used.has(j) && nameOf(a.label) === n && n.length > 0);
    if (roles.length > 1 && TEXTISH.includes(roleOf(e.label))) roles = roles.filter(([a]) => TEXTISH.includes(roleOf(a.label)));
    if (roles.length === 1) { i = roles[0][1]; how = 'role differs'; }
  }
  if (i !== undefined) take(ei, i, how);
});
const pairs = [];
E.elements.forEach((e, ei) => {
  if (!matched.has(ei)) { missing.push(show(e)); return; }
  const [i, how] = matched.get(ei);
  pairs.push([e, A.elements[i], how]);
});
const extra = A.elements.filter((_, j) => !used.has(j)).map(show);

// 2. Compare each pair.
const diffs = [];
const add = (label, prop, expected, actual) => diffs.push({ element: label, property: prop, expected, actual });
for (let [e, a, how] of pairs) {
  const name = show(e);
  if (how === 'renamed') add(name, 'accessible name', e.label, a.label);
  if (how === 'role differs') add(name, 'role', roleOf(e.label), roleOf(a.label));
  // A text field is compared by its visible box (the wrapper that paints it) when both sides have one.
  if (e.fieldBox && a.fieldBox) { e = { ...e, ...e.fieldBox }; a = { ...a, ...a.fieldBox }; }
  for (const k of ['x', 'y', 'w', 'h']) if (Math.abs(e.rect[k] - a.rect[k]) > 2) add(name, `box.${k}`, e.rect[k], a.rect[k]);
  if (hasText(e)) {
    for (const k of ['family', 'size', 'weight', 'lineHeight', 'letterSpacing', 'transform']) if (String(e.font[k]) !== String(a.font[k])) add(name, `font.${k}`, e.font[k], a.font[k]);
    if (e.color !== a.color) add(name, 'color', e.color, a.color);
  }
  for (const k of ['background', 'border', 'radius', 'shadow']) if (e[k] !== a[k]) add(name, k, e[k], a[k]);
  const ep = e.padding.split(' ').map(px);
  const ap = a.padding.split(' ').map(px);
  if (ep.some((v, i) => Math.abs(v - ap[i]) > 2)) add(name, 'padding', e.padding, a.padding);
  if (e.gap && a.gap && e.gap.split(' ').map(px).some((v, i) => Math.abs((v || 0) - (px(a.gap.split(' ')[i]) || 0)) > 2)) add(name, 'gap', e.gap, a.gap);
  const el = e.layout, al = a.layout;
  if (/flex|grid/.test(el.display) && /flex|grid/.test(al.display)) {
    for (const k of ['direction', 'justify', 'align', 'columns']) if (el[k] !== al[k] && !(k === 'columns' && (!el[k] || !al[k]) )) add(name, `layout.${k}`, el[k], al[k]);
  } else if (/flex|grid/.test(el.display) !== /flex|grid/.test(al.display)) add(name, 'layout.display', el.display, al.display);
  for (const k of ['disabled', 'checked', 'expanded']) if (e.state[k] !== a.state[k]) add(name, `state.${k}`, e.state[k], a.state[k]);
}
// One font-family mapping shared by most text (e.g. a CSS family renamed by the app's font
// loader) is reported once at page level, not on every element.
const famDiffs = diffs.filter((d) => d.property === 'font.family');
const maps = new Map();
famDiffs.forEach((d) => { const k = `${d.expected} → ${d.actual}`; maps.set(k, (maps.get(k) || 0) + 1); });
const [topMap, topN] = [...maps.entries()].sort((x, y) => y[1] - x[1])[0] || [];
const page = [];
if (topMap && topN >= 3) {
  page.push(`font-family name ${topMap} on ${topN} elements: names differ, check that both load the same font files (weight differences are listed per element)`);
  for (let k = diffs.length - 1; k >= 0; k -= 1) if (diffs[k].property === 'font.family' && `${diffs[k].expected} → ${diffs[k].actual}` === topMap) diffs.splice(k, 1);
}
if (A.page.scrollWidth > A.page.width) page.push(`ACTUAL scrolls sideways: scrollWidth ${A.page.scrollWidth} > width ${A.page.width}`);
if (Math.abs(E.page.scrollHeight - A.page.scrollHeight) > 2) page.push(`page height: expected ${E.page.scrollHeight}, actual ${A.page.scrollHeight}`);

const out = {
  summary: { expectedElements: E.elements.length, actualElements: A.elements.length, matched: pairs.length, missingInActual: missing.length, extraInActual: extra.length, differences: diffs.length },
  page,
  missingInActual: missing,
  extraInActual: extra,
  differences: diffs,
};
process.stdout.write(JSON.stringify(out, null, 1) + '\n');
console.error(`matched ${pairs.length}/${E.elements.length}, missing ${missing.length}, extra ${extra.length}, differences ${diffs.length}${page.length ? ', ' + page.join('; ') : ''}`);
