#!/usr/bin/env node
// EXPECTED for one board in one call: open, resize, goto, wait, full-page screenshot,
// a11y snapshot, inventory, close.
// Usage: node render-board.mjs <board-url> <width> <output-dir> <session> [--height 900] --version <v>
// Writes expected.png, a11y-snapshot.yml, inventory.json and version.txt (<v>) into <output-dir>.
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { CliError, fail, makeRunner, measure } from './playwright-cli.mjs';

const args = process.argv.slice(2);
const h = args.indexOf('--height');
const height = h >= 0 ? args.splice(h, 2)[1] : '900';
const v = args.indexOf('--version');
const version = v >= 0 ? args.splice(v, 2)[1] : undefined;
const [url, width, outArg, session] = args;
if (!url || !/^\d+$/.test(width || '') || !/^\d+$/.test(height) || !outArg || !session || !version) {
  fail('usage: node render-board.mjs <board-url> <width> <output-dir> <session> [--height 900] --version <v>');
}
const out = resolve(outArg);
mkdirSync(out, { recursive: true });
const run = makeRunner(session);
try {
  run(['open', url]);
  run(['resize', width, height]);
  run(['goto', url]);
  const { snapshot, inventory } = measure(run, join(out, 'expected.png'));
  writeFileSync(join(out, 'a11y-snapshot.yml'), snapshot);
  writeFileSync(join(out, 'inventory.json'), JSON.stringify(inventory));
  writeFileSync(join(out, 'version.txt'), `${version}\n`);
  console.log(`rendered ${url} at ${width}x${height}: ${inventory.elements.length} elements -> ${out}`);
} catch (e) {
  if (!(e instanceof CliError)) throw e;
  process.exitCode = 1;
  console.error(e.message);
} finally {
  // `open` can fail after the browser started: always try to close, and ignore its error.
  try { run(['close']); } catch { /* nothing to close */ }
}
