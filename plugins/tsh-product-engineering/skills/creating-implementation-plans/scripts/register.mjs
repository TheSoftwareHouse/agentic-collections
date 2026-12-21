#!/usr/bin/env node
// Checks a project's UI decision register index (default `.claude/rules/ui-behaviour.md`).
//   register.mjs check [<index-path>] [--root <dir>]
// <dir> (default: the current directory) is the repository root: the index path, the
// `paths:` globs and the detail pointers are all relative to it.
//
// Index format:
//   ---
//   paths:
//     - "src/**/*.{ts,tsx}"
//   ---
//   - <decision> | <where it applies> | <YYYY-MM-DD> | `<detail file>`     (pointer optional)
//
// Every list item ("- ") in the body is a decision line; other lines are free text.
// Exit 0 and "OK", or exit 1 listing every problem.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const DEFAULT_INDEX = '.claude/rules/ui-behaviour.md';
const SKIP = new Set(['.git', 'node_modules']);

function globToRegExp(glob) {
  let out = '';
  let depth = 0;
  for (let i = 0; i < glob.length; i += 1) {
    const c = glob[i];
    if (c === '*' && glob[i + 1] === '*') {
      if (glob[i + 2] === '/') { out += '(?:.*/)?'; i += 2; } else { out += '.*'; i += 1; }
    } else if (c === '*') out += '[^/]*';
    else if (c === '?') out += '[^/]';
    else if (c === '{') { out += '(?:'; depth += 1; }
    else if (c === '}' && depth > 0) { out += ')'; depth -= 1; }
    else if (c === ',' && depth > 0) out += '|';
    else out += c.replace(/[.+^$()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${out}$`);
}

function files(dir, base = dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    if (SKIP.has(d.name)) return [];
    const p = join(dir, d.name);
    return d.isDirectory() ? files(p, base) : [relative(base, p).split('\\').join('/')];
  });
}

// A YAML scalar: a quoted string, or bare text up to a ` # comment`.
const scalar = (s) => {
  const t = s.trim();
  const q = t.match(/^(["'])(.*?)\1/);
  return q ? q[2] : t.replace(/\s+#.*$/, '').trim();
};

function frontmatterPaths(text) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!m) return { globs: null, body: text, offset: 0 };
  const body = text.slice(m[0].length);
  const offset = m[0].split(/\r?\n/).length - 1; // lines before the body, for report line numbers
  const lines = m[1].split(/\r?\n/);
  const at = lines.findIndex((l) => /^paths\s*:/.test(l));
  if (at < 0) return { globs: null, body, offset };
  const inline = lines[at].replace(/^paths\s*:/, '').trim();
  if (inline.startsWith('[')) {
    const items = inline.slice(1, inline.lastIndexOf(']')).match(/"[^"]*"|'[^']*'|[^,\s][^,]*/g) || [];
    return { globs: items.map(scalar), body, offset };
  }
  if (inline && !inline.startsWith('#')) return { globs: [scalar(inline)], body, offset };
  const globs = [];
  for (const l of lines.slice(at + 1)) {
    if (!l.trim() || l.trim().startsWith('#')) continue;
    const item = l.match(/^\s*-\s+(.+)$/);
    if (!item) break;
    globs.push(scalar(item[1]));
  }
  return { globs, body, offset };
}

function check(indexArg, root) {
  const index = resolve(root, indexArg);
  if (!existsSync(index) || !statSync(index).isFile()) return [`index not found: ${indexArg}`];
  const problems = [];
  const { globs, body, offset } = frontmatterPaths(readFileSync(index, 'utf8'));
  if (!globs || globs.length === 0) problems.push('frontmatter has no `paths:` globs');
  else {
    const all = files(root);
    for (const g of globs) if (!all.some((f) => globToRegExp(g).test(f))) problems.push(`glob matches no existing file: ${g}`);
  }
  let decisions = 0;
  body.split(/\r?\n/).forEach((line, n) => {
    const item = line.match(/^- (.*)$/);
    if (!item) return;
    decisions += 1;
    const where = `line ${offset + n + 1}`;
    const fields = item[1].split('|').map((f) => f.trim());
    if (fields.length < 3 || fields.length > 4) {
      problems.push(`${where}: expected "decision | where it applies | YYYY-MM-DD | \`pointer\`" (pointer optional), found ${fields.length} field(s)`);
      return;
    }
    const [decision, applies, date, pointer] = fields;
    if (!decision) problems.push(`${where}: empty decision`);
    if (!applies) problems.push(`${where}: empty "where it applies"`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date) {
      problems.push(`${where}: date must be a real YYYY-MM-DD, found "${date}"`);
    }
    if (pointer !== undefined) {
      const p = pointer.match(/^`([^`]+)`$/);
      if (!p) problems.push(`${where}: pointer must be one path in backticks, found "${pointer}"`);
      else if (!existsSync(resolve(root, p[1]))) problems.push(`${where}: pointer does not resolve: ${p[1]}`);
    }
  });
  if (decisions === 0) problems.push('no decision lines ("- ...") in the index');
  return problems;
}

const [cmd, ...rest] = process.argv.slice(2);
if (cmd !== 'check') {
  console.error('usage: register.mjs check [<index-path>] [--root <dir>]');
  process.exit(2);
}
let root = process.cwd();
let indexArg = DEFAULT_INDEX;
for (let i = 0; i < rest.length; i += 1) {
  if (rest[i] === '--root') root = resolve(rest[(i += 1)] ?? '.');
  else indexArg = rest[i];
}
const problems = check(indexArg, root);
if (problems.length) {
  console.error(`${problems.length} problem(s):\n${problems.map((p) => `- ${p}`).join('\n')}`);
  process.exit(1);
}
console.log('OK');
