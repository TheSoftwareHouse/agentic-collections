#!/usr/bin/env node
// The gate's artifact check for one iteration directory.
//   figma:         actual.png (a PNG), computed-styles.json (a JSON object or array with at least one
//                  entry, each an object with a `rect`, none null or with `error`), a11y-snapshot.yml
//   claude-design: actual.png, inventory.json (elements not empty), a11y-snapshot.yml,
//                  diff.json (parses, not older than either inventory.json), plus the expected dir's
//                  expected.png (a PNG), inventory.json, a11y-snapshot.yml and a version.txt equal to --version
// Usage: node check-evidence.mjs <iteration-dir> --source figma|claude-design [--expected-dir <dir>] [--version <v>]
// Exit 0 with "OK", or exit 1 listing every problem.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args.splice(i, 2)[1] : undefined; };
const source = opt('--source');
const expectedDir = opt('--expected-dir');
const version = opt('--version');
const [dir] = args;
if (!dir || !['figma', 'claude-design'].includes(source) || (source === 'claude-design' && (!expectedDir || !version))) {
  console.error('usage: node check-evidence.mjs <iteration-dir> --source figma|claude-design [--expected-dir <dir>] [--version <v>]  (claude-design needs --expected-dir and --version)');
  process.exit(2);
}

const problems = [];
const nonEmpty = (base, name) => {
  const p = join(base, name);
  if (!existsSync(p) || !statSync(p).isFile()) { problems.push(`missing: ${p}`); return false; }
  if (statSync(p).size === 0) { problems.push(`empty: ${p}`); return false; }
  return true;
};
const json = (base, name) => {
  if (!nonEmpty(base, name)) return undefined;
  try {
    let v = JSON.parse(readFileSync(join(base, name), 'utf8'));
    if (typeof v === 'string') problems.push(`${name} is a JSON string, not an object (double-encoded)`);
    return v;
  } catch (e) {
    problems.push(`${name} does not parse: ${e.message}`);
    return undefined;
  }
};
const isObject = (v) => v !== null && typeof v === 'object';
const png = (base, name) => {
  if (!nonEmpty(base, name)) return;
  if (!readFileSync(join(base, name)).subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) problems.push(`${name} is not a PNG (bad signature): ${join(base, name)}`);
};

png(dir, 'actual.png');
nonEmpty(dir, 'a11y-snapshot.yml');
if (source === 'figma') {
  const styles = json(dir, 'computed-styles.json');
  if (styles !== undefined && typeof styles !== 'string') {
    if (!isObject(styles)) problems.push('computed-styles.json is not a JSON object');
    else if (Object.keys(styles).length === 0) problems.push('computed-styles.json has no entries');
    else for (const [k, v] of Object.entries(styles)) {
      if (v === null) problems.push(`computed-styles.json: entry "${k}" is null`);
      else if (!isObject(v)) problems.push(`computed-styles.json: entry "${k}" is not an object`);
      else if ('error' in v) problems.push(`computed-styles.json: entry "${k}" carries an error: ${v.error}`);
      else if (!isObject(v.rect) || Array.isArray(v.rect)) problems.push(`computed-styles.json: entry "${k}" has no rect object`);
    }
  }
} else {
  const inv = json(dir, 'inventory.json');
  if (isObject(inv) && !(Array.isArray(inv.elements) && inv.elements.length > 0)) problems.push('inventory.json has no elements');
  json(dir, 'diff.json');
  if (existsSync(join(dir, 'diff.json')) && existsSync(join(dir, 'inventory.json')) && statSync(join(dir, 'diff.json')).mtimeMs < statSync(join(dir, 'inventory.json')).mtimeMs) {
    problems.push('diff.json is older than inventory.json: run measure-page.mjs again');
  }
  if (existsSync(join(dir, 'diff.json')) && existsSync(join(expectedDir, 'inventory.json')) && statSync(join(dir, 'diff.json')).mtimeMs < statSync(join(expectedDir, 'inventory.json')).mtimeMs) {
    problems.push('diff.json is older than the expected inventory.json: run measure-page.mjs again');
  }
  png(expectedDir, 'expected.png');
  nonEmpty(expectedDir, 'a11y-snapshot.yml');
  if (nonEmpty(expectedDir, 'version.txt')) {
    const found = readFileSync(join(expectedDir, 'version.txt'), 'utf8').trim();
    if (found !== version) problems.push(`expected version.txt is "${found}", expected "${version}": render the board again`);
  }
  const expInv = json(expectedDir, 'inventory.json');
  if (isObject(expInv) && !(Array.isArray(expInv.elements) && expInv.elements.length > 0)) problems.push('expected inventory.json has no elements');
}

if (problems.length) {
  console.error(`${problems.length} problem(s) in ${dir}:\n${problems.map((p) => `- ${p}`).join('\n')}`);
  process.exit(1);
}
console.log('OK');
