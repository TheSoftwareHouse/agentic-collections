#!/usr/bin/env node
// Static server for a downloaded Claude Design export: 127.0.0.1 only, files inside
// <export-dir> only. The first stdout line is the base URL.
// Usage: node serve-design.mjs <export-dir> [port]   (no port: a free one)
import { createServer } from 'node:http';
import { existsSync, realpathSync, statSync, createReadStream } from 'node:fs';
import { extname, resolve, sep } from 'node:path';
import { pipeline } from 'node:stream';

// The board pages load `./support.js`. A connector download ships that runtime as
// artifact-type/dc-runtime.js; a downloaded export folder may ship its own support.js,
// which is then served as is. Inferred from the observed layouts, not documented.
// This is the one place that knows it.
const RUNTIME_FILE = 'artifact-type/dc-runtime.js';
const RUNTIME_URLS = new Set(['/support.js', '/project/support.js']);

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.woff': 'font/woff', '.woff2': 'font/woff2', '.otf': 'font/otf', '.ttf': 'font/ttf',
};

const [dirArg, portArg] = process.argv.slice(2);
if (!dirArg || (portArg !== undefined && !/^\d+$/.test(portArg))) {
  console.error('usage: node serve-design.mjs <export-dir> [port]');
  process.exit(2);
}
if (!existsSync(dirArg) || !statSync(dirArg).isDirectory()) {
  console.error(`not a directory: ${dirArg}`);
  process.exit(1);
}
const root = realpathSync(resolve(dirArg));

function fileFor(urlPath) {
  let p;
  try { p = decodeURIComponent(urlPath); } catch { return null; }
  if (p.includes('\0')) return null;
  if (RUNTIME_URLS.has(p) && !existsSync(resolve(root, `.${p}`))) p = `/${RUNTIME_FILE}`;
  const target = resolve(root, `.${p}`);
  if (target !== root && !target.startsWith(root + sep)) return null;
  if (!existsSync(target)) return null;
  const real = realpathSync(target);
  if (real !== root && !real.startsWith(root + sep)) return null;
  return statSync(real).isFile() ? real : null;
}

const plain = (res, status, text) => res.writeHead(status, { 'content-type': 'text/plain' }).end(text);

const server = createServer((req, res) => {
  let pathname;
  try { pathname = new URL(req.url, 'http://x').pathname; } catch { plain(res, 400, 'bad request'); return; }
  const file = req.method === 'GET' || req.method === 'HEAD' ? fileFor(pathname) : null;
  if (!file) { plain(res, 404, 'not found'); return; }
  const headers = { 'content-type': TYPES[extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' };
  if (req.method === 'HEAD') { res.writeHead(200, headers).end(); return; }
  const stream = createReadStream(file);
  // The status is sent once the file has opened, so an unreadable file can still answer 500.
  stream.on('open', () => { res.writeHead(200, headers); pipeline(stream, res, () => {}); });
  stream.on('error', () => { if (res.headersSent) res.destroy(); else plain(res, 500, 'cannot read file'); });
});
server.listen(portArg ? Number(portArg) : 0, '127.0.0.1', () => {
  console.log(`http://127.0.0.1:${server.address().port}`);
});
