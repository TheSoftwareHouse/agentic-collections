#!/usr/bin/env node
// Before any judge runs: each pair of a view has both images, both are PNG, the expected width equals
// the pair's viewport (export Figma at scale 1) and the actual width is at least the viewport. The heights,
// and an actual image wider than the viewport (the page scrolls sideways), are printed as facts for
// the judges, not failures.
// Usage: node check-pairs.mjs <view-id> --views <ui-views.json> --root <ui-verification> --iteration <N> [--pairs <id,id>]
// --pairs limits the check to the named pairs, for a re-check of part of a view. Pair directories as pair-dirs.mjs resolves them; the actual image is iteration-<N>/actual.png.
import { closeSync, existsSync, openSync, readFileSync, readSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expectedImage, pairDir } from './pair-dirs.mjs';
import { fail } from './playwright-cli.mjs';

const USAGE = 'usage: node check-pairs.mjs <view-id> --views <ui-views.json> --root <ui-verification> --iteration <N> [--pairs <id,id>]';
const args = process.argv.slice(2);
const take = (flag) => { const i = args.indexOf(flag); return i >= 0 ? args.splice(i, 2)[1] : undefined; };
const viewsFile = take('--views');
const root = take('--root');
const iteration = take('--iteration');
const only = take('--pairs');
const [viewId] = args;
if (!viewId || !viewsFile || !root || !/^\d+$/.test(iteration || '') || args.length !== 1) fail(USAGE);

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

// { w, h } from the IHDR chunk, or a string saying why the file is not a PNG.
function pngSize(file) {
  const head = Buffer.alloc(24);
  const fd = openSync(file, 'r');
  let n;
  try { n = readSync(fd, head, 0, 24, 0); } finally { closeSync(fd); }
  if (n < 24 || !head.subarray(0, 8).equals(SIGNATURE) || head.toString('latin1', 12, 16) !== 'IHDR') return 'not a PNG';
  return { w: head.readUInt32BE(16), h: head.readUInt32BE(20) };
}

let views;
try { views = JSON.parse(readFileSync(resolve(viewsFile), 'utf8')); } catch (e) { fail(`cannot read ${viewsFile}: ${e.message}`); }
const view = (views.views || []).find((v) => v.id === viewId);
if (!view) fail(`no view "${viewId}" in ${viewsFile}`);
if (!Array.isArray(view.pairs) || view.pairs.length === 0) fail(`view "${viewId}" has no pairs`);
let pairs = view.pairs;
if (only !== undefined) {
  const ids = only.split(',').map((s) => s.trim()).filter(Boolean);
  const unknown = ids.filter((id) => !view.pairs.some((p) => p.id === id));
  if (!ids.length || unknown.length) fail(`--pairs: ${ids.length ? `no pair ${unknown.join(', ')} in view "${viewId}"` : 'no pair id given'}`);
  pairs = view.pairs.filter((p) => ids.includes(p.id));
}

let failed = 0;
for (const pair of pairs) {
  const dir = pairDir(root, view, pair);
  const expected = expectedImage(root, view, pair);
  const actual = join(dir, `iteration-${iteration}`, 'actual.png');
  const problems = [];
  const facts = [];
  const sizes = {};
  for (const [name, file] of [['expected', expected], ['actual', actual]]) {
    if (!existsSync(file)) { problems.push(`${name} image missing: ${file}`); continue; }
    const s = pngSize(file);
    if (typeof s === 'string') { problems.push(`${name} image is ${s}: ${file}`); continue; }
    sizes[name] = s;
    if (name === 'actual' && s.w > pair.viewport) facts.push(`actual is ${s.w}px wide: the page scrolls sideways`);
    else if (s.w !== pair.viewport) problems.push(`${name} width ${s.w} is not the viewport ${pair.viewport}${name === 'expected' ? ' (export the Figma frame at scale 1)' : ''}`);
  }
  const heights = (sizes.expected && sizes.actual ? `, heights expected ${sizes.expected.h} actual ${sizes.actual.h}` : '') + facts.map((f) => `; ${f}`).join('');
  if (problems.length) {
    failed++;
    console.log(`FAIL ${pair.id}: ${problems.join('; ')}${heights}`);
  } else {
    console.log(`OK ${pair.id}: ${pair.viewport}px${heights}`);
  }
}
if (failed) {
  console.error(`${failed} of ${pairs.length} pairs of view "${viewId}" are not ready`);
  process.exit(1);
}
