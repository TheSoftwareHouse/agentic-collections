#!/usr/bin/env node
// Validates a plan's ui-views.json (the UiViews contract): required fields and types,
// kebab-case unique view ids, unique pair ids per view, a positive integer viewport, theme
// light|dark, source figma|claude-design, a non-empty design on every pair, and every glob in
// uiSource, sharedUi and each view's files matching at least one existing file under the root.
// Usage: node views.mjs check <ui-views.json> [--root <project-dir>]
import { globSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const isStr = (v) => typeof v === 'string' && v.trim() !== '';
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// Returns "<json path>: <problem>" lines; root is the directory the globs are matched in.
export function checkViews(doc, root = process.cwd()) {
  const problems = [];
  const add = (path, msg) => problems.push(`${path}: ${msg}`);
  if (!isObj(doc)) return ['$: ui-views.json must be a JSON object'];

  const globs = (path, list) => {
    if (!Array.isArray(list) || !list.every(isStr)) return add(path, 'must be an array of non-empty strings');
    list.forEach((g, i) => {
      let hits = [];
      try { hits = globSync(g, { cwd: root }); } catch (e) { return add(`${path}[${i}]`, `invalid glob "${g}": ${e.message}`); }
      if (hits.length === 0) add(`${path}[${i}]`, `glob "${g}" matches no file under ${root}`);
    });
  };
  globs('$.uiSource', doc.uiSource);
  globs('$.sharedUi', doc.sharedUi);

  if (!Array.isArray(doc.views)) { add('$.views', 'must be an array'); return problems; }
  const viewIds = new Set();
  doc.views.forEach((v, i) => {
    const vp = `$.views[${i}]`;
    if (!isObj(v)) return add(vp, 'must be an object');
    if (!isStr(v.id) || !KEBAB.test(v.id)) add(`${vp}.id`, `"${v.id}" must be a kebab-case string`);
    else if (viewIds.has(v.id)) add(`${vp}.id`, `duplicate view id "${v.id}"`);
    else viewIds.add(v.id);
    if (!isStr(v.route)) add(`${vp}.route`, 'must be a non-empty string');
    if (!['figma', 'claude-design'].includes(v.source)) add(`${vp}.source`, `"${v.source}" must be figma or claude-design`);
    globs(`${vp}.files`, v.files);

    if (!Array.isArray(v.pairs)) return add(`${vp}.pairs`, 'must be an array');
    const pairIds = new Set();
    v.pairs.forEach((p, j) => {
      const pp = `${vp}.pairs[${j}]`;
      if (!isObj(p)) return add(pp, 'must be an object');
      if (!isStr(p.id)) add(`${pp}.id`, 'must be a non-empty string');
      else if (pairIds.has(p.id)) add(`${pp}.id`, `duplicate pair id "${p.id}" in view "${v.id}"`);
      else pairIds.add(p.id);
      if (!Number.isInteger(p.viewport) || p.viewport <= 0) add(`${pp}.viewport`, `${JSON.stringify(p.viewport)} must be a positive integer`);
      if (!['light', 'dark'].includes(p.theme)) add(`${pp}.theme`, `"${p.theme}" must be light or dark`);
      for (const k of ['locale', 'state', 'steps']) if (typeof p[k] !== 'string') add(`${pp}.${k}`, 'must be a string');
      if (typeof p.signIn !== 'boolean') add(`${pp}.signIn`, 'must be a boolean');
      if (!isStr(p.design)) add(`${pp}.design`, 'must be a non-empty string (the Figma node URL or the board file name)');
    });
  });
  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const rootAt = args.indexOf('--root');
  const root = rootAt >= 0 ? args[rootAt + 1] : process.cwd();
  const file = args[1];
  if (args[0] !== 'check' || !file || file.startsWith('--') || !root) {
    console.error('usage: node views.mjs check <ui-views.json> [--root <project-dir>]');
    process.exit(2);
  }
  let doc;
  try {
    doc = JSON.parse(readFileSync(file, 'utf8'));
  } catch (e) {
    console.log(`$: cannot read ${file} as JSON: ${e.message}`);
    process.exit(1);
  }
  const problems = checkViews(doc, root);
  if (problems.length) {
    for (const p of problems) console.log(p);
    process.exit(1);
  }
  const pairs = doc.views.reduce((n, v) => n + v.pairs.length, 0);
  console.log(`OK: ${doc.views.length} view(s), ${pairs} pair(s)`);
}
