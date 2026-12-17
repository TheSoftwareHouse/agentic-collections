// cli-to-file.mjs against a fake playwright-cli.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { node, script, tmp } from './helpers.mjs';

// Prints its arguments for `--raw snapshot`, fails with status 4 for `--raw eval`.
function fakeCli() {
  const bin = join(tmp(), 'fake-cli.mjs');
  writeFileSync(bin, `#!/usr/bin/env node
const a = process.argv.slice(2);
if (a[1] === 'eval') { console.log('partial'); console.error('boom'); process.exit(4); }
console.log('- heading "Notes"\\nargs: ' + a.join(' '));
`);
  chmodSync(bin, 0o755);
  return bin;
}
const run = (args, bin) => node(script('cli-to-file.mjs'), args, { env: { ...process.env, PLAYWRIGHT_CLI_BIN: bin } });

test('writes the command\'s output to the file, creating its folder, and passes the arguments through', () => {
  const out = join(tmp(), 'iteration-1', 'a11y-snapshot.yml');
  const r = run([out, '--raw', 'snapshot', '-s', 'repo-notes'], fakeCli());
  assert.equal(r.status, 0, r.stderr);
  assert.equal(readFileSync(out, 'utf8'), '- heading "Notes"\nargs: --raw snapshot -s repo-notes\n');
  assert.match(r.stdout, /^wrote .*a11y-snapshot\.yml/);
});

test('a failing command writes nothing and exits with its status', () => {
  const out = join(tmp(), 'computed-styles.json');
  const r = run([out, '--raw', 'eval', 'x'], fakeCli());
  assert.equal(r.status, 4);
  assert.match(r.stderr, /command failed: .*--raw eval x/);
  assert.match(r.stderr, /boom/);
  assert.ok(!existsSync(out));
});

test('a binary that does not start exits 1; missing arguments exit 2', () => {
  const r = run([join(tmp(), 'x.yml'), '--raw', 'snapshot'], '/nonexistent/playwright-cli');
  assert.equal(r.status, 1);
  assert.match(r.stderr, /command failed/);
  assert.equal(run([], fakeCli()).status, 2);
  assert.equal(run([join(tmp(), 'x.yml')], fakeCli()).status, 2);
});
