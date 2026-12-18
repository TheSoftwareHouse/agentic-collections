#!/usr/bin/env node
// Names the views to check again after a fix, from git's blob hashes of the working tree.
//   recheck-views.mjs record <task-dir> <view>   store the hash of every file the view depends on
//                                                in <task-dir>/ui-verification/<view>.checked.json
//   recheck-views.mjs diff <task-dir>            print {"views", "files", "unrecorded"} as JSON:
//                                                the views to check again and every file that changed
//                                                in a view's scope since its record (the scoped review's scope)
// <task-dir>/ui-views.json carries the globs (Contracts in the plan), matched against paths
// relative to the repository root. Rules: a change to a view's own file re-checks that view; a
// `sharedUi` file, or a `uiSource` file no view lists, re-checks every view; any other file is
// ignored. The record holds every file matching the view's `files`, `sharedUi` and `uiSource`
// globs, so an added or removed file counts as a change too.
// Read-only on the repository: `git ls-files` and `git hash-object` only; never stashes, resets,
// checks out or commits. Uncommitted work counts.
import { execFileSync } from 'node:child_process';
import { lstatSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, matchesGlob, resolve } from 'node:path';

const USAGE = 'usage: recheck-views.mjs record <task-dir> <view> | diff <task-dir>';
const [mode, taskArg, viewId, ...rest] = process.argv.slice(2);
if (!['record', 'diff'].includes(mode) || !taskArg || (mode === 'record') !== Boolean(viewId) || rest.length) {
  console.error(USAGE);
  process.exit(2);
}

const git = (cwd, args, input) =>
  execFileSync('git', args, { cwd, input, encoding: 'utf8', maxBuffer: 1 << 28 });

const matchesAny = (file, globs) => globs.some((g) => matchesGlob(file, g));

// file -> blob hash of the working tree, for every tracked or untracked-not-ignored file matching `globs`.
function hashes(root, globs) {
  const lines = (args) => git(root, args).split('\0').filter(Boolean);
  const files = new Set([
    ...lines(['ls-files', '-z']),
    ...lines(['ls-files', '-z', '--others', '--exclude-standard']),
  ]);
  const present = [...files]
    .filter((f) => matchesAny(f, globs))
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
  const taskDir = resolve(taskArg);
  const root = git(taskDir, ['rev-parse', '--show-toplevel']).trim();
  const config = JSON.parse(readFileSync(join(taskDir, 'ui-views.json'), 'utf8'));
  const { uiSource = [], sharedUi = [], views = [] } = config;
  const checkedFile = (id) => join(taskDir, 'ui-verification', `${id}.checked.json`);

  if (mode === 'record') {
    const view = views.find((v) => v.id === viewId);
    if (!view) throw new Error(`no view "${viewId}" in ui-views.json`);
    const recorded = hashes(root, [...view.files, ...sharedUi, ...uiSource]);
    mkdirSync(join(taskDir, 'ui-verification'), { recursive: true });
    writeFileSync(checkedFile(viewId), JSON.stringify(recorded, null, 2) + '\n');
    console.log(`recorded ${Object.keys(recorded).length} files for view "${viewId}"`);
  } else {
    // 'all', or the ids of the views that own the file, or null when no view depends on it.
    const owners = (file) => {
      if (matchesAny(file, sharedUi)) return 'all';
      const own = views.filter((v) => matchesAny(file, v.files)).map((v) => v.id);
      if (own.length) return own;
      return matchesAny(file, uiSource) ? 'all' : null;
    };
    const current = hashes(root, [...views.flatMap((v) => v.files), ...sharedUi, ...uiSource]);
    const recheck = new Set();
    const changedFiles = new Set();
    const unrecorded = [];
    for (const v of views) {
      let before;
      try { before = JSON.parse(readFileSync(checkedFile(v.id), 'utf8')); } catch { unrecorded.push(v.id); continue; }
      // Only the files this view depends on: another view's file outside uiSource is not its change.
      const scope = [...v.files, ...sharedUi, ...uiSource];
      const changed = [...new Set([...Object.keys(before), ...Object.keys(current)])]
        .filter((f) => matchesAny(f, scope) && before[f] !== current[f]);
      for (const f of changed) {
        changedFiles.add(f);
        const o = owners(f);
        if (o === 'all' || (o && o.includes(v.id))) recheck.add(v.id);
      }
    }
    console.log(JSON.stringify({
      views: views.map((v) => v.id).filter((id) => recheck.has(id)),
      files: [...changedFiles].sort(),
      unrecorded,
    }, null, 2));
  }
} catch (e) {
  console.error(`recheck-views: ${e.message}`);
  process.exit(2);
}
