// --theme on render-board.mjs and measure-page.mjs. The fake-CLI group always runs; the real-browser
// group is skipped when no playwright-cli with set-color-scheme is installed.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { el, inventory, node, realCli, script, tmp } from './helpers.mjs';

function fakeCli() {
  const dir = tmp();
  const bin = join(dir, 'fake-cli.mjs');
  writeFileSync(bin, `#!/usr/bin/env node
import { appendFileSync, writeFileSync } from 'node:fs';
const a = process.argv.slice(2).filter((x) => !x.startsWith('-s='));
appendFileSync(process.env.FAKE_LOG, a.join(' ') + '\\n');
if (a[0] === 'screenshot') {
  const png = Buffer.alloc(33); png.writeUInt32BE(900, 20);
  writeFileSync(a.find((x) => x.startsWith('--filename=')).slice(11), png);
} else if (a[0] === '--raw' && a[1] === 'snapshot') console.log('- heading "x"');
else if (a[0] === '--raw' && a[1] === 'run-code') console.log(process.env.FAKE_INVENTORY);
else if (a[0] === '--raw' && a[1] === 'eval') console.log(JSON.stringify('900 900'));
`);
  chmodSync(bin, 0o755);
  return { bin, log: join(dir, 'log.txt') };
}
const env = (fake) => ({ ...process.env, PLAYWRIGHT_CLI_BIN: fake.bin, FAKE_LOG: fake.log, FAKE_INVENTORY: JSON.stringify(JSON.stringify(inventory([el('heading:T')]))) });
const logOf = (fake) => (existsSync(fake.log) ? readFileSync(fake.log, 'utf8').trim().split('\n') : []);
const expectedDir = () => { const d = tmp(); writeFileSync(join(d, 'inventory.json'), JSON.stringify(inventory([el('heading:T')]))); return d; };
const board = (fake, extra) => node(script('render-board.mjs'), ['http://127.0.0.1:1/b.html', '375', join(tmp(), 'o'), 's', '--version', 'v1', ...extra], { env: env(fake) });
const measureRun = (fake, extra) => node(script('measure-page.mjs'), ['s', join(tmp(), 'it'), expectedDir(), ...extra], { env: env(fake) });

test('render-board sets the colour scheme after resize and before goto, and never clears it', () => {
  const fake = fakeCli();
  assert.equal(board(fake, ['--theme', 'dark']).status, 0);
  const cmds = logOf(fake);
  assert.ok(cmds.indexOf('set-color-scheme dark') > cmds.indexOf('resize 375 900'));
  assert.ok(cmds.indexOf('set-color-scheme dark') < cmds.indexOf('goto http://127.0.0.1:1/b.html'));
  assert.ok(!cmds.some((c) => c.startsWith('clear-color-scheme')));
});

test('measure-page sets the colour scheme before measuring: dark when asked, light by default', () => {
  const dark = fakeCli();
  assert.equal(measureRun(dark, ['--theme', 'dark']).status, 0);
  assert.equal(logOf(dark)[0], 'set-color-scheme dark');
  const dflt = fakeCli();
  assert.equal(measureRun(dflt, []).status, 0);
  assert.equal(logOf(dflt)[0], 'set-color-scheme light');
  assert.ok(![...logOf(dark), ...logOf(dflt)].some((c) => c.startsWith('clear-color-scheme')));
});

test('an unknown theme is refused by both scripts before any command runs', () => {
  const fake = fakeCli();
  const b = board(fake, ['--theme', 'sepia']);
  assert.equal(b.status, 1);
  assert.match(b.stderr, /usage: node render-board\.mjs/);
  const m = measureRun(fake, ['--theme', 'sepia']);
  assert.equal(m.status, 1);
  assert.match(m.stderr, /usage: node measure-page\.mjs/);
  assert.deepEqual(logOf(fake), []);
});

// Real browser.
const cli = realCli();
const hasScheme = cli && spawnSync(cli, ['--help'], { encoding: 'utf8' }).stdout.includes('set-color-scheme');
const skip = hasScheme ? false : 'no playwright-cli with set-color-scheme found (set PLAYWRIGHT_CLI_BIN to 0.1.26)';
if (!skip) process.chdir(tmp()); // playwright-cli writes a .playwright-cli folder into its working directory
let server;
let base;
before(async () => {
  if (skip) return;
  const dir = tmp();
  writeFileSync(join(dir, 'themed.html'), '<!doctype html><meta charset="utf-8"><style>h1{margin:0;color:rgb(1,1,1)}@media (prefers-color-scheme:dark){h1{color:rgb(2,2,2)}}</style><body style="margin:0"><h1>Themed</h1>');
  server = spawn(process.execPath, [script('serve-design.mjs'), dir], { stdio: ['ignore', 'pipe', 'inherit'] });
  base = await new Promise((resolve) => server.stdout.once('data', (d) => resolve(String(d).split('\n')[0])));
});
after(() => server?.kill());

const headingColor = (dir) => JSON.parse(readFileSync(join(dir, 'inventory.json'), 'utf8')).elements.find((e) => e.label === 'heading:Themed').color;

test('real browser: render-board --theme dark reads dark, the default reads light', { skip, timeout: 120000 }, () => {
  const realEnv = { ...process.env, PLAYWRIGHT_CLI_BIN: cli };
  const render = (name, extra) => {
    const out = join(tmp(), name);
    const r = node(script('render-board.mjs'), [`${base}/themed.html`, '375', out, `cde-theme-${name}-${process.pid}`, '--version', 'v1', ...extra], { env: realEnv });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    return out;
  };
  assert.equal(headingColor(render('dark', ['--theme', 'dark'])), 'rgb(2, 2, 2)');
  assert.equal(headingColor(render('light', [])), 'rgb(1, 1, 1)');
  assert.equal(headingColor(render('explicit-light', ['--theme', 'light'])), 'rgb(1, 1, 1)');
});

test('real browser: measure-page --theme dark measures the dark scheme in an open session', { skip, timeout: 120000 }, () => {
  const realEnv = { ...process.env, PLAYWRIGHT_CLI_BIN: cli };
  const session = `cde-theme-m-${process.pid}`;
  const exp = join(tmp(), 'expected');
  assert.equal(node(script('render-board.mjs'), [`${base}/themed.html`, '375', exp, `${session}-e`, '--version', 'v1', '--theme', 'dark'], { env: realEnv }).status, 0);
  const run = (...a) => spawnSync(cli, [`-s=${session}`, ...a], { encoding: 'utf8', env: realEnv });
  try {
    assert.equal(run('open', `${base}/themed.html`).status, 0);
    run('resize', '375', '900');
    const it = join(tmp(), 'iteration-1');
    const r = node(script('measure-page.mjs'), [session, it, exp, '--theme', 'dark'], { env: realEnv });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.equal(headingColor(it), 'rgb(2, 2, 2)');
    assert.match(r.stdout, /differences 0/);
    const l = join(tmp(), 'iteration-2');
    assert.equal(node(script('measure-page.mjs'), [session, l, exp], { env: realEnv }).status, 0);
    assert.equal(headingColor(l), 'rgb(1, 1, 1)', 'the default is light, set explicitly');
  } finally {
    run('close');
  }
});
