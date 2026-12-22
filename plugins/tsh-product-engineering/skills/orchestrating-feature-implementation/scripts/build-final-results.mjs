#!/usr/bin/env node
// Builds the pull request's evidence folder, <task-dir>/final-results/, from the last iteration of
// every pair of every view, which must have passed. Nothing is judged here.
//   build-final-results.mjs <task-dir> [--video <file>] [--decisions <file>] [--include-unresolved <view-id>[,<view-id>…]]
//   build-final-results.mjs <task-dir> --check
// Build: copies each pair's design and implementation image, renders them side by side through
// playwright-cli on a local HTML page, copies the demo video to demo.mp4 (--video; a demo.mp4
// already in the folder also counts), writes summary.md (--decisions embeds the "Decisions taken
// without you" text), and adds the folder to the clone's info/exclude once. A pair whose last
// iteration did not pass stops the build before anything is written, unless --include-unresolved
// names its view (one the user accepted without a PASS: ESCALATED, or a React Native screen closed
// as VERIFICATION NOT RUN). Such a pair goes in from its latest iteration that has a verdict.json
// and an actual.png, with that verdict, and summary.md lists it under "Unresolved pairs"; with no
// such iteration or no design image it goes in without images, marked "no images". A missing
// video does not stop the build: summary.md then says "Demo video: not recorded".
// --check: exit 1 unless every pair has its three images (a pair summary.md marks "no images"
// needs none) and the folder has summary.md, plus demo.mp4 when summary.md links it.
// Pair directories as capturing-ui-evidence's pair-dirs.mjs resolves them; the actual image is
// iteration-<N>/actual.png. A pair's last iteration is the highest one with a verdict.json; it
// passed when that file says "PASS".
import { execFileSync } from 'node:child_process';
import { appendFileSync, closeSync, copyFileSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expectedImage, pairDir } from '../../capturing-ui-evidence/scripts/pair-dirs.mjs';
import { makeRunner, WAIT_SCRIPT } from '../../capturing-ui-evidence/scripts/playwright-cli.mjs';

const USAGE = 'usage: build-final-results.mjs <task-dir> [--video <file>] [--decisions <file>] [--include-unresolved <view-id>[,<view-id>…]] | <task-dir> --check';
const args = process.argv.slice(2);
const flag = (name) => { const i = args.indexOf(name); if (i < 0) return false; args.splice(i, 1); return true; };
const take = (name) => { const i = args.indexOf(name); return i >= 0 ? args.splice(i, 2)[1] : undefined; };
const check = flag('--check');
const hasInclude = args.includes('--include-unresolved');
const includeArg = take('--include-unresolved');
const accepted = new Set((includeArg ?? '').split(',').filter(Boolean));
const video = take('--video');
const decisions = take('--decisions');
const [taskArg] = args;
const badInclude = hasInclude && (!includeArg || includeArg.startsWith('-') || accepted.size === 0);
if (!taskArg || args.length !== 1 || badInclude || (check && (video || decisions || hasInclude))) {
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
const unknown = [...accepted].filter((id) => !config.views.some((v) => v.id === id));
if (unknown.length) { console.error(`build-final-results: --include-unresolved names no view in ui-views.json: ${unknown.join(', ')}`); process.exit(2); }

const VIDEO_LINK = '[demo.mp4](demo.mp4)';
const NO_IMAGES = 'no images';
const names = (view, pair) => ({
  design: join(finalDir, view.id, `${pair.id}-design.png`),
  implementation: join(finalDir, view.id, `${pair.id}-implementation.png`),
  sideBySide: join(finalDir, view.id, `${pair.id}-side-by-side.png`),
});

if (check) {
  const problems = [];
  const summaryFile = join(finalDir, 'summary.md');
  const summary = nonEmpty(summaryFile) ? readFileSync(summaryFile, 'utf8') : '';
  // Pairs summary.md lists with no images: accepted without a PASS and nothing to show.
  const imageless = new Set([...summary.matchAll(new RegExp(`^\\| (\\S+) \\| (\\S+) \\| [^|]+ \\| [^|]+ \\| ${NO_IMAGES} \\|$`, 'gm'))].map((m) => `${m[1]}/${m[2]}`));
  for (const view of config.views) {
    for (const pair of view.pairs) {
      if (imageless.has(`${view.id}/${pair.id}`)) continue;
      for (const [kind, file] of Object.entries(names(view, pair))) {
        if (!nonEmpty(file)) problems.push(`${view.id}/${pair.id}: ${kind} image missing: ${file}`);
      }
    }
  }
  if (!summary) problems.push(`summary missing: ${summaryFile}`);
  else if (summary.includes(VIDEO_LINK) && !nonEmpty(join(finalDir, 'demo.mp4'))) {
    problems.push(`video missing: ${join(finalDir, 'demo.mp4')}`);
  }
  if (problems.length) { console.log(problems.join('\n')); process.exit(1); }
  console.log('OK: final-results is complete');
  process.exit(0);
}

// The sources of a pair's last iteration when it passed, or a string saying why there are none.
// A later FAIL or VERIFICATION NOT RUN (a re-check after a fix) outranks an earlier PASS.
function lastPassing(view, pair) {
  const dir = pairDir(verification, view, pair);
  const expected = expectedImage(verification, view, pair);
  const iterations = existsSync(dir)
    ? readdirSync(dir).filter((n) => /^iteration-\d+$/.test(n)).map((n) => Number(n.slice(10))).sort((a, b) => b - a)
    : [];
  const n = iterations.find((i) => existsSync(join(dir, `iteration-${i}`, 'verdict.json')));
  const verdict = n === undefined ? undefined : readJson(join(dir, `iteration-${n}`, 'verdict.json'))?.verdict ?? 'unreadable';
  if (verdict !== 'PASS') {
    if (!accepted.has(view.id)) return n === undefined ? `no iteration with a verdict.json in ${dir}` : `last iteration ${n} is ${verdict}, not PASS, in ${dir}`;
    const last = n === undefined ? 'no verdict' : `last iteration ${n}: ${verdict}`;
    // The latest iteration that has both a verdict and an image to show.
    const shown = iterations.find((i) => existsSync(join(dir, `iteration-${i}`, 'verdict.json')) && nonEmpty(join(dir, `iteration-${i}`, 'actual.png')));
    if (shown === undefined || !nonEmpty(expected)) {
      return { iteration: n ?? '–', verdict: verdict ?? 'VERIFICATION NOT RUN', imageless: true, unresolved: `${last}; ${NO_IMAGES} to show` };
    }
    const it = join(dir, `iteration-${shown}`);
    const shownVerdict = readJson(join(it, 'verdict.json'))?.verdict ?? 'unreadable';
    return { iteration: shown, verdict: shownVerdict, unresolved: `last iteration ${n}: ${verdict}${shown === n ? '' : `; images from iteration ${shown} (${shownVerdict})`}`, expected, actual: join(it, 'actual.png'), visual: readJson(join(it, 'visual.json')) };
  }
  const it = join(dir, `iteration-${n}`);
  const actual = join(it, 'actual.png');
  for (const f of [expected, actual]) if (!nonEmpty(f)) return `image missing: ${f}`;
  return { iteration: n, verdict: 'PASS', expected, actual, visual: readJson(join(it, 'visual.json')) };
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
if (video && !nonEmpty(videoSource)) problems.push(`video missing: ${videoSource}`);
const hasVideo = nonEmpty(videoSource);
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
  const unresolved = [];
  for (const item of plan) {
    if (item.unresolved) unresolved.push(`- ${item.view.id}/${item.pair.id}: ${item.unresolved}`);
    if (item.imageless) {
      rows.push(`| ${item.view.id} | ${item.pair.id} | ${item.verdict} | ${item.iteration} | ${NO_IMAGES} |`);
      continue;
    }
    const f = names(item.view, item.pair);
    mkdirSync(dirname(f.design), { recursive: true });
    copyFileSync(item.expected, f.design);
    copyFileSync(item.actual, f.implementation);
    sideBySide(item, f.sideBySide);
    rows.push(`| ${item.view.id} | ${item.pair.id} | ${item.verdict} | ${item.iteration} | ![](${item.view.id}/${item.pair.id}-side-by-side.png) |`);
    for (const x of (item.visual?.findings ?? []).filter((g) => g.scope === 'out-of-scope')) {
      outOfScope.push(`- ${item.view.id}/${item.pair.id}: ${x.category} at [${x.region.join(', ')}]: ${x.description} (${x.reason ?? 'no reason given'})`);
    }
  }
  if (hasVideo && videoSource !== join(finalDir, 'demo.mp4')) copyFileSync(videoSource, join(finalDir, 'demo.mp4'));
  const decisionsText = decisions ? readFileSync(resolve(decisions), 'utf8').trim() : 'None recorded.';
  writeFileSync(join(finalDir, 'summary.md'), [
    '# Final results', '',
    '| View | Pair | Verdict | Iteration | Side by side |', '| :-- | :-- | :-- | :-- | :-- |', ...rows, '',
    ...(unresolved.length ? ['## Unresolved pairs', '', `Accepted by the user without a PASS: ESCALATED, or VERIFICATION NOT RUN for a screen the browser check cannot capture. "${NO_IMAGES}": nothing was captured to show.`, '', ...unresolved, ''] : []),
    '## Out-of-scope findings', '', outOfScope.length ? outOfScope.join('\n') : 'None.', '',
    '## Demo video', '', hasVideo ? `${VIDEO_LINK}: AV1 video, which some players cannot decode.` : 'Demo video: not recorded.', '',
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
  console.log(`final-results: ${plan.length} pairs${hasVideo ? '' : ', no demo video'}, written to ${finalDir}`);
} catch (e) {
  console.error(`build-final-results: ${e.message}`);
  process.exit(1);
}
