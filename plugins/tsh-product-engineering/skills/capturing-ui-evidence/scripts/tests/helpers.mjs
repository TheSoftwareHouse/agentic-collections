import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SCRIPTS = join(dirname(fileURLToPath(import.meta.url)), '..');
export const FIXTURE_EXPORT = join(SCRIPTS, 'fixtures', 'export');
export const script = (name) => join(SCRIPTS, name);
const made = [];
process.on('exit', () => made.forEach((d) => rmSync(d, { recursive: true, force: true })));
export const tmp = () => { const d = realpathSync(mkdtempSync(join(tmpdir(), 'cde-'))); made.push(d); return d; };
export const node = (file, args, opts = {}) => spawnSync(process.execPath, [file, ...args], { encoding: 'utf8', ...opts });

// An inventory element with every field compare.mjs reads.
export const el = (label, over = {}) => ({
  label, tag: 'div', fieldBox: null, rect: { x: 0, y: 0, w: 100, h: 20 }, typed: true,
  font: { family: 'Sans', size: '16px', weight: '400', lineHeight: '24px', letterSpacing: 'normal', transform: 'none' },
  color: 'rgb(0, 0, 0)', background: 'rgba(0, 0, 0, 0)', border: 'none | none | none | none', radius: '0px', shadow: 'none',
  padding: '0px 0px 0px 0px', gap: null, layout: { display: 'block', direction: 'row', justify: 'normal', align: 'normal', columns: null },
  state: { disabled: false, checked: false, expanded: null }, ...over,
});
export const inventory = (elements) => ({ page: { width: 375, scrollWidth: 375, scrollHeight: 400, title: 't' }, elements });

// The path of a playwright-cli binary that can drive a browser, or undefined.
export function realCli() {
  const candidates = [process.env.PLAYWRIGHT_CLI_BIN, 'playwright-cli'].filter(Boolean);
  return candidates.find((c) => (c.includes('/') ? existsSync(c) : spawnSync(c, ['--version']).status === 0));
}
