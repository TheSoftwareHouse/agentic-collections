#!/usr/bin/env node
// Runs one playwright-cli command and writes its standard output to a file, in place of a shell
// `> file` redirection, which an agent's Commands block does not allow.
//   cli-to-file.mjs <out-file> <playwright-cli arguments…>
//   e.g. cli-to-file.mjs <iteration>/a11y-snapshot.yml --raw snapshot -s <session>
// The binary is the one preflight-browser.mjs tested (PLAYWRIGHT_CLI_BIN, else playwright-cli on
// PATH, else npx). Creates the file's folder. On a failed command it writes nothing, prints the
// command and its output, and exits with the command's status (1 when it did not start).
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { resolveBinary } from './playwright-cli.mjs';

const [outArg, ...cliArgs] = process.argv.slice(2);
if (!outArg || cliArgs.length === 0) {
  console.error('usage: cli-to-file.mjs <out-file> <playwright-cli arguments…>');
  process.exit(2);
}
const out = resolve(outArg);
const [bin, ...base] = resolveBinary();
const r = spawnSync(bin, [...base, ...cliArgs], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
if (r.error || r.status !== 0) {
  console.error(`command failed: ${[bin, ...base, ...cliArgs].join(' ')}\n${r.error ? r.error.message : ''}${r.stdout || ''}${r.stderr || ''}`);
  process.exit(r.status || 1);
}
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, r.stdout);
console.log(`wrote ${out} (${Buffer.byteLength(r.stdout)} bytes)`);
