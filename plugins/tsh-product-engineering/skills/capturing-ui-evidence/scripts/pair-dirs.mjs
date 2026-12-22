#!/usr/bin/env node
// Where a pair's evidence lives under ui-verification/, and the board URL of a Claude Design pair.
// The one copy of this rule: check-pairs.mjs, merge-verdicts.mjs --summary, build-final-results.mjs
// and views.mjs import it; agents run it as a CLI instead of composing paths themselves.
// Claude Design -> <root>/<board>/ for a light pair, <root>/<board>-dark/ for a dark pair, each
// with {expected/expected.png, iteration-<N>/}; <board> is the pair's `design` value without a path
// and without a `.dc.html` suffix (the item directory of 0.14.0). Figma -> <root>/<view>-<pair-id>/
// {figma-expected.png, iteration-<N>/}.
// Usage: node pair-dirs.mjs <view-id> --views <ui-views.json> --root <ui-verification> [--design-server <url>]
//   prints one JSON object per pair and line: pair, viewport, theme, locale, state, dir, expected,
//   and for Claude Design board and boardUrl.
import { readFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const boardName = (pair) => basename(String(pair.design)).replace(/\.dc\.html$/, '');

export function pairDir(root, view, pair) {
  const name = view.source === 'figma' ? `${view.id}-${pair.id}` : `${boardName(pair)}${pair.theme === 'dark' ? '-dark' : ''}`;
  return join(resolve(root), name);
}

export function expectedImage(root, view, pair) {
  const dir = pairDir(root, view, pair);
  return view.source === 'figma' ? join(dir, 'figma-expected.png') : join(dir, 'expected', 'expected.png');
}

// serve-design.mjs serves the export's project folder under /project/.
export function boardUrl(designServer, pair) {
  return `${String(designServer).replace(/\/+$/, '')}/project/${encodeURIComponent(boardName(pair))}.dc.html`;
}

function main() {
  const usage = 'usage: node pair-dirs.mjs <view-id> --views <ui-views.json> --root <ui-verification> [--design-server <url>]';
  const args = process.argv.slice(2);
  const take = (flag) => { const i = args.indexOf(flag); return i >= 0 ? args.splice(i, 2)[1] : undefined; };
  const viewsFile = take('--views');
  const root = take('--root');
  const server = take('--design-server');
  const [viewId] = args;
  if (!viewId || !viewsFile || !root || args.length !== 1) { console.error(usage); process.exit(2); }
  let doc;
  try { doc = JSON.parse(readFileSync(resolve(viewsFile), 'utf8')); } catch (e) { console.error(`cannot read ${viewsFile}: ${e.message}`); process.exit(2); }
  const view = (doc.views || []).find((v) => v.id === viewId);
  if (!view || !Array.isArray(view.pairs) || view.pairs.length === 0) { console.error(`no view "${viewId}" with pairs in ${viewsFile}`); process.exit(2); }
  if (view.source !== 'figma' && !server) { console.error(`view "${viewId}" is a Claude Design view: pass --design-server <url>\n${usage}`); process.exit(2); }
  for (const pair of view.pairs) {
    const out = { pair: pair.id, viewport: pair.viewport, theme: pair.theme, locale: pair.locale, state: pair.state, dir: pairDir(root, view, pair), expected: expectedImage(root, view, pair) };
    if (view.source !== 'figma') Object.assign(out, { board: boardName(pair), boardUrl: boardUrl(server, pair) });
    console.log(JSON.stringify(out));
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
