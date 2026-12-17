import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chmodSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { join } from 'node:path';
import { FIXTURE_EXPORT, script, tmp } from './helpers.mjs';

let proc;
let base;
before(async () => {
  const outer = tmp();
  writeFileSync(join(outer, 'secret.txt'), 'secret');
  const dir = join(outer, 'export');
  mkdirSync(dir);
  writeFileSync(join(dir, 'a.woff2'), 'f');
  writeFileSync(join(dir, 'locked.css'), 'x');
  chmodSync(join(dir, 'locked.css'), 0o000);
  symlinkSync(join(outer, 'secret.txt'), join(dir, 'link.txt'));
  for (const f of ['project/Board-375.dc.html', 'artifact-type/dc-runtime.js']) {
    mkdirSync(join(dir, f, '..'), { recursive: true });
    writeFileSync(join(dir, f), readFileSync(join(FIXTURE_EXPORT, f)));
  }
  proc = spawn(process.execPath, [script('serve-design.mjs'), dir], { stdio: ['ignore', 'pipe', 'inherit'] });
  base = await new Promise((resolve) => proc.stdout.once('data', (d) => resolve(String(d).split('\n')[0])));
});
after(() => proc.kill());

// Raw request, so ".." segments reach the server unchanged.
const get = (path) => new Promise((resolve, reject) => {
  const { port } = new URL(base);
  request({ host: '127.0.0.1', port, path }, (res) => {
    const chunks = [];
    res.on('data', (c) => chunks.push(c));
    res.on('end', () => resolve({ status: res.statusCode, type: res.headers['content-type'], body: Buffer.concat(chunks).toString() }));
  }).on('error', reject).end();
});

test('the first stdout line is the base URL on 127.0.0.1', () => {
  assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/);
});

test('serves files with the right content type', async () => {
  const board = await get('/project/Board-375.dc.html');
  assert.equal(board.status, 200);
  assert.match(board.type, /^text\/html/);
  assert.match(board.body, /Sample board/);
  assert.equal((await get('/a.woff2')).type, 'font/woff2');
});

test('/support.js and /project/support.js are the runtime', async () => {
  const runtime = readFileSync(join(FIXTURE_EXPORT, 'artifact-type/dc-runtime.js'), 'utf8');
  for (const p of ['/support.js', '/project/support.js']) {
    const r = await get(p);
    assert.equal(r.status, 200, p);
    assert.match(r.type, /^text\/javascript/);
    assert.equal(r.body, runtime);
  }
});

test('path traversal, encoded traversal and symlinks out of the directory are refused', async () => {
  for (const p of ['/../secret.txt', '/project/../../secret.txt', '/%2e%2e/secret.txt', '/..%2fsecret.txt', '/link.txt']) {
    const r = await get(p);
    assert.equal(r.status, 404, p);
    assert.doesNotMatch(r.body, /secret/);
  }
  assert.equal((await get('/missing.html')).status, 404);
});

test('a malformed request URL is a 400 and the server keeps serving', async () => {
  assert.equal((await get('//[')).status, 400);
  assert.equal((await get('/a.woff2')).status, 200);
});

test('an unreadable file is a 500 and the server keeps serving', async (t) => {
  if (process.getuid?.() === 0) return t.skip('root reads any file');
  assert.equal((await get('/locked.css')).status, 500);
  assert.equal((await get('/a.woff2')).status, 200);
});

test('an export that ships its own support.js (a downloaded folder) is served as is', async () => {
  const dir = join(tmp(), 'export');
  mkdirSync(join(dir, 'project'), { recursive: true });
  writeFileSync(join(dir, 'project/Board-375.dc.html'), readFileSync(join(FIXTURE_EXPORT, 'project/Board-375.dc.html')));
  writeFileSync(join(dir, 'project/support.js'), '/* own runtime */');
  writeFileSync(join(dir, 'support.js'), '/* root runtime */');
  const p = spawn(process.execPath, [script('serve-design.mjs'), dir], { stdio: ['ignore', 'pipe', 'inherit'] });
  try {
    const url = await new Promise((resolve) => p.stdout.once('data', (d) => resolve(String(d).split('\n')[0])));
    const body = async (path) => {
      const r = await fetch(url + path);
      return [r.status, await r.text()];
    };
    assert.deepEqual(await body('/project/support.js'), [200, '/* own runtime */']);
    assert.deepEqual(await body('/support.js'), [200, '/* root runtime */']);
  } finally {
    p.kill();
  }
});
