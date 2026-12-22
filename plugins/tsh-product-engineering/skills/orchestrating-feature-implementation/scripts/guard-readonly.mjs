#!/usr/bin/env node
// Detects changes made while a pass was meant to be read-only.
//   guard-readonly.mjs snapshot <task-dir>   record a blob hash for every tracked and
//                                            untracked-not-ignored file outside
//                                            specifications/ into <task-dir>/guard-readonly.json
//                                            (a .playwright-cli/ folder at any depth is skipped:
//                                            browser sessions write it while they run)
//   guard-readonly.mjs check <task-dir>      list every file added, removed or changed
//                                            since the snapshot; exit 1 when any
// Read-only on the repository: it runs `git ls-files` and `git hash-object` only, and
// never stashes, resets, checks out or commits.
import { execFileSync } from 'node:child_process';
import { lstatSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [mode, taskDir] = process.argv.slice(2);
if (!['snapshot', 'check'].includes(mode) || !taskDir) {
  console.error('usage: guard-readonly.mjs snapshot|check <task-dir>');
  process.exit(2);
}

const git = (cwd, args, input) =>
  execFileSync('git', args, { cwd, input, encoding: 'utf8', maxBuffer: 1 << 28 });

function hashes(root) {
  const lines = (args) => git(root, args).split('\0').filter(Boolean);
  const files = new Set([
    ...lines(['ls-files', '-z']),
    ...lines(['ls-files', '-z', '--others', '--exclude-standard']),
  ]);
  const present = [...files]
    .filter((f) => !f.startsWith('specifications/') && !f.split('/').includes('.playwright-cli'))
    .filter((f) => {
      try { return !lstatSync(join(root, f)).isDirectory(); } catch { return false; } // deleted, or a submodule
    })
    .sort();
  if (present.length === 0) return {};
  const out = git(root, ['hash-object', '--no-filters', '--stdin-paths'], present.join('\n') + '\n')
    .trim().split('\n');
  return Object.fromEntries(present.map((f, i) => [f, out[i]]));
}

try {
  const root = git(taskDir, ['rev-parse', '--show-toplevel']).trim();
  const snapshotFile = join(taskDir, 'guard-readonly.json');
  const now = hashes(root);
  if (mode === 'snapshot') {
    writeFileSync(snapshotFile, JSON.stringify(now, null, 2) + '\n');
    console.log(`snapshot: ${Object.keys(now).length} files`);
  } else {
    const before = JSON.parse(readFileSync(snapshotFile, 'utf8'));
    const changes = [
      ...Object.keys(now).filter((f) => !(f in before)).map((f) => `added ${f}`),
      ...Object.keys(before).filter((f) => !(f in now)).map((f) => `removed ${f}`),
      ...Object.keys(now).filter((f) => f in before && before[f] !== now[f]).map((f) => `changed ${f}`),
    ].sort((a, b) => a.slice(a.indexOf(' ') + 1).localeCompare(b.slice(b.indexOf(' ') + 1)));
    if (changes.length === 0) console.log('OK: no change outside specifications/');
    else {
      console.log(changes.join('\n'));
      process.exit(1);
    }
  }
} catch (e) {
  console.error(`guard-readonly: ${e.message}`);
  process.exit(2);
}
