// render-board.mjs and measure-page.mjs. The first group drives a fake playwright-cli, so it
// always runs. The second drives a real browser and is skipped when no binary is installed.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { SCRIPTS, el, FIXTURE_EXPORT, inventory, node, realCli, script, tmp } from './helpers.mjs';

// A stand-in binary: logs argv, writes a tiny PNG for `screenshot`, answers `--raw` commands from FAKE_* env.
function fakeCli() {
  const dir = tmp();
  const bin = join(dir, 'fake-cli.mjs');
  writeFileSync(bin, `#!/usr/bin/env node
import { appendFileSync, writeFileSync } from 'node:fs';
const a = process.argv.slice(2).filter((x) => !x.startsWith('-s='));
appendFileSync(process.env.FAKE_LOG, a.join(' ') + '\\n');
if (process.env.FAKE_FAIL === a[0]) { console.error('boom'); process.exit(3); }
if (a[0] === 'screenshot') {
  const png = Buffer.alloc(33); png.writeUInt32BE(Number(process.env.FAKE_PNG_HEIGHT), 20);
  writeFileSync(a.find((x) => x.startsWith('--filename=')).slice(11), png);
} else if (a[0] === '--raw' && a[1] === 'snapshot') console.log('- heading "x"');
else if (a[0] === '--raw' && a[1] === 'run-code') console.log(process.env.FAKE_INVENTORY);
else if (a[0] === '--raw' && a[1] === 'eval') console.log(JSON.stringify(process.env.FAKE_SIZES));
`);
  chmodSync(bin, 0o755);
  return { bin, log: join(dir, 'log.txt') };
}
const env = (fake, extra = {}) => ({ ...process.env, PLAYWRIGHT_CLI_BIN: fake.bin, FAKE_LOG: fake.log, FAKE_INVENTORY: JSON.stringify(JSON.stringify(inventory([el('heading:T')]))), FAKE_PNG_HEIGHT: '900', FAKE_SIZES: '900 900', ...extra });
const logOf = (fake) => readFileSync(fake.log, 'utf8').trim().split('\n');

test('render-board runs the commands in order and writes the three files', () => {
  const fake = fakeCli();
  const out = join(tmp(), 'expected');
  const r = node(script('render-board.mjs'), ['http://127.0.0.1:1/p/B-375.dc.html', '375', out, 'sess', '--version', 'v1'], { env: env(fake) });
  assert.equal(r.status, 0, r.stderr);
  const cmds = logOf(fake).map((l) => l.split(' ')[0] === '--raw' ? l.split(' ').slice(0, 2).join(' ') : l.split(' ')[0]);
  assert.deepEqual(cmds, ['open', 'resize', 'set-color-scheme', 'goto', 'run-code', 'screenshot', '--raw snapshot', '--raw run-code', 'close']);
  assert.ok(logOf(fake).includes('resize 375 900'));
  assert.ok(logOf(fake).includes('set-color-scheme light'));
  for (const f of ['expected.png', 'a11y-snapshot.yml', 'inventory.json', 'version.txt']) assert.ok(existsSync(join(out, f)), f);
  assert.equal(readFileSync(join(out, 'version.txt'), 'utf8'), 'v1\n');
  assert.equal(JSON.parse(readFileSync(join(out, 'inventory.json'), 'utf8')).elements.length, 1);
});

test('render-board requires --version and writes no version.txt when it fails', () => {
  const fake = fakeCli();
  const out = join(tmp(), 'o');
  const r = node(script('render-board.mjs'), ['http://x/', '375', out, 'sess'], { env: env(fake) });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /usage: .*--version <v>/);
  const f = node(script('render-board.mjs'), ['http://x/', '375', out, 'sess', '--version', 'v1'], { env: env(fake, { FAKE_FAIL: 'goto' }) });
  assert.equal(f.status, 1);
  assert.ok(!existsSync(join(out, 'version.txt')));
});

test('render-board fails with the command and its output, and still closes the session', () => {
  const fake = fakeCli();
  const r = node(script('render-board.mjs'), ['http://x/', '375', join(tmp(), 'o'), 'sess', '--version', 'v1'], { env: env(fake, { FAKE_FAIL: 'goto' }) });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /command failed: .*goto http:\/\/x\//);
  assert.match(r.stderr, /boom/);
  assert.equal(logOf(fake).at(-1), 'close');
});

test('render-board closes the session even when open fails', () => {
  const fake = fakeCli();
  const r = node(script('render-board.mjs'), ['http://x/', '375', join(tmp(), 'o'), 'sess', '--version', 'v1'], { env: env(fake, { FAKE_FAIL: 'open' }) });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /command failed: .*open http:\/\/x\//);
  assert.equal(logOf(fake).at(-1), 'close');
});

test('render-board fails when the inventory has no elements', () => {
  const fake = fakeCli();
  const r = node(script('render-board.mjs'), ['http://x/', '375', join(tmp(), 'o'), 'sess', '--version', 'v1'], { env: env(fake, { FAKE_INVENTORY: JSON.stringify(inventory([])) }) });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /no elements/);
});

function expectedDir() {
  const d = tmp();
  writeFileSync(join(d, 'inventory.json'), JSON.stringify(inventory([el('heading:T')])));
  return d;
}

test('measure-page writes the iteration files, prints the summary and leaves the session open', () => {
  const fake = fakeCli();
  const it = join(tmp(), 'iteration-1');
  const r = node(script('measure-page.mjs'), ['sess', it, expectedDir()], { env: env(fake) });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^matched 1\/1, missing 0, extra 0, differences 0/);
  for (const f of ['actual.png', 'a11y-snapshot.yml', 'inventory.json', 'diff.json']) assert.ok(existsSync(join(it, f)), f);
  assert.ok(!logOf(fake).includes('close'));
});

test('measure-page rejects a screenshot clipped at the viewport', () => {
  const fake = fakeCli();
  const r = node(script('measure-page.mjs'), ['sess', join(tmp(), 'it'), expectedDir()], { env: env(fake, { FAKE_SIZES: '2400 900', FAKE_PNG_HEIGHT: '900' }) });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /not full page/);
});

test('measure-page compares in CSS pixels: a viewport-only shot at device pixel ratio 2 is rejected', () => {
  const fake = fakeCli();
  const clipped = node(script('measure-page.mjs'), ['s', join(tmp(), 'a'), expectedDir()], { env: env(fake, { FAKE_SIZES: '2400 900 2', FAKE_PNG_HEIGHT: '1800' }) });
  assert.equal(clipped.status, 1);
  assert.match(clipped.stderr, /not full page: image 900px/);
  assert.equal(node(script('measure-page.mjs'), ['s', join(tmp(), 'b'), expectedDir()], { env: env(fake, { FAKE_SIZES: '2400 900 2', FAKE_PNG_HEIGHT: '4800' }) }).status, 0);
});

test('measure-page leaves no old or half-measured evidence behind when the page check fails', () => {
  const fake = fakeCli();
  const it = join(tmp(), 'it');
  mkdirSync(it, { recursive: true });
  for (const f of ['diff.json', 'inventory.json', 'actual.png']) writeFileSync(join(it, f), 'old');
  const r = node(script('measure-page.mjs'), ['sess', it, expectedDir()], { env: env(fake, { FAKE_SIZES: '2400 900', FAKE_PNG_HEIGHT: '900' }) });
  assert.equal(r.status, 1);
  for (const f of ['diff.json', 'inventory.json', 'actual.png']) assert.ok(!existsSync(join(it, f)), `${f} must not survive`);
});

test('measure-page accepts a taller image, and a page that fits the window', () => {
  const fake = fakeCli();
  assert.equal(node(script('measure-page.mjs'), ['s', join(tmp(), 'a'), expectedDir()], { env: env(fake, { FAKE_SIZES: '2400 900', FAKE_PNG_HEIGHT: '2400' }) }).status, 0);
  assert.equal(node(script('measure-page.mjs'), ['s', join(tmp(), 'b'), expectedDir()], { env: env(fake, { FAKE_SIZES: '500 900', FAKE_PNG_HEIGHT: '900' }) }).status, 0);
});

// Real browser.
const cli = realCli();
const skip = cli ? false : 'no playwright-cli binary found (set PLAYWRIGHT_CLI_BIN)';
if (!skip) process.chdir(tmp()); // playwright-cli writes a .playwright-cli folder into its working directory
let server;
let url;
before(async () => {
  if (skip) return;
  server = spawn(process.execPath, [script('serve-design.mjs'), FIXTURE_EXPORT], { stdio: ['ignore', 'pipe', 'inherit'] });
  url = await new Promise((resolve) => server.stdout.once('data', (d) => resolve(String(d).split('\n')[0])));
});
after(() => server?.kill());

test('real browser: the fixture board renders and measures the same twice', { skip, timeout: 120000 }, () => {
  const realEnv = { ...process.env, PLAYWRIGHT_CLI_BIN: cli };
  const outs = ['one', 'two'].map((n) => join(tmp(), n));
  for (const o of outs) {
    const r = node(script('render-board.mjs'), [`${url}/project/Board-375.dc.html`, '375', o, `cde-test-${process.pid}`, '--version', 'v1'], { env: realEnv });
    assert.equal(r.status, 0, r.stdout + r.stderr);
  }
  const inv = JSON.parse(readFileSync(join(outs[0], 'inventory.json'), 'utf8'));
  assert.ok(inv.elements.map((e) => e.label).includes('heading:Sample board'));
  const c = node(script('compare.mjs'), outs.map((o) => join(o, 'inventory.json')));
  assert.equal(JSON.parse(c.stdout).summary.differences, 0);
});

test('real browser: measure-page on the open session diffs against the board', { skip, timeout: 120000 }, () => {
  const realEnv = { ...process.env, PLAYWRIGHT_CLI_BIN: cli };
  const session = `cde-test-m-${process.pid}`;
  const exp = join(tmp(), 'expected');
  assert.equal(node(script('render-board.mjs'), [`${url}/project/Board-375.dc.html`, '375', exp, `${session}-e`, '--version', 'v1'], { env: realEnv }).status, 0);
  const run = (...a) => spawnSync(cli, [`-s=${session}`, ...a], { encoding: 'utf8', env: realEnv });
  try {
    const opened = run('open', `${url}/project/Board-375.dc.html`);
    assert.equal(opened.status, 0, opened.stdout + opened.stderr);
    run('resize', '375', '900');
    run('goto', `${url}/project/Board-375.dc.html`);
    const it = join(tmp(), 'iteration-1');
    const r = node(script('measure-page.mjs'), [session, it, exp], { env: realEnv });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /differences 0/);
    const ev = node(script('check-evidence.mjs'), [it, '--source', 'claude-design', '--expected-dir', exp, '--version', 'v1']);
    assert.equal(ev.status, 0, ev.stderr);
  } finally {
    run('close');
  }
});

// The download set the docs prescribe: the artifact's own project/ files plus the one runtime file
// serve-design.mjs maps /support.js to. The fixture mirrors the connector's layout, type files included.
test('real browser: a copy holding only project/ and the runtime verifies, serves and renders the board', { skip, timeout: 120000 }, async () => {
  const typeFiles = readdirSync(FIXTURE_EXPORT, { recursive: true, withFileTypes: true }).filter((d) => d.isFile()).map((d) => join(d.parentPath, d.name).slice(FIXTURE_EXPORT.length + 1));
  const set = typeFiles.filter((f) => f.startsWith('project/') || f === 'artifact-type/dc-runtime.js');
  assert.ok(typeFiles.length > set.length, 'the fixture holds type files outside the download set');
  const root = tmp();
  execFileSync('git', ['init', '-q', root]);
  const copy = join(root, '.claude-design', 'fixture@v1');
  for (const f of set) cpSync(join(FIXTURE_EXPORT, f), join(copy, f));
  const list = join(tmp(), 'file-list.json');
  writeFileSync(list, JSON.stringify(set.map((f) => { const b = readFileSync(join(copy, f)); return { path: f, size: b.length, sha256: createHash('sha256').update(b).digest('hex') }; })));
  const v = node(script('design-copy.mjs'), ['verify', copy, '--list', list, '--link', 'https://example.test/a', '--slug', 'fixture', '--version', 'v1']);
  assert.equal(v.status, 0, v.stderr);
  const srv = spawn(process.execPath, [script('serve-design.mjs'), copy], { stdio: ['ignore', 'pipe', 'inherit'] });
  try {
    const base = await new Promise((resolve) => srv.stdout.once('data', (d) => resolve(String(d).split('\n')[0])));
    const o = join(tmp(), 'set');
    const r = node(script('render-board.mjs'), [`${base}/project/Board-375.dc.html`, '375', o, `cde-test-s-${process.pid}`, '--version', 'v1'], { env: { ...process.env, PLAYWRIGHT_CLI_BIN: cli } });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const heading = JSON.parse(readFileSync(join(o, 'inventory.json'), 'utf8')).elements.find((e) => e.label === 'heading:Sample board');
    assert.ok(heading, 'the board rendered');
    assert.equal(heading.color, 'rgb(1, 2, 3)', 'the runtime and the project stylesheet both loaded');
  } finally {
    srv.kill();
  }
});

test('inventory.pw.js is inventory.js inside its run-code wrapper', () => {
  const body = readFileSync(join(SCRIPTS, 'inventory.js'), 'utf8').trimEnd().split('\n');
  const pw = readFileSync(join(SCRIPTS, 'inventory.pw.js'), 'utf8').trimEnd().split('\n');
  assert.deepEqual(pw.slice(2, -1), body.slice(1, -1));
  assert.equal(pw.at(-1), '})())');
});

test('real browser: repeated elements keep their label clean; a changed number is a name difference', { skip, timeout: 120000 }, async () => {
  const dir = tmp();
  const page = (body) => `<!doctype html><meta charset="utf-8"><body style="margin:0">${body}`;
  writeFileSync(join(dir, 'dup.html'), page('<button>Quantity</button><button>Quantity</button><p>Order #12</p>'));
  writeFileSync(join(dir, 'moved.html'), page('<button>Quantity</button><button>Quantity</button><p>Order #13</p>'));
  const srv = spawn(process.execPath, [script('serve-design.mjs'), dir], { stdio: ['ignore', 'pipe', 'inherit'] });
  try {
    const base = await new Promise((resolve) => srv.stdout.once('data', (d) => resolve(String(d).split('\n')[0])));
    const realEnv = { ...process.env, PLAYWRIGHT_CLI_BIN: cli };
    const outs = ['dup', 'moved'].map((n) => join(tmp(), n));
    for (const o of outs) {
      const r = node(script('render-board.mjs'), [`${base}/${o.endsWith('dup') ? 'dup' : 'moved'}.html`, '375', o, `cde-test-n-${process.pid}`, '--version', 'v1'], { env: realEnv });
      assert.equal(r.status, 0, r.stdout + r.stderr);
    }
    const inv = JSON.parse(readFileSync(join(outs[0], 'inventory.json'), 'utf8'));
    const buttons = inv.elements.filter((e) => e.label === 'button:Quantity');
    assert.deepEqual(buttons.map((e) => e.occurrence), [1, 2]);
    assert.ok(inv.elements.every((e) => !e.label.includes('#2')));
    const c = JSON.parse(node(script('compare.mjs'), outs.map((o) => join(o, 'inventory.json'))).stdout);
    assert.deepEqual(c.differences.map((d) => d.property), ['accessible name']);
  } finally {
    srv.kill();
  }
});

test('real browser: a card that holds only child text is a box whose border change is a difference', { skip, timeout: 120000 }, async () => {
  const dir = tmp();
  const page = (border) => `<!doctype html><meta charset="utf-8"><body style="margin:0"><div style="display:flex;flex-direction:column;gap:8px;padding:12px;border:${border};border-radius:8px;background:#fff"><h2>Card title</h2><p>Card text</p></div><div style="width:40px;height:40px;background:#f00"></div>`;
  writeFileSync(join(dir, 'card-a.html'), page('1px solid #ccc'));
  writeFileSync(join(dir, 'card-b.html'), page('2px solid #c00'));
  const srv = spawn(process.execPath, [script('serve-design.mjs'), dir], { stdio: ['ignore', 'pipe', 'inherit'] });
  try {
    const base = await new Promise((resolve) => srv.stdout.once('data', (d) => resolve(String(d).split('\n')[0])));
    const realEnv = { ...process.env, PLAYWRIGHT_CLI_BIN: cli };
    const outs = ['card-a', 'card-b'].map((n) => join(tmp(), n));
    for (const o of outs) {
      const r = node(script('render-board.mjs'), [`${base}/${o.endsWith('card-a') ? 'card-a' : 'card-b'}.html`, '375', o, `cde-test-c-${process.pid}`, '--version', 'v1'], { env: realEnv });
      assert.equal(r.status, 0, r.stdout + r.stderr);
    }
    const inv = JSON.parse(readFileSync(join(outs[0], 'inventory.json'), 'utf8'));
    const box = inv.elements.find((e) => e.label === 'box:Card title');
    assert.ok(box, inv.elements.map((e) => e.label).join(', '));
    assert.match(box.border, /^1px solid rgb\(204, 204, 204\)( \| 1px solid rgb\(204, 204, 204\)){3}$/);
    assert.equal(box.radius, '8px');
    assert.ok(inv.elements.every((e) => e.label !== 'box:'), 'a painted box with no text has no stable label and is not listed');
    const c = JSON.parse(node(script('compare.mjs'), outs.map((o) => join(o, 'inventory.json'))).stdout);
    assert.ok(c.differences.some((d) => d.element === 'box:Card title' && d.property === 'border'), JSON.stringify(c.differences));
  } finally {
    srv.kill();
  }
});
