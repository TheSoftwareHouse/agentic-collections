#!/usr/bin/env node
// ACTUAL, once the agent has driven the app to the board's width and state in an OPEN
// session: same wait, full-page screenshot checked against scrollHeight, a11y snapshot,
// inventory, then compare.mjs into diff.json. Does not close the session.
// Usage: node measure-page.mjs <session> <iteration-dir> <expected-dir> [--theme light|dark]
// The theme defaults to light and is always set explicitly (never clear-color-scheme: it falls back to the OS).
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CliError, fail, makeRunner, measure } from './playwright-cli.mjs';

const args = process.argv.slice(2);
const t = args.indexOf('--theme');
const theme = t >= 0 ? args.splice(t, 2)[1] : 'light';
const [session, itArg, expArg] = args;
if (!session || !itArg || !expArg || !['light', 'dark'].includes(theme)) fail('usage: node measure-page.mjs <session> <iteration-dir> <expected-dir> [--theme light|dark]');
const it = resolve(itArg);
const exp = resolve(expArg);
mkdirSync(it, { recursive: true });
const run = makeRunner(session);

const EVIDENCE = ['actual.png', 'inventory.json', 'a11y-snapshot.yml', 'diff.json'];
const clear = () => EVIDENCE.forEach((f) => rmSync(join(it, f), { force: true }));
const pngHeight = (file) => readFileSync(file).readUInt32BE(20); // IHDR height
clear(); // no evidence of an earlier pass may sit beside this one
try {
  run(['set-color-scheme', theme]);
  const shot = join(it, 'actual.png');
  const { snapshot, inventory } = measure(run, shot);
  const [scrollHeight, innerHeight, dpr] = run(['--raw', 'eval', '() => document.documentElement.scrollHeight + " " + innerHeight + " " + devicePixelRatio']).replace(/"/g, '').trim().split(' ').map(Number);
  // The PNG is in device pixels, the page in CSS pixels: compare in CSS pixels.
  const imageHeight = Math.round(pngHeight(shot) / (dpr || 1));
  if (scrollHeight > innerHeight && imageHeight <= innerHeight) {
    throw new CliError(`actual.png is not full page: image ${imageHeight}px, window ${innerHeight}px, page scrolls to ${scrollHeight}px`);
  }
  writeFileSync(join(it, 'a11y-snapshot.yml'), snapshot);
  writeFileSync(join(it, 'inventory.json'), JSON.stringify(inventory));
  const compare = join(dirname(fileURLToPath(import.meta.url)), 'compare.mjs');
  const r = spawnSync(process.execPath, [compare, join(exp, 'inventory.json'), join(it, 'inventory.json')], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) throw new CliError(`compare.mjs failed:\n${r.stderr}`);
  writeFileSync(join(it, 'diff.json'), r.stdout);
  console.log(r.stderr.trim());
} catch (e) {
  clear();
  if (!(e instanceof CliError) && e.code !== 'ENOENT') throw e;
  fail(e.message);
}
