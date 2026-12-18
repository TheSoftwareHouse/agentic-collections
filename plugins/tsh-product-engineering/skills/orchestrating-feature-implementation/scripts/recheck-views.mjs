#!/usr/bin/env node
// Names the views and shared components to check again after a fix, from git's blob hashes of
// the working tree.
//   recheck-views.mjs record <task-dir> <view>   store the hash of every file the view depends on
//                                                in <task-dir>/ui-verification/<view>.checked.json
//   recheck-views.mjs diff <task-dir>            print {"views", "components", "files", "unrecorded"}
//                                                as JSON
// <task-dir>/ui-views.json carries the globs (Contracts in the plan), matched against paths
// relative to the repository root. A view's record holds every file matching its `files`,
// `sharedUi` and `uiSource` globs, so an added or removed file counts as a change too; a view
// with no record is listed in "unrecorded" and in nothing else. Since each view's record:
// - "views": the views one of whose own `files` changed. A PASS whose own files did not change
//   is never listed.
// - "components": one entry per changed `sharedUi` file, or changed `uiSource` file no view
//   lists, as { file, appearsIn, check }. appearsIn: the recorded views, for which the file
//   changed, whose own files import it — a plain text search of their import/require/`from`
//   specifiers: a relative one resolved against the importing file; one equal to the file's
//   path from the repository root without its extension, or to the end of that path (from a
//   base directory, two or more segments, never a scoped `@scope/` package); or a project
//   alias `@/`, `~/`, `#/` or `$/` whose tail ends that path (`@/components/Header` for
//   src/components/Header.tsx). An `index` file also matches by its directory. Imports are not
//   followed through other files, so a file no view imports (global CSS, tokens, Tailwind
//   config), or one another shared or unlisted UI file imports (a barrel re-export), appears in
//   every such view. check: for each distinct viewport among the appearsIn views' pairs, the
//   first view in ui-views.json order having it and its first pair with it: { view, pair },
//   grouped by view in ui-views.json order, so one checker per view takes that view's pairs.
//   The orchestrator checks those pairs once and, when they pass, records every appearsIn view.
// - "files": every file that changed in a recorded view's scope (the scoped review's scope).
// Any other file is ignored. Read-only on the repository: `git ls-files` and `git hash-object`
// only; never stashes, resets, checks out or commits. Uncommitted work counts. Deterministic:
// same tree, same records, same output.
import { execFileSync } from 'node:child_process';
import { lstatSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, matchesGlob, posix, resolve } from 'node:path';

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

const stripExt = (p) => p.replace(/\.[A-Za-z0-9]+$/, '');
const SPECIFIER = /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)['"]([^'"\n]+)['"]/g;

// The module paths, from the repository root and without extension, that name `file` in an import.
function modulePaths(file) {
  const base = stripExt(file);
  return posix.basename(base) === 'index' ? [base, posix.dirname(base)] : [base];
}

// Does the text of `importer` (a path from the repository root) import one of `targets`?
function imports(importer, text, targets) {
  for (const [, spec] of text.matchAll(SPECIFIER)) {
    const forms = new Set([spec, stripExt(spec)]);
    for (const form of forms) {
      if (form.startsWith('.')) {
        if (targets.includes(posix.normalize(posix.join(posix.dirname(importer), form)))) return true;
        continue;
      }
      const path = form.replace(/^\/+/, '');
      if (targets.includes(path)) return true;
      const segs = path.split('/');
      if (['@', '~', '#', '$'].includes(segs[0])) {
        // A project alias (`@/components/Header`): its tail ends the file's path; a one-segment
        // tail (`@/Header`) only right under the alias root's directory (src/Header).
        const tail = segs.slice(1).join('/');
        const ok = (t) => (segs.length > 2 ? t.endsWith(`/${tail}`) : t.split('/').length === 2 && t.endsWith(`/${tail}`));
        if (tail && targets.some(ok)) return true;
      } else if (segs.length >= 2 && !segs[0].startsWith('@')) {
        // A path from a base directory (`components/Header` for src/components/Header.tsx). A
        // scoped package (`@mui/material/Button`) never matches a local file.
        if (targets.some((t) => t.endsWith(`/${path}`))) return true;
      }
    }
  }
  return false;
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
    const isOwn = (file, v) => !matchesAny(file, sharedUi) && matchesAny(file, v.files);
    const isComponent = (file) => matchesAny(file, sharedUi)
      || (matchesAny(file, uiSource) && !views.some((v) => matchesAny(file, v.files)));
    const current = hashes(root, [...views.flatMap((v) => v.files), ...sharedUi, ...uiSource]);
    const recheck = new Set();
    const changedFiles = new Set();
    const changedFor = new Map(); // component file -> ids of the recorded views it changed for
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
        if (isOwn(f, v)) recheck.add(v.id);
        else if (isComponent(f)) changedFor.set(f, [...(changedFor.get(f) ?? []), v.id]);
      }
    }
    // The text of each view's own present files, read once.
    const texts = new Map(views.map((v) => [v.id, Object.keys(current)
      .filter((f) => matchesAny(f, v.files))
      .map((f) => { try { return [f, readFileSync(join(root, f), 'utf8')]; } catch { return [f, '']; } })]));
    // The text of every present file no view owns, read once on first use. Tests and stories
    // import a component without rendering it in a view, so they never count as importers.
    const notRendered = /(^|\/)__tests__\/|\.(test|spec|stories)\.[cm]?[jt]sx?$/;
    let otherTexts = null;
    const others = () => (otherTexts ??= Object.keys(current)
      .filter((f) => !views.some((v) => matchesAny(f, v.files)) && !notRendered.test(f))
      .map((f) => { try { return [f, readFileSync(join(root, f), 'utf8')]; } catch { return [f, '']; } }));
    const components = [];
    for (const file of [...changedFor.keys()].sort()) {
      const targets = modulePaths(file);
      const importers = new Set(views
        .filter((v) => texts.get(v.id).some(([f, text]) => f !== file && imports(f, text, targets)))
        .map((v) => v.id));
      // Imported by a file no view owns (a barrel, another component): the chain is not followed.
      const viaShared = importers.size > 0 && others().some(([f, text]) => f !== file && imports(f, text, targets));
      const changedIn = new Set(changedFor.get(file));
      const appearsIn = views
        .filter((v) => changedIn.has(v.id) && (importers.size === 0 || viaShared || importers.has(v.id)));
      if (appearsIn.length === 0) continue;
      // Check where the file is rendered directly when any view imports it directly.
      const direct = appearsIn.filter((v) => importers.has(v.id));
      const check = [];
      const widths = new Set();
      for (const v of direct.length ? direct : appearsIn) {
        for (const p of v.pairs ?? []) {
          if (widths.has(p.viewport)) continue;
          widths.add(p.viewport);
          check.push({ view: v.id, pair: String(p.id) });
        }
      }
      components.push({ file, appearsIn: appearsIn.map((v) => v.id), check });
    }
    console.log(JSON.stringify({
      views: views.map((v) => v.id).filter((id) => recheck.has(id)),
      components,
      files: [...changedFiles].sort(),
      unrecorded,
    }, null, 2));
  }
} catch (e) {
  console.error(`recheck-views: ${e.message}`);
  process.exit(2);
}
