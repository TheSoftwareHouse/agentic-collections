#!/usr/bin/env node
// The local copy of a Claude Design export: `.claude-design/<slug>@<version>/` in the repo.
//   verify <copy-dir> --list <file-list.json> --link <url> --slug <slug> --version <v> [--from <saved-root>]
//     with --from, first copies exactly the listed files from <saved-root>/<path> (where the connector
//     saved them) into <copy-dir>/<path>; it refuses, writing nothing, a listed path that leaves
//     <saved-root>, is a symlink or sits under one, or is missing there, and on any later failure
//     deletes what it created. Then it compares the saved files with the connector's file list, writes SOURCE.md (link,
//     slug, version, date, sha256 per file), writes `.claude-design/.gitignore` (`*`, which
//     ignores the folder and itself in every clone) and adds `/.claude-design/` to the clone's
//     info/exclude. Safe to run again.
//   import <src-dir> <copy-dir> [--slug <slug>] [--version <v>] [--link <url>]
//     for a local export folder: copies it into <copy-dir>, builds the file list from the copied
//     files, then does what `verify` does. The slug defaults to the folder name, the version to
//     `local`. SOURCE.md records the import date and the folder's name, never its path. The
//     source folder is only read.
//   remove <copy-dir>
//     deletes the copy, and `.claude-design/` too once only its .gitignore is left.
// All three refuse, before writing anything, a <copy-dir> that is not a directory directly
// under `<git-root>/.claude-design/`.
// The file list is a JSON array (or {"files": [...]}) of paths relative to <copy-dir>,
// each a string or {"path": "...", "size": <bytes>, "sha256": "<hex>"} as the connector lists
// them; a listed size or sha256 must match the saved file, other fields are ignored.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { appendFileSync, copyFileSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, posix, relative, resolve } from 'node:path';

const EXCLUDE_LINE = '/.claude-design/';

function usage(code = 2) {
  console.error('usage: design-copy.mjs verify <copy-dir> --list <file-list.json> --link <url> --slug <slug> --version <v> [--from <saved-root>]\n       design-copy.mjs import <src-dir> <copy-dir> [--slug <slug>] [--version <v>] [--link <url>]\n       design-copy.mjs remove <copy-dir>');
  process.exit(code);
}

// `<git-root>/.claude-design` of the repository holding `dir`, or undefined outside git.
function designRoot(dir) {
  try {
    const top = execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
    return join(realpathSync(top), '.claude-design');
  } catch {
    return undefined;
  }
}

// The path `p` with its existing part resolved through symlinks; the rest need not exist yet.
function realish(p) {
  const rest = [];
  let cur = resolve(p);
  while (!existsSync(cur)) { rest.unshift(basename(cur)); const up = dirname(cur); if (up === cur) break; cur = up; }
  return join(realpathSync(cur), ...rest);
}

// Exits unless `copy` (existing or not) would sit directly under `<git-root>/.claude-design/`.
function guardCopy(copy, verb) {
  let probe = dirname(resolve(copy));
  while (!existsSync(probe) && dirname(probe) !== probe) probe = dirname(probe);
  const root = designRoot(probe);
  const placement = () => { console.error(`refusing to ${verb} ${copy}: the copy must be a directory directly under <git-root>/.claude-design/`); process.exit(1); };
  if (!root) {
    // A symlinked .claude-design can point out of the repository: judge by the path as written.
    for (let up = dirname(probe); up !== dirname(up); up = dirname(up)) if (existsSync(up) && designRoot(up)) placement();
    console.error(`${copy} is not inside a git repository: the copy must sit in the repo's .claude-design/ folder`);
    process.exit(1);
  }
  const isLink = existsSync(copy) && lstatSync(copy).isSymbolicLink();
  if (isLink || realish(dirname(resolve(copy))) !== root) placement();
  return root;
}

function walk(dir, base = dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = join(dir, d.name);
    return d.isDirectory() ? walk(p, base) : [relative(base, p).split('\\').join('/')];
  });
}

function readList(file) {
  const raw = JSON.parse(readFileSync(file, 'utf8'));
  const items = Array.isArray(raw) ? raw : raw.files;
  if (!Array.isArray(items)) throw new Error(`${file}: expected a JSON array of files`);
  return items.map((i) => (typeof i === 'string' ? { path: i } : i)).map((i) => ({ ...i, path: posix.normalize(String(i.path).replace(/^\.\//, '')) }));
}

// verify --from: copies the listed files out of the connector's save folder, refusing before any write.
function placeFrom(copy, opts) {
  for (const k of ['link', 'list', 'slug', 'version']) if (!opts[k]) usage();
  const root = guardCopy(copy, 'verify');
  const listed = readList(opts.list);
  let base;
  try { base = realpathSync(opts.from); } catch { base = undefined; }
  if (!base || !statSync(base).isDirectory()) { console.error(`saved root not found: ${opts.from}`); process.exit(1); }
  const refusals = [];
  for (const { path } of listed) {
    if (posix.isAbsolute(path) || path === '..' || path.startsWith('../')) { refusals.push(`refusing to copy ${path}: it leaves the saved root`); continue; }
    let cur = base;
    let problem;
    for (const part of path.split('/')) {
      cur = join(cur, part);
      let st;
      try { st = lstatSync(cur); } catch { problem = `missing in the saved root: ${path}`; break; }
      if (st.isSymbolicLink()) { problem = `refusing to copy ${path}: it is a symlink or sits under one`; break; }
    }
    if (!problem && !lstatSync(cur).isFile()) problem = `not a file in the saved root: ${path}`;
    if (problem) refusals.push(problem);
  }
  if (refusals.length) { console.error(refusals.join('\n')); process.exit(1); }
  const madeRoot = !existsSync(root);
  const madeCopy = !existsSync(copy);
  process.on('exit', (code) => {
    if (code === 0) return;
    if (madeRoot) rmSync(root, { recursive: true, force: true });
    else if (madeCopy) rmSync(copy, { recursive: true, force: true });
  });
  for (const { path } of listed) {
    mkdirSync(dirname(join(copy, path)), { recursive: true });
    copyFileSync(join(base, path), join(copy, path));
  }
}

function verify(copy, opts) {
  for (const k of [opts.imported ? 'localName' : 'link', 'list', 'slug', 'version']) if (!opts[k]) usage();
  if (opts.from && !opts.imported) placeFrom(copy, opts);
  if (!existsSync(copy) || !statSync(copy).isDirectory()) {
    console.error(`copy directory not found: ${copy}`);
    process.exit(1);
  }
  guardCopy(copy, 'verify');
  const listed = readList(opts.list);
  let exclude;
  try {
    exclude = resolve(copy, execFileSync('git', ['rev-parse', '--git-path', 'info/exclude'], { cwd: copy, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim());
  } catch {
    console.error(`${copy} is not inside a git repository: the copy must sit in the repo's .claude-design/ folder`);
    process.exit(1);
  }
  const problems = [];
  const hashes = [];
  for (const { path, size, sha256 } of listed) {
    const abs = resolve(copy, path);
    if (relative(copy, abs).startsWith('..')) { problems.push(`outside the copy: ${path}`); continue; }
    if (!existsSync(abs) || !statSync(abs).isFile()) { problems.push(`missing: ${path}`); continue; }
    const data = readFileSync(abs);
    if (size !== undefined && data.length !== size) problems.push(`size differs: ${path} (listed ${size}, saved ${data.length})`);
    const hash = createHash('sha256').update(data).digest('hex');
    if (sha256 !== undefined && String(sha256).toLowerCase() !== hash) problems.push(`sha256 differs: ${path} (listed ${sha256}, saved ${hash})`);
    hashes.push([path, hash]);
  }
  const wanted = new Set(listed.map((i) => i.path));
  const list = relative(copy, resolve(opts.list)).split('\\').join('/');
  for (const f of walk(copy)) if (f !== 'SOURCE.md' && f !== list && !wanted.has(f)) problems.push(`not in the file list: ${f}`);
  if (problems.length) {
    console.error(`${problems.length} problem(s):\n${problems.map((p) => `- ${p}`).join('\n')}`);
    process.exit(1);
  }
  hashes.sort(([a], [b]) => (a < b ? -1 : 1));
  const date = new Date().toISOString().slice(0, 10);
  writeFileSync(join(copy, 'SOURCE.md'), [
    '# Claude Design export', '',
    ...(opts.imported ? [`- Source: local folder ${opts.localName}`] : []),
    ...(opts.link ? [`- Link: ${opts.link}`] : []),
    `- Slug: ${opts.slug}`, `- Version: ${opts.version}`,
    opts.imported ? `- Imported: ${date}` : `- Downloaded: ${date}`, '',
    '## Files (sha256)', '', ...hashes.map(([p, h]) => `- ${p}  ${h}`), '',
  ].join('\n'));
  writeFileSync(join(dirname(copy), '.gitignore'), '*\n');
  mkdirSync(dirname(exclude), { recursive: true });
  const current = existsSync(exclude) ? readFileSync(exclude, 'utf8') : '';
  if (!current.split('\n').includes(EXCLUDE_LINE)) appendFileSync(exclude, `${current && !current.endsWith('\n') ? '\n' : ''}${EXCLUDE_LINE}\n`);
  console.log(`OK: ${hashes.length} files verified, SOURCE.md written, ${EXCLUDE_LINE} excluded in ${exclude}`);
}

function remove(copy) {
  if (!existsSync(copy)) { console.log(`nothing to remove: ${copy}`); return; }
  const parent = realpathSync(dirname(copy));
  if (lstatSync(copy).isSymbolicLink() || !lstatSync(copy).isDirectory() || parent !== designRoot(parent)) {
    console.error(`refusing to remove ${copy}: only a directory directly under <git-root>/.claude-design/ can be removed`);
    process.exit(1);
  }
  rmSync(join(parent, basename(copy)), { recursive: true });
  if (readdirSync(parent).join() === '.gitignore') rmSync(parent, { recursive: true });
  console.log(`removed ${copy}`);
}

function importLocal(src, copy, opts) {
  if (!existsSync(src) || !statSync(src).isDirectory()) { console.error(`source folder not found: ${src}`); process.exit(1); }
  if (existsSync(copy)) { console.error(`${copy} already exists: remove it first`); process.exit(1); }
  const root = guardCopy(copy, 'import into');
  const realSrc = realpathSync(src);
  if (relative(root, realSrc).split(/[\\/]/)[0] !== '..') { console.error(`${src} is already inside .claude-design/: verify it instead of importing`); process.exit(1); }
  if (relative(realSrc, realish(copy)).split(/[\\/]/)[0] !== '..') { console.error(`refusing to import ${src}: the copy ${copy} would sit inside the folder being copied; pass the export's own folder`); process.exit(1); }
  const links = readdirSync(src, { recursive: true, withFileTypes: true }).filter((d) => d.isSymbolicLink());
  if (links.length) { console.error(`refusing to import: symlink in the source folder: ${links.map((d) => join(d.parentPath ?? d.path, d.name)).join(', ')}`); process.exit(1); }
  const madeRoot = !existsSync(root);
  mkdirSync(root, { recursive: true });
  try {
    cpSync(src, copy, { recursive: true });
  } catch (e) {
    rmSync(copy, { recursive: true, force: true });
    if (madeRoot) rmSync(root, { recursive: true, force: true });
    console.error(`could not copy ${src} into ${copy}: ${e.message.split('\n')[0]}`);
    process.exit(1);
  }
  const tmpList = mkdtempSync(join(tmpdir(), 'design-copy-'));
  process.on('exit', () => rmSync(tmpList, { recursive: true, force: true }));
  const list = join(tmpList, 'file-list.json');
  writeFileSync(list, JSON.stringify(walk(copy).filter((f) => f !== 'SOURCE.md')));
  verify(copy, { list, imported: true, localName: basename(realSrc), link: opts.link, slug: opts.slug ?? basename(realSrc), version: opts.version ?? 'local' });
}

const [cmd, dir, ...more] = process.argv.slice(2);
if (!dir) usage();
const positional = cmd === 'import' ? [more.shift()] : [];
if (positional.some((p) => p === undefined)) usage();
const rest = more;
const opts = {};
for (let i = 0; i < rest.length; i += 2) {
  if (!rest[i].startsWith('--') || rest[i + 1] === undefined) usage();
  opts[rest[i].slice(2)] = rest[i + 1];
}
if (cmd === 'verify') verify(resolve(dir), opts);
else if (cmd === 'import') importLocal(resolve(dir), resolve(positional[0]), opts);
else if (cmd === 'remove') remove(resolve(dir));
else usage();
