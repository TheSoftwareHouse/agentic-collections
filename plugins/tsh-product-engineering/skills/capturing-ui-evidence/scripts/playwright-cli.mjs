// Shared by render-board.mjs and measure-page.mjs: runs playwright-cli commands and
// holds the one wait and the one inventory normalisation both sides use.
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const INVENTORY_SCRIPT = join(dirname(fileURLToPath(import.meta.url)), 'inventory.pw.js');

// The lowest playwright-cli on which every preflight-browser.mjs check passes; 0.1.26 is the one it
// was tested on. The real-browser tests skip below it.
export const MIN_VERSION = '0.1.26';

// True when the dotted version `v` is at least `min`; false for anything that is not a version.
export function versionAtLeast(v, min) {
  if (!/^\d+\.\d+\.\d+$/.test(v)) return false;
  const a = v.split('.').map(Number);
  const b = min.split('.').map(Number);
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return true;
}

// Network idle (at most 5 s: an app that keeps polling never goes idle), fonts, 500 ms.
export const WAIT_SCRIPT = "async page => { await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {}); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(500); }";

// PLAYWRIGHT_CLI_BIN, else playwright-cli on PATH, else `npx --no-install playwright cli`.
export function resolveBinary(env = process.env) {
  if (env.PLAYWRIGHT_CLI_BIN) return [env.PLAYWRIGHT_CLI_BIN];
  if (spawnSync('playwright-cli', ['--version'], { encoding: 'utf8' }).status === 0) return ['playwright-cli'];
  return ['npx', '--no-install', 'playwright', 'cli'];
}

export class CliError extends Error {}

export function makeRunner(session) {
  const [bin, ...base] = resolveBinary();
  return (args) => {
    const full = [...base, `-s=${session}`, ...args];
    const r = spawnSync(bin, full, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    if (r.error || r.status !== 0) {
      throw new CliError(`command failed: ${[bin, ...full].join(' ')}\n${r.error ? r.error.message : ''}${r.stdout || ''}${r.stderr || ''}`);
    }
    return r.stdout;
  };
}

// `--raw run-code` may print the JSON quoted as a string; return the object.
export function parseInventory(text) {
  let v = JSON.parse(text);
  if (typeof v === 'string') v = JSON.parse(v);
  if (!v || !Array.isArray(v.elements) || v.elements.length === 0) {
    throw new CliError('inventory has no elements: the page did not render or the state is wrong');
  }
  return v;
}

// Wait, full-page screenshot, a11y snapshot, inventory. Returns the snapshot text and the parsed inventory.
export function measure(run, screenshotPath) {
  run(['run-code', WAIT_SCRIPT]);
  run(['screenshot', '--full-page', `--filename=${screenshotPath}`]);
  const snapshot = run(['--raw', 'snapshot']);
  const inventory = parseInventory(run(['--raw', 'run-code', `--filename=${INVENTORY_SCRIPT}`]));
  return { snapshot, inventory };
}

export function fail(message) {
  console.error(message);
  process.exit(1);
}
