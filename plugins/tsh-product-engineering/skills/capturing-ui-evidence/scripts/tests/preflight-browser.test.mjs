// preflight-browser.mjs: a fake old CLI always runs; the real-browser case is skipped without a binary.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SCRIPTS, node, realCli, script, tmp } from './helpers.mjs';

const secrets = Object.fromEntries(readFileSync(join(SCRIPTS, 'fixtures', 'login', 'secrets.env'), 'utf8').trim().split('\n')
  .map((l) => { const [k, ...v] = l.split('='); return [k, v.join('=').replace(/^'|'$/g, '')]; }));

test('a CLI older than the minimum and without the colour-scheme command fails the first checks', () => {
  const dir = tmp();
  const bin = join(dir, 'old-cli.mjs');
  writeFileSync(bin, `#!/usr/bin/env node
const a = process.argv.slice(2);
if (a[0] === '--version') console.log('0.1.18');
else if (a[0] === '--help') console.log('Core:\\n  open [url]   open the browser\\n  close   close the browser');
else { console.error('unavailable'); process.exit(1); }
`);
  chmodSync(bin, 0o755);
  const r = node(script('preflight-browser.mjs'), [], { env: { ...process.env, PLAYWRIGHT_CLI_BIN: bin }, cwd: dir, timeout: 60000 });
  assert.equal(r.status, 1);
  assert.match(r.stdout, new RegExp(`^ok   binary: ${bin.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'm'));
  assert.match(r.stdout, /^FAIL version: 0\.1\.18 is older than the minimum 0\.1\.26/m);
  assert.match(r.stdout, /^FAIL commands: missing: .*set-color-scheme/m);
  assert.match(r.stdout, /^FAIL secrets file/m);
});

const cli = realCli();
const version = cli ? spawnSync(cli, ['--version'], { encoding: 'utf8' }).stdout.trim().split('\n').at(-1) : '';
const skip = !cli ? 'no playwright-cli binary found (set PLAYWRIGHT_CLI_BIN)'
  : version.localeCompare('0.1.26', undefined, { numeric: true }) < 0 ? `playwright-cli ${version} is older than 0.1.26 (set PLAYWRIGHT_CLI_BIN)` : false;

test('real browser: every check passes and the fixture password is in no captured output', { skip, timeout: 180000 }, () => {
  const r = node(script('preflight-browser.mjs'), [], { env: { ...process.env, PLAYWRIGHT_CLI_BIN: cli }, cwd: tmp() });
  const out = r.stdout + r.stderr;
  assert.equal(r.status, 0, out);
  assert.deepEqual(out.trim().split('\n').map((l) => l.split(':')[0]),
    ['ok   binary', 'ok   version', 'ok   commands', 'ok   secrets file', 'ok   colour scheme', 'ok   video']);
  for (const value of Object.values(secrets)) assert.ok(!out.includes(value), 'a fixture secret value appeared in the output');
});
