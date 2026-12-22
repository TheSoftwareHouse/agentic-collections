#!/usr/bin/env node
// Opens a named playwright-cli session with the secrets file in its environment, so a
// credential is filled by its variable's name and never typed by value, and sets the colour scheme.
// usage: open-session.mjs --session <name> [--secrets <file>] [--theme light|dark]
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fail, resolveBinary } from './playwright-cli.mjs';

const USAGE = 'usage: open-session.mjs --session <name> [--secrets <file>] [--theme light|dark]';

// Variable names and values of a dotenv file; quotes around a value are stripped.
export function parseDotenv(text) {
  const entries = [];
  for (const line of text.split('\n')) {
    const m = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (!m) continue;
    let value = m[2];
    if (/^(['"]).*\1$/.test(value)) value = value.slice(1, -1);
    entries.push([m[1], value]);
  }
  return entries;
}

export function isTrackedByGit(file) {
  return spawnSync('git', ['-C', dirname(file), 'ls-files', '--error-unmatch', basename(file)], { stdio: 'ignore' }).status === 0;
}

// Every value replaced by its name, in case a tool echoes one.
export function redact(text, entries) {
  let out = text;
  for (const [name, value] of entries) if (value) out = out.split(value).join(`<secret>${name}</secret>`);
  return out;
}

function parseArgs(argv) {
  const opts = {};
  for (let i = 0; i < argv.length; i += 2) {
    const key = argv[i];
    if (!['--session', '--secrets', '--theme'].includes(key) || argv[i + 1] === undefined) fail(USAGE);
    opts[key.slice(2)] = argv[i + 1];
  }
  if (!opts.session) fail(USAGE);
  if (opts.theme && !['light', 'dark'].includes(opts.theme)) fail(`--theme must be light or dark\n${USAGE}`);
  return opts;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const env = { ...process.env };
  delete env.PLAYWRIGHT_MCP_SECRETS_FILE;
  let entries = [];
  if (opts.secrets) {
    const file = resolve(opts.secrets);
    if (!existsSync(file)) fail(`secrets file not found: ${file}`);
    if (isTrackedByGit(file)) fail(`refusing ${file}: git tracks it, so its values are in the history. Untrack it (git rm --cached) and ignore it.`);
    entries = parseDotenv(readFileSync(file, 'utf8'));
    env.PLAYWRIGHT_MCP_SECRETS_FILE = file;
  }
  const [bin, ...base] = resolveBinary();
  const run = (args) => {
    const r = spawnSync(bin, [...base, `-s=${opts.session}`, ...args], { encoding: 'utf8', env, maxBuffer: 64 * 1024 * 1024 });
    if (r.error || r.status !== 0) fail(redact(`command failed: ${args[0]}\n${r.error ? r.error.message : ''}${r.stdout || ''}${r.stderr || ''}`, entries));
  };
  run(['open']);
  if (opts.theme) run(['set-color-scheme', opts.theme]);
  const names = entries.map(([name]) => name);
  console.log(`session ${opts.session} open${opts.theme ? `, colour scheme ${opts.theme}` : ''}${names.length ? `; fill these by name: ${names.join(', ')}` : ''}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
