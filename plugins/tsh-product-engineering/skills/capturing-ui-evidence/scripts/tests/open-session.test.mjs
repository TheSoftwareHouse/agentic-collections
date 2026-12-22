// open-session.mjs against a fake playwright-cli that logs its argv and the secrets-file variable.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { node, script, tmp } from './helpers.mjs';

const PASSWORD = 'fixture-pass-1234';

function fakeCli() {
  const dir = tmp();
  const bin = join(dir, 'fake-cli.mjs');
  writeFileSync(bin, `#!/usr/bin/env node
import { appendFileSync } from 'node:fs';
const a = process.argv.slice(2);
appendFileSync(process.env.FAKE_LOG, JSON.stringify({ args: a, secrets: process.env.PLAYWRIGHT_MCP_SECRETS_FILE ?? null }) + '\\n');
if (process.env.FAKE_ECHO) console.log(process.env.FAKE_ECHO);
if (process.env.FAKE_FAIL === a[1]) { console.error('boom ' + (process.env.FAKE_ECHO ?? '')); process.exit(3); }
`);
  chmodSync(bin, 0o755);
  return { bin, log: join(dir, 'log.txt') };
}
const env = (fake, extra = {}) => ({ ...process.env, PLAYWRIGHT_CLI_BIN: fake.bin, FAKE_LOG: fake.log, ...extra });
const calls = (fake) => readFileSync(fake.log, 'utf8').trim().split('\n').map((l) => JSON.parse(l));

// A git repository holding a secrets file, tracked or not.
function repoWithSecrets({ tracked }) {
  const root = tmp();
  execFileSync('git', ['init', '-q', root]);
  const file = join(root, '.env');
  writeFileSync(file, `TSH_UI_LOGIN_EMAIL=user@example.test\nTSH_UI_LOGIN_PASSWORD='${PASSWORD}'\n`);
  if (tracked) execFileSync('git', ['-C', root, 'add', '-f', '.env']);
  return file;
}

test('opens the session with the secrets file in the environment, sets the theme, names the variables', () => {
  const fake = fakeCli();
  const file = repoWithSecrets({ tracked: false });
  const r = node(script('open-session.mjs'), ['--session', 'wt-cart', '--secrets', file, '--theme', 'dark'], { env: env(fake) });
  assert.equal(r.status, 0, r.stderr);
  const [open, theme] = calls(fake);
  assert.deepEqual(open, { args: ['-s=wt-cart', 'open'], secrets: file });
  assert.deepEqual(theme.args, ['-s=wt-cart', 'set-color-scheme', 'dark']);
  assert.match(r.stdout, /TSH_UI_LOGIN_EMAIL, TSH_UI_LOGIN_PASSWORD/);
});

test('never prints a value of the secrets file, not even one the tool echoes or one in an error', () => {
  const fake = fakeCli();
  const file = repoWithSecrets({ tracked: false });
  const ok = node(script('open-session.mjs'), ['--session', 's', '--secrets', file], { env: env(fake) });
  assert.ok(!ok.stdout.includes(PASSWORD) && !ok.stderr.includes(PASSWORD));
  const bad = node(script('open-session.mjs'), ['--session', 's', '--secrets', file], { env: env(fake, { FAKE_FAIL: 'open', FAKE_ECHO: `page said ${PASSWORD}` }) });
  assert.equal(bad.status, 1);
  assert.ok(!bad.stdout.includes(PASSWORD) && !bad.stderr.includes(PASSWORD));
  assert.match(bad.stderr, /<secret>TSH_UI_LOGIN_PASSWORD<\/secret>/);
});

test('refuses a secrets file that git tracks and does not open a session', () => {
  const fake = fakeCli();
  const file = repoWithSecrets({ tracked: true });
  const r = node(script('open-session.mjs'), ['--session', 's', '--secrets', file], { env: env(fake) });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /git tracks it/);
  assert.ok(!r.stdout.includes(PASSWORD) && !r.stderr.includes(PASSWORD));
  assert.throws(() => readFileSync(fake.log), 'the CLI was never called');
});

test('accepts a secrets file outside any git repository', () => {
  const fake = fakeCli();
  const file = join(tmp(), 'secrets.env');
  writeFileSync(file, 'A=1\n');
  assert.equal(node(script('open-session.mjs'), ['--session', 's', '--secrets', file], { env: env(fake) }).status, 0);
});

test('without --secrets the variable is not passed on, even when the caller has one set', () => {
  const fake = fakeCli();
  const r = node(script('open-session.mjs'), ['--session', 's'], { env: env(fake, { PLAYWRIGHT_MCP_SECRETS_FILE: '/elsewhere/.env' }) });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(calls(fake).length, 1, 'no theme command without --theme');
  assert.equal(calls(fake)[0].secrets, null);
});

test('rejects a missing session, a bad theme, a missing file and an unknown flag', () => {
  const fake = fakeCli();
  const run = (...a) => node(script('open-session.mjs'), a, { env: env(fake) });
  assert.match(run().stderr, /usage:/);
  assert.match(run('--session', 's', '--theme', 'sepia').stderr, /light or dark/);
  assert.match(run('--session', 's', '--secrets', join(tmp(), 'nope.env')).stderr, /not found/);
  assert.match(run('--session', 's', '--other', 'x').stderr, /usage:/);
});

test('a failing open reports the command and exits 1', () => {
  const fake = fakeCli();
  const r = node(script('open-session.mjs'), ['--session', 's', '--theme', 'light'], { env: env(fake, { FAKE_FAIL: 'open' }) });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /command failed: open/);
  assert.equal(calls(fake).length, 1, 'the theme is not set after a failed open');
});
