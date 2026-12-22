// preflight-browser.mjs: a fake old CLI always runs; the real-browser case is skipped without a binary
// of the minimum version.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SCRIPTS, node, realCli, script, tmp } from './helpers.mjs';

const secrets = Object.fromEntries(readFileSync(join(SCRIPTS, 'fixtures', 'login', 'secrets.env'), 'utf8').trim().split('\n')
  .map((l) => { const [k, ...v] = l.split('='); return [k, v.join('=').replace(/^'|'$/g, '')]; }));

const CHECKS = ['binary', 'version', 'commands', 'secrets file', 'colour scheme', 'video'];

// A stand-in playwright-cli: `body` handles the arguments after any -s=<session>.
function fakeCli(body) {
  const bin = join(tmp(), 'fake-cli.mjs');
  writeFileSync(bin, `#!/usr/bin/env node\nconst a = process.argv.slice(2).filter((x) => !x.startsWith('-s='));\n${body}\n`);
  chmodSync(bin, 0o755);
  return bin;
}
const preflight = (bin) => node(script('preflight-browser.mjs'), [], { env: { ...process.env, PLAYWRIGHT_CLI_BIN: bin }, cwd: tmp(), timeout: 60000 });

test('a CLI older than the minimum and without the colour-scheme command fails the first checks, one line each', () => {
  // Like 0.1.18: an unknown command prints the whole help, then the error.
  const bin = fakeCli(`const help = 'Core:\\n  open [url]   open the browser\\n  close   close the browser\\n' + '  other   an unrelated command\\n'.repeat(80);
if (a[0] === '--version') console.log('0.1.18');
else if (a[0] === '--help') console.log(help);
else if (a[0] === 'open' || a[0] === 'close') process.exit(0);
else { console.log(help); console.error('Unknown command: ' + a[0]); process.exit(1); }`);
  const r = preflight(bin);
  assert.equal(r.status, 1);
  assert.match(r.stdout, new RegExp(`^ok   binary: ${bin.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'm'));
  assert.match(r.stdout, /^FAIL version: 0\.1\.18 is older than the minimum 0\.1\.26/m);
  assert.match(r.stdout, /^FAIL commands: missing: .*set-color-scheme/m);
  assert.match(r.stdout, /^FAIL secrets file: .*Unknown command: set-color-scheme$/m);
  assert.deepEqual(r.stdout.trim().split('\n').map((l) => l.slice(5).split(':')[0]), CHECKS, 'one line per check');
});

test('a set-color-scheme that does not switch the page fails the colour check', () => {
  // Every command succeeds; the page reads light whatever scheme was set.
  const commands = ['open', 'close', 'goto', 'fill', 'click', 'snapshot', 'screenshot', 'eval', 'run-code', 'resize', 'find', 'console',
    'requests', 'state-save', 'state-load', 'set-color-scheme', 'video-start', 'video-stop', 'video-chapter', 'video-show-actions'];
  const bin = fakeCli(`if (a[0] === '--version') console.log('0.1.26');
else if (a[0] === '--help') console.log(${JSON.stringify(commands.map((c) => `  ${c}  x`).join('\n'))});
else if (a.includes('eval')) console.log(String(a.at(-1).includes('light')));`);
  const r = preflight(bin);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /^ok   commands/m);
  assert.match(r.stdout, /^FAIL colour scheme: set-color-scheme dark did not switch the page to dark/m);
});

const { cli, skip } = realCli();

test('real browser: every check passes and the fixture password is in no captured output', { skip, timeout: 180000 }, () => {
  const r = node(script('preflight-browser.mjs'), [], { env: { ...process.env, PLAYWRIGHT_CLI_BIN: cli }, cwd: tmp() });
  const out = r.stdout + r.stderr;
  assert.equal(r.status, 0, out);
  assert.deepEqual(out.trim().split('\n').map((l) => l.split(':')[0]),
    ['ok   binary', 'ok   version', 'ok   commands', 'ok   secrets file', 'ok   colour scheme', 'ok   video']);
  for (const value of Object.values(secrets)) assert.ok(!out.includes(value), 'a fixture secret value appeared in the output');
});
