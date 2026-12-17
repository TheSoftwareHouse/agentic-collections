#!/usr/bin/env node
// Builds the pull request's evidence folder, <task-dir>/final-results/, from the last passing
// iteration of every pair of every view. Nothing is judged here.
//   build-final-results.mjs <task-dir> [--video <file>] [--decisions <file>]
//   build-final-results.mjs <task-dir> --check
// Build: copies each pair's design and implementation image, renders them side by side through
// playwright-cli on a local HTML page, copies the demo video to demo.mp4 (--video; a demo.mp4
// already in the folder also counts), writes summary.md (--decisions embeds the "Decisions taken
// without you" text), and adds the folder to the clone's info/exclude once. A pair with no
// passing iteration, or a missing video, stops the build before anything is written.
// --check: exit 1 unless every pair has its three images, and the folder has demo.mp4 and summary.md.
// Pair directories as capturing-ui-evidence's pair-dirs.mjs resolves them; the actual image is
// iteration-<N>/actual.png. A passing iteration has verdict.json "PASS".
import { execFileSync } from 'node:child_process';
import { appendFileSync, closeSync, copyFileSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expectedImage, pairDir } from '../../capturing-ui-evidence/scripts/pair-dirs.mjs';
import { makeRunner, WAIT_SCRIPT } from '../../capturing-ui-evidence/scripts/playwright-cli.mjs';

const USAGE = 'usage: build-final-results.mjs <task-dir> [--video <file>] [--decisions <file>] | <task-dir> --check';
const args = process.argv.slice(2);
const flag = (name) => { const i = args.indexOf(name); if (i < 0) return false; args.splice(i, 1); return true; };
const take = (name) => { const i = args.indexOf(name); return i >= 0 ? args.splice(i, 2)[1] : undefined; };
const check = flag('--check');
const video = take('--video');
const decisions = take('--decisions');
const [taskArg] = args;
if (!taskArg || args.length !== 1 || (check && (video || decisions))) {
  console.error(USAGE);
  process.exit(2);
}

const taskDir = resolve(taskArg);
const verification = join(taskDir, 'ui-verification');
const finalDir = join(taskDir, 'final-results');
const nonEmpty = (f) => existsSync(f) && statSync(f).isFile() && statSync(f).size > 0;
const readJson = (f) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return null; } };

// Width and height from a PNG's IHDR chunk.
function pngSize(file) {
  const head = Buffer.alloc(24);
  const fd = openSync(file, 'r');
  try { readSync(fd, head, 0, 24, 0); } finally { closeSync(fd); }
  return { w: head.readUInt32BE(16), h: head.readUInt32BE(20) };
}

const config = readJson(join(taskDir, 'ui-views.json'));
if (!config || !Array.isArray(config.views)) { console.error(`build-final-results: cannot read ${join(taskDir, 'ui-views.json')}`); process.exit(2); }

const names = (view, pair) => ({
  design: join(finalDir, view.id, `${pair.id}-design.png`),
  implementation: join(finalDir, view.id, `${pair.id}-implementation.png`),
  sideBySide: join(finalDir, view.id, `${pair.id}-side-by-side.png`),
});

if (check) {
  const problems = [];
  for (const view of config.views) {
    for (const pair of view.pairs) {
      for (const [kind, file] of Object.entries(names(view, pair))) {
        if (!nonEmpty(file)) problems.push(`${view.id}/${pair.id}: ${kind} image missing: ${file}`);
      }
    }
  }
  if (!nonEmpty(join(finalDir, 'demo.mp4'))) problems.push(`video missing: ${join(finalDir, 'demo.mp4')}`);
  if (!nonEmpty(join(finalDir, 'summary.md'))) problems.push(`summary missing: ${join(finalDir, 'summary.md')}`);
  if (problems.length) { console.log(problems.join('\n')); process.exit(1); }
  console.log('OK: final-results is complete');
  process.exit(0);
}

// The sources of a pair's last passing iteration, or a string saying why there is none.
function lastPassing(view, pair) {
  const dir = pairDir(verification, view, pair);
  const expected = expectedImage(verification, view, pair);
  const iterations = existsSync(dir)
    ? readdirSync(dir).filter((n) => /^iteration-\d+$/.test(n)).map((n) => Number(n.slice(10))).sort((a, b) => b - a)
    : [];
  const n = iterations.find((i) => readJson(join(dir, `iteration-${i}`, 'verdict.json'))?.verdict === 'PASS');
  if (n === undefined) return `no iteration with a PASS verdict in ${dir}`;
  const it = join(dir, `iteration-${n}`);
  const actual = join(it, 'actual.png');
  for (const f of [expected, actual]) if (!nonEmpty(f)) return `image missing: ${f}`;
  return { iteration: n, expected, actual, visual: readJson(join(it, 'visual.json')) };
}

const plan = [];
const problems = [];
for (const view of config.views) {
  for (const pair of view.pairs) {
    const found = lastPassing(view, pair);
    if (typeof found === 'string') problems.push(`${view.id}/${pair.id}: ${found}`);
    else plan.push({ view, pair, ...found });
  }
}
const videoSource = video ? resolve(video) : join(finalDir, 'demo.mp4');
if (!nonEmpty(videoSource)) problems.push(`video missing: ${videoSource}`);
if (decisions && !nonEmpty(resolve(decisions))) problems.push(`decisions file missing: ${decisions}`);
if (problems.length) {
  console.error(`build-final-results: not ready\n${problems.join('\n')}`);
  process.exit(1);
}

function sideBySide(item, out) {
  const { design, implementation } = names(item.view, item.pair);
  const dir = dirname(out);
  const page = join(dir, `${item.pair.id}-side-by-side.html`);
  const figure = (label, file) => `<figure><figcaption>${label}</figcaption><img src="${basename(file)}"></figure>`;
  writeFileSync(page, `<!doctype html>
<meta charset="utf-8">
<style>
  body { margin: 0; padding: 16px; background: #fff; font: 14px sans-serif; }
  .row { display: flex; gap: 16px; align-items: flex-start; }
  figure { margin: 0; }
  figcaption { margin-bottom: 8px; font-weight: bold; }
  img { display: block; border: 1px solid #ccc; }
</style>
<div class="row">${figure('Design', design)}${figure('Implementation', implementation)}</div>
`);
  const width = pngSize(design).w + pngSize(implementation).w + 16 * 3 + 4;
  // The CLI blocks file: URLs unless told otherwise; this session opens only the page written above.
  process.env.PLAYWRIGHT_MCP_ALLOW_UNRESTRICTED_FILE_ACCESS = 'true';
  const run = makeRunner(`final-results-${process.pid}`);
  try {
    run(['open', pathToFileURL(page).href]);
    run(['resize', String(width), '800']);
    run(['run-code', WAIT_SCRIPT]);
    run(['screenshot', '--full-page', `--filename=${out}`]);
  } finally {
    try { run(['close']); } catch { /* nothing to close */ }
    rmSync(page, { force: true });
  }
}

try {
  const rows = [];
  const outOfScope = [];
  for (const item of plan) {
    const f = names(item.view, item.pair);
    mkdirSync(dirname(f.design), { recursive: true });
    copyFileSync(item.expected, f.design);
    copyFileSync(item.actual, f.implementation);
    sideBySide(item, f.sideBySide);
    rows.push(`| ${item.view.id} | ${item.pair.id} | PASS | ${item.iteration} | ![](${item.view.id}/${item.pair.id}-side-by-side.png) |`);
    for (const x of (item.visual?.findings ?? []).filter((g) => g.scope === 'out-of-scope')) {
      outOfScope.push(`- ${item.view.id}/${item.pair.id}: ${x.category} at [${x.region.join(', ')}]: ${x.description} (${x.reason ?? 'no reason given'})`);
    }
  }
  if (videoSource !== join(finalDir, 'demo.mp4')) copyFileSync(videoSource, join(finalDir, 'demo.mp4'));
  const decisionsText = decisions ? readFileSync(resolve(decisions), 'utf8').trim() : 'None recorded.';
  writeFileSync(join(finalDir, 'summary.md'), [
    '# Final results', '',
    '| View | Pair | Verdict | Passing iteration | Side by side |', '| :-- | :-- | :-- | :-- | :-- |', ...rows, '',
    '## Out-of-scope findings', '', outOfScope.length ? outOfScope.join('\n') : 'None.', '',
    '## Demo video', '', '[demo.mp4](demo.mp4)', '',
    '## Decisions taken without you', '', decisionsText, '',
  ].join('\n'));

  // The folder is evidence for the pull request description, never a commit: exclude it in the clone.
  const git = (cwd, a) => execFileSync('git', a, { cwd, encoding: 'utf8' }).trim();
  const root = git(taskDir, ['rev-parse', '--show-toplevel']);
  const common = git(taskDir, ['rev-parse', '--path-format=absolute', '--git-common-dir']);
  const line = `/${relative(root, finalDir).split('\\').join('/')}/`;
  const exclude = join(common, 'info', 'exclude');
  mkdirSync(dirname(exclude), { recursive: true });
  const existing = existsSync(exclude) ? readFileSync(exclude, 'utf8') : '';
  if (!existing.split('\n').includes(line)) appendFileSync(exclude, `${existing && !existing.endsWith('\n') ? '\n' : ''}${line}\n`);
  console.log(`final-results: ${plan.length} pairs, written to ${finalDir}`);
} catch (e) {
  console.error(`build-final-results: ${e.message}`);
  process.exit(1);
}
