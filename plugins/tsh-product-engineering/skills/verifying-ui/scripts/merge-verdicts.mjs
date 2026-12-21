#!/usr/bin/env node
// Merges the two judges' verdicts for one pair's iteration, and summarises a view.
//   node merge-verdicts.mjs <iteration-dir> [--expected <png>]
//     numeric-design-review.md (numeric judge, validated by check-report.mjs) + visual.json (visual judge,
//     validated by check-visual-report.mjs) -> verdict.json. PASS only when both PASS; either
//     VERIFICATION NOT RUN -> VERIFICATION NOT RUN; otherwise FAIL. A missing or invalid input
//     counts as VERIFICATION NOT RUN for that judge, with the problems recorded.
//     The actual image is <iteration-dir>/actual.png; the expected image is --expected, else
//     the first of <iteration-dir>/../figma-expected.png, ../expected/expected.png.
//   node merge-verdicts.mjs --summary <view-id> --views <ui-views.json> --root <ui-verification> [--since <N>] [--out <file>]
//     Finds each pair's directory as check-pairs.mjs does (capturing-ui-evidence's pair-dirs.mjs)
//     and writes <root>/<view-id>.summary.md from its iteration-<N>/ verdict.json, visual.json
//     and numeric-design-review.md files: verdict per pair per iteration with its count of open
//     in-scope Critical/Major differences (numeric Differences rows by their Severity cell plus
//     visual in-scope findings by severity; "-" when the iteration is not PASS or FAIL); one
//     progress line per pair, from iterations N and later only (--since N, the checker's first
//     iteration of this run; default 1): PASS, PROGRESS or NO PROGRESS (the last count lower, or
//     not, than the latest earlier one that has a count), FIRST ITERATION, UNKNOWN, NOT CHECKED
//     SINCE N, or NO ITERATION. A re-check or a Continue starts a fresh comparison. The
//     open in-scope Critical/Major differences of the last iteration; its in-scope Minor ones in
//     their own section; out-of-scope findings separately; "Iterations judged: K", the number of
//     distinct iteration numbers where any pair is PASS or FAIL (a blocker pass costs none), which
//     the view's per-task budget of 8 counts against. A pair with no iteration yet is listed
//     and keeps the view from PASS. Deterministic: same files, same text. When no pair has an
//     iteration yet, including when <root> does not exist yet, it writes nothing and exits 2.
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pairDir } from '../../capturing-ui-evidence/scripts/pair-dirs.mjs';
import { checkReport, differenceRows, isBlockingRow } from './check-report.mjs';
import { checkVisualReportFiles, isBlockingFinding } from './check-visual-report.mjs';

const NOT_RUN = 'VERIFICATION NOT RUN';

// The verdict heading is read exactly as check-report.mjs reads it.
function numericVerdict(reportPath) {
  if (!existsSync(reportPath)) return { verdict: NOT_RUN, problems: [`${reportPath} does not exist`] };
  const text = readFileSync(reportPath, 'utf8');
  const problems = checkReport(text);
  if (problems.length > 0) return { verdict: NOT_RUN, problems };
  const verdict = /^## Verification Result: (.*?)\s*$/m.exec(text)[1];
  return { verdict, problems: [] };
}

function visualVerdict(visualPath, expectedPath, actualPath) {
  if (!existsSync(visualPath)) return { verdict: NOT_RUN, problems: [`${visualPath} does not exist`] };
  const problems = checkVisualReportFiles(visualPath, expectedPath, actualPath);
  if (problems.length > 0) return { verdict: NOT_RUN, problems };
  return { verdict: JSON.parse(readFileSync(visualPath, 'utf8')).verdict, problems: [] };
}

export function mergeVerdicts(numeric, visual) {
  if (numeric === 'PASS' && visual === 'PASS') return 'PASS';
  if (numeric === NOT_RUN || visual === NOT_RUN) return NOT_RUN;
  return 'FAIL';
}

function reasonFor(verdict, numeric, visual) {
  const parts = [['numeric judge', numeric], ['visual judge', visual]].map(([name, j]) => {
    const detail = j.problems.length ? ` (${j.problems.join('; ')})` : '';
    return `${name} ${j.verdict}${detail}`;
  });
  if (verdict === 'PASS') return 'both judges passed';
  return parts.join('; ');
}

function findExpected(iterationDir, explicit) {
  if (explicit) return explicit;
  const pairDir = dirname(iterationDir);
  return [join(pairDir, 'figma-expected.png'), join(pairDir, 'expected', 'expected.png')].find(existsSync)
    ?? join(pairDir, 'figma-expected.png');
}

export function mergeIteration(iterationDir, expectedArg) {
  const dir = resolve(iterationDir);
  const numeric = numericVerdict(join(dir, 'numeric-design-review.md'));
  const visual = visualVerdict(join(dir, 'visual.json'), findExpected(dir, expectedArg), join(dir, 'actual.png'));
  const verdict = mergeVerdicts(numeric.verdict, visual.verdict);
  const result = { verdict, numeric, visual, reason: reasonFor(verdict, numeric, visual) };
  writeFileSync(join(dir, 'verdict.json'), `${JSON.stringify(result, null, 2)}\n`);
  return result;
}

const dirs = (parent, test) => readdirSync(parent).filter((n) => test(n) && statSync(join(parent, n)).isDirectory());
const readJson = (p) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return null; } };
const cell = (s) => String(s).replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();
const JUDGED = ['PASS', 'FAIL'];
const minorFinding = (f) => f.scope === 'in-scope' && f.severity === 'minor';
const rowText = (r) => `${cell(r.property)}: expected ${cell(r.expected || '?')}, actual ${cell(r.actual || '?')}`;
const severityName = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// What one iteration's judges found, read only from a judge whose verdict.json entry is PASS or
// FAIL (its file passed its check). count: open in-scope Critical/Major differences, or null when
// the merged verdict is neither PASS nor FAIL.
function judged(itDir, v) {
  const numericOk = JUDGED.includes(v?.numeric?.verdict);
  const visualOk = JUDGED.includes(v?.visual?.verdict);
  const reportPath = join(itDir, 'numeric-design-review.md');
  const rows = numericOk && existsSync(reportPath) ? differenceRows(readFileSync(reportPath, 'utf8')).rows : [];
  const visual = visualOk ? readJson(join(itDir, 'visual.json')) : null;
  const findings = Array.isArray(visual?.findings) ? visual.findings : [];
  const count = JUDGED.includes(v?.verdict)
    ? rows.filter(isBlockingRow).length + findings.filter(isBlockingFinding).length
    : null;
  return { rows, findings, count };
}

// The no-progress line of one pair, read from the open Critical/Major count of its iterations
// numbered `since` or higher: the iterations of the current run.
function progressLine(pair, all, since) {
  const counted = all.filter((c) => Number(c.n) >= since);
  if (counted.length === 0) {
    const latest = all[all.length - 1];
    return `- ${pair}: NOT CHECKED SINCE ${since} (last: iteration ${latest.n}, ${latest.verdict})`;
  }
  const last = counted[counted.length - 1];
  const at = (c) => `iteration ${c.n}: ${c.count ?? '-'} open Critical/Major`;
  if (last.verdict === 'PASS') return `- ${pair}: PASS (${at(last)})`;
  if (last.count === null) return `- ${pair}: UNKNOWN (${at(last)}, ${last.verdict}; no count to compare)`;
  const prev = counted.slice(0, -1).reverse().find((c) => c.count !== null);
  if (!prev) return `- ${pair}: FIRST ITERATION (${at(last)})`;
  const word = last.count < prev.count ? 'PROGRESS' : 'NO PROGRESS';
  return `- ${pair}: ${word} (${at(last)}; iteration ${prev.n}: ${prev.count})`;
}

// view: one entry of ui-views.json's views; root: the ui-verification directory.
export function buildSummary(view, root, since = 1) {
  const pairs = view.pairs.map((p) => ({ pair: String(p.id), dir: pairDir(root, view, p) }));
  const iterationsOf = (dir) => (existsSync(dir) ? dirs(dir, (n) => /^iteration-\d+$/.test(n)) : [])
    .sort((a, b) => Number(a.slice(10)) - Number(b.slice(10)));
  if (pairs.every(({ dir }) => iterationsOf(dir).length === 0)) return null;

  const lines = [`# ${view.id}`, ''];
  const open = [];
  const minor = [];
  const outOfScope = [];
  const rows = [];
  const progress = [];
  const last = [];
  const judgedNumbers = new Set();
  for (const { pair, dir } of pairs) {
    const iterations = iterationsOf(dir);
    if (iterations.length === 0) {
      rows.push(`| ${cell(pair)} | - | no iteration | - | - | - |`);
      last.push('no iteration');
      progress.push(`- ${pair}: NO ITERATION`);
      open.push(`- ${pair}: no iteration-<N>/ in ${dir}`);
      continue;
    }
    const counted = [];
    iterations.forEach((it, i) => {
      const n = it.slice(10);
      const itDir = join(dir, it);
      const v = readJson(join(itDir, 'verdict.json'));
      if (JUDGED.includes(v?.verdict)) judgedNumbers.add(Number(n));
      const { rows: diffRows, findings, count } = judged(itDir, v);
      counted.push({ n, count, verdict: v?.verdict ?? 'no verdict.json' });
      rows.push(`| ${cell(pair)} | ${n} | ${v?.verdict ?? 'no verdict.json'} | ${v?.numeric?.verdict ?? '-'} | ${v?.visual?.verdict ?? '-'} | ${count ?? '-'} |`);
      for (const r of diffRows.filter((x) => x.scope === 'out-of-scope')) {
        outOfScope.push(`- ${pair} (iteration ${n}), numeric, ${severityName(r.severity)}: ${rowText(r)}`);
      }
      for (const f of findings.filter((x) => x.scope === 'out-of-scope')) {
        outOfScope.push(`- ${pair} (iteration ${n}), ${f.category} at [${f.region}]: ${cell(f.description)} (reason: ${cell(f.reason ?? 'none given')})`);
      }
      if (i !== iterations.length - 1) return;
      last.push(v?.verdict ?? 'no verdict.json');
      for (const r of diffRows.filter((x) => x.scope === 'in-scope' && x.severity === 'minor')) {
        minor.push(`- ${pair} (iteration ${n}), numeric: ${rowText(r)}`);
      }
      for (const f of findings.filter(minorFinding)) {
        minor.push(`- ${pair} (iteration ${n}), visual, ${f.category} at [${f.region}]: ${cell(f.description)}`);
      }
      if (v?.verdict === 'PASS') return;
      for (const f of findings.filter(isBlockingFinding)) {
        open.push(`- ${pair} (iteration ${n}), visual, ${severityName(f.severity)}, ${f.category} at [${f.region}]: ${cell(f.description)}`);
      }
      for (const r of diffRows.filter(isBlockingRow)) {
        open.push(`- ${pair} (iteration ${n}), numeric, ${severityName(r.severity)}: ${rowText(r)}`);
      }
      if (v && v.verdict === NOT_RUN) open.push(`- ${pair} (iteration ${n}): ${cell(v.reason)}`);
      if (!v) open.push(`- ${pair} (iteration ${n}): no verdict.json; run merge-verdicts.mjs on it`);
    });
    progress.push(progressLine(pair, counted, since));
  }
  const overall = last.every((v) => v === 'PASS') ? 'PASS' : last.includes('FAIL') ? 'FAIL' : last.includes(NOT_RUN) ? NOT_RUN : 'INCOMPLETE';
  lines.push(`Verdict of the last iteration of every pair: ${overall}`, '');
  lines.push(`Iterations judged: ${judgedNumbers.size}${judgedNumbers.size ? ` (${[...judgedNumbers].sort((a, b) => a - b).join(', ')})` : ''}`, '');
  lines.push('## Verdict per pair per iteration', '', '| Pair | Iteration | Verdict | Numeric judge | Visual judge | Open Critical/Major |', '| --- | --- | --- | --- | --- | --- |', ...rows, '');
  lines.push('## Progress per pair (last iteration against the previous one)', '', `Iterations compared: ${since} and later.`, '', ...progress, '');
  lines.push('## Open in-scope differences (last iteration)', '', ...(open.length ? open : ['None.']), '');
  lines.push('## Minor differences — fix in one batch or accept', '', ...(minor.length ? minor : ['None.']), '');
  lines.push('## Out-of-scope findings', '', ...(outOfScope.length ? outOfScope : ['None.']), '');
  return lines.join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
  const usage = 'usage: node merge-verdicts.mjs <iteration-dir> [--expected <png>] | --summary <view-id> --views <ui-views.json> --root <ui-verification> [--since <iteration>] [--out <file>]';
  if (args[0] === '--summary') {
    const viewId = args[1];
    const viewsFile = opt('--views');
    const root = opt('--root');
    const sinceArg = opt('--since');
    const since = sinceArg === undefined ? 1 : Number(sinceArg);
    if (!viewId || viewId.startsWith('--') || !viewsFile || !root || !Number.isInteger(since) || since < 1) { console.error(usage); process.exit(2); }
    const view = (readJson(resolve(viewsFile))?.views ?? []).find((v) => v.id === viewId);
    if (!view || !Array.isArray(view.pairs) || view.pairs.length === 0) { console.error(`no view "${viewId}" with pairs in ${viewsFile}`); process.exit(2); }
    const text = buildSummary(view, root, since);
    if (text === null) { console.error(`no pair of view "${viewId}" has an iteration-<N>/ under ${root}${existsSync(root) ? '' : ' (it does not exist yet)'}`); process.exit(2); }
    const out = opt('--out') ?? join(resolve(root), `${viewId}.summary.md`);
    writeFileSync(out, text);
    console.log(out);
  } else {
    const dir = args[0];
    if (!dir || dir.startsWith('--') || !existsSync(dir)) { console.error(usage); process.exit(2); }
    const r = mergeIteration(dir, opt('--expected'));
    console.log(`${r.verdict}: ${r.reason}`);
  }
}
