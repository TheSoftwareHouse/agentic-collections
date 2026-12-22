#!/usr/bin/env node
// Once per task, before the first capture delegation: proves the installed playwright-cli can do
// what the flow needs. Prints one line per check, `ok` or `FAIL`; exits 1 when any check fails.
// The first line, `binary`, names the playwright-cli it tested (PLAYWRIGHT_CLI_BIN, else the one on
// PATH, else npx): agents run that binary, which may differ from a bare `playwright-cli`.
// usage: preflight-browser.mjs
import { spawn } from 'node:child_process';
import { accessSync, constants, cpSync, existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { delimiter, dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseDotenv, redact } from './open-session.mjs';
import { MIN_VERSION, resolveBinary, versionAtLeast } from './playwright-cli.mjs';

const COMMANDS = ['open', 'close', 'goto', 'fill', 'click', 'snapshot', 'screenshot', 'eval', 'run-code', 'resize', 'find', 'console', 'requests',
  'state-save', 'state-load', 'set-color-scheme', 'video-start', 'video-stop', 'video-chapter', 'video-show-actions'];
const HERE = dirname(fileURLToPath(import.meta.url));
const FIXTURE = join(HERE, 'fixtures', 'login');

const [bin, ...base] = resolveBinary();

// The absolute path of a command found on PATH, or the command itself when it is not there.
function onPath(name) {
  if (isAbsolute(name) || name.includes('/')) return resolve(name);
  for (const dir of (process.env.PATH || '').split(delimiter).filter(Boolean)) {
    try { accessSync(join(dir, name), constants.X_OK); return join(dir, name); } catch { /* next */ }
  }
  return name;
}
const work = realpathSync(mkdtempSync(join(tmpdir(), 'preflight-')));
const session = `preflight-${process.pid}`;
const secretsFile = join(work, 'secrets.env');
cpSync(join(FIXTURE, 'secrets.env'), secretsFile);
const secrets = parseDotenv(readFileSync(secretsFile, 'utf8'));
const secretValue = Object.fromEntries(secrets);
let captured = ''; // stdout and stderr of every command run in the secrets session

// Asynchronous: the fixture server lives in this process and must answer the browser meanwhile.
function exec(file, args, { secretsSession = false } = {}) {
  return new Promise((resolve) => {
    const child = spawn(file, args, { cwd: work, env: process.env });
    // `text` in arrival order; `out` and `err` apart, for a value or an error message on its own.
    let text = '';
    let out = '';
    let err = '';
    child.stdout.on('data', (c) => { text += c; out += c; });
    child.stderr.on('data', (c) => { text += c; err += c; });
    child.on('error', (e) => { text += e.message; err += e.message; });
    child.on('close', (status) => {
      if (secretsSession) captured += text;
      resolve({ status, text, out, err });
    });
  });
}
const cli = (args, opts) => exec(bin, [...base, ...args], opts);
const inSession = (args, opts) => cli([`-s=${session}`, ...args], opts);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// One line for a FAIL: a CLI that rejects a command may print its whole --help first, so keep
// the first line (what failed) and the last (the CLI's error).
function oneLine(text) {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  return lines.length > 1 ? `${lines[0]} … ${lines.at(-1)}` : (lines[0] ?? '');
}

const results = [];
async function check(name, fn) {
  try {
    results.push({ name, detail: await fn() });
  } catch (e) {
    results.push({ name, error: oneLine(redact(String(e.message), secrets)) });
  }
}

// A page that records, server side, whether the submitted values equal the fixture's; it echoes nothing.
function startFixtureServer() {
  const login = { submitted: false, emailOk: false, passwordOk: false };
  const server = createServer((req, res) => {
    if (req.method === 'POST' && req.url === '/login') {
      let body = '';
      req.on('data', (c) => { body += c; });
      req.on('end', () => {
        const sent = JSON.parse(body);
        Object.assign(login, { submitted: true, emailOk: sent.email === secretValue.TSH_UI_LOGIN_EMAIL, passwordOk: sent.password === secretValue.TSH_UI_LOGIN_PASSWORD });
        res.writeHead(204).end();
      });
      return;
    }
    res.writeHead(200, { 'content-type': 'text/html' }).end(readFileSync(join(FIXTURE, 'index.html')));
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, login, url: `http://127.0.0.1:${server.address().port}/` })));
}

await check('binary', async () => {
  const path = onPath(bin);
  if (!existsSync(path)) throw new Error(`${[bin, ...base].join(' ')} not found; install playwright-cli or set PLAYWRIGHT_CLI_BIN`);
  return [path, ...base].join(' ');
});

await check('version', async () => {
  const r = await cli(['--version']);
  const v = r.text.trim().split('\n').at(-1);
  if (r.status !== 0 || !/^\d+\.\d+\.\d+$/.test(v)) throw new Error(`cannot read the version: ${r.text.trim()}`);
  if (!versionAtLeast(v, MIN_VERSION)) throw new Error(`${v} is older than the minimum ${MIN_VERSION}; install a newer playwright-cli`);
  return `${v} (minimum ${MIN_VERSION})`;
});

await check('commands', async () => {
  const help = (await cli(['--help'])).text;
  const missing = COMMANDS.filter((c) => !new RegExp(`^\\s+${c}(\\s|$)`, 'm').test(help));
  if (missing.length) throw new Error(`missing: ${missing.join(', ')}`);
  return `${COMMANDS.length} commands present`;
});

const fixture = await startFixtureServer();
try {
  await check('secrets file', async () => {
    const open = await exec(process.execPath, [join(HERE, 'open-session.mjs'), '--session', session, '--secrets', secretsFile, '--theme', 'light'], { secretsSession: true });
    if (open.status !== 0) throw new Error(`open-session failed: ${redact(open.text.trim(), secrets)}`);
    await inSession(['goto', fixture.url], { secretsSession: true });
    const filled = [
      await inSession(['fill', "getByLabel('Email')", 'TSH_UI_LOGIN_EMAIL'], { secretsSession: true }),
      await inSession(['fill', "getByLabel('Password')", 'TSH_UI_LOGIN_PASSWORD'], { secretsSession: true }),
    ];
    if (filled.some((f) => f.status !== 0)) throw new Error(`fill failed: ${redact(filled.map((f) => f.text).join(' ').trim(), secrets)}`);
    if (filled.some((f) => /fill\('TSH_UI_LOGIN_/.test(f.text))) throw new Error('fill typed the literal variable name: the secrets file was not applied');
    await inSession(['click', "getByRole('button', { name: 'Sign in' })"], { secretsSession: true });
    await inSession(['snapshot'], { secretsSession: true });
    for (let i = 0; i < 50 && !fixture.login.submitted; i++) await sleep(100);
    if (!fixture.login.submitted) throw new Error('the fixture page received no sign-in');
    if (!fixture.login.emailOk || !fixture.login.passwordOk) throw new Error('the page received a value other than the secret (email ok: ' + fixture.login.emailOk + ', password ok: ' + fixture.login.passwordOk + ')');
    const leaked = secrets.filter(([, value]) => captured.includes(value)).map(([name]) => name);
    if (leaked.length) throw new Error(`the output showed the value of ${leaked.join(', ')}`);
    if (!captured.includes('TSH_UI_LOGIN_PASSWORD')) throw new Error('the output does not show the secret by name');
    return 'the page received the secrets; the output shows names only';
  });

  // Both ways: a headless browser is light by default, so only the switch to dark proves the command works.
  await check('colour scheme', async () => {
    // stdout only: an outdated CLI prints an update notice on stderr.
    const reads = async (scheme) => (await inSession(['--raw', 'eval', `matchMedia('(prefers-color-scheme: ${scheme})').matches`])).out.trim();
    const light = await reads('light');
    if (light !== 'true') throw new Error(`open-session --theme light did not read back light: ${light}`);
    const set = await inSession(['set-color-scheme', 'dark']);
    if (set.status !== 0) throw new Error(`set-color-scheme dark failed: ${(set.out + set.err).trim()}`);
    const dark = await reads('dark');
    if (dark !== 'true') throw new Error(`set-color-scheme dark did not switch the page to dark: ${dark}`);
    return 'light after open-session --theme light, dark after set-color-scheme dark';
  });

  await check('video', async () => {
    const file = join(work, 'preflight.mp4');
    const started = await inSession(['video-start', file]);
    if (started.status !== 0) throw new Error(`video-start failed: ${started.text.trim()}`);
    await sleep(2000);
    await inSession(['video-stop']);
    if (!existsSync(file) || statSync(file).size === 0) throw new Error('the 2-second .mp4 is missing or empty');
    return `.mp4 recorded, ${statSync(file).size} bytes`;
  });
} finally {
  await inSession(['close']);
  fixture.server.close();
  rmSync(work, { recursive: true, force: true });
}

for (const r of results) console.log(r.error ? `FAIL ${r.name}: ${r.error}` : `ok   ${r.name}: ${r.detail}`);
process.exit(results.some((r) => r.error) ? 1 : 0);
