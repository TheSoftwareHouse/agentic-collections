#!/usr/bin/env node
// Merges the two judges' verdicts for one pair's iteration, and summarises a view.
//   node merge-verdicts.mjs <iteration-dir> [--expected <png>]
//     numeric-design-review.md (numeric judge, validated by check-report.mjs) + visual.json (visual judge,
//     validated by check-visual-report.mjs) -> verdict.json. PASS only when both PASS; either
//     VERIFICATION NOT RUN -> VERIFICATION NOT RUN; otherwise FAIL. A missing or invalid input
//     counts as VERIFICATION NOT RUN for that judge, with the problems recorded.
//     The actual image is <iteration-dir>/actual.png; the expected image is --expected, else
//     the first of <iteration-dir>/../figma-expected.png, ../expected/expected.png.
//   node merge-verdicts.mjs --summary <view-id> --views <ui-views.json> --root <ui-verification> [--out <file>]
//     Finds each pair's directory as check-pairs.mjs does (capturing-ui-evidence's pair-dirs.mjs)
//     and writes <root>/<view-id>.summary.md from its iteration-<N>/ verdict.json, visual.json
//     and numeric-design-review.md files: verdict per pair per iteration, open in-scope differences of the last
//     iteration, out-of-scope findings listed separately. A pair with no iteration yet is listed
//     and keeps the view from PASS. Deterministic: same files, same text. When no pair has an
//     iteration yet, including when <root> does not exist yet, it writes nothing and exits 2.
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pairDir } from '../../capturing-ui-evidence/scripts/pair-dirs.mjs';
import { checkReport } from './check-report.mjs';
import { checkVisualReportFiles } from './check-visual-report.mjs';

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
const PLACEHOLDER = /^(n\/?a|none|no fixes( needed)?|nothing( to fix)?)(\s*[-—–:.].*)?$/i;

// Non-placeholder lines of the numeric report's "Recommended Fixes" section.
function recommendedFixes(reportPath) {
  if (!existsSync(reportPath)) return [];
  const out = [];
  let inside = false;
  for (const line of readFileSync(reportPath, 'utf8').split(/\r?\n/)) {
    if (/^#{1,6}\s/.test(line)) inside = /^#{1,6}\s+Recommended Fixes\s*$/.test(line);
    else if (inside) {
      const t = line.trim();
      if (!t || /^`{3,}/.test(t) || /^\|[\s:|-]+\|?$/.test(t)) continue;
      const text = t.replace(/^(?:[-*]\s+)/, '').replace(/[`_*]/g, '').trim();
      if (!PLACEHOLDER.test(text)) out.push(t.replace(/^(?:[-*]\s+)/, ''));
    }
  }
  return out;
}

// view: one entry of ui-views.json's views; root: the ui-verification directory.
export function buildSummary(view, root) {
  const pairs = view.pairs.map((p) => ({ pair: String(p.id), dir: pairDir(root, view, p) }));
  const iterationsOf = (dir) => (existsSync(dir) ? dirs(dir, (n) => /^iteration-\d+$/.test(n)) : [])
    .sort((a, b) => Number(a.slice(10)) - Number(b.slice(10)));
  if (pairs.every(({ dir }) => iterationsOf(dir).length === 0)) return null;

  const lines = [`# ${view.id}`, ''];
  const open = [];
  const outOfScope = [];
  const rows = [];
  const last = [];
  for (const { pair, dir } of pairs) {
    const iterations = iterationsOf(dir);
    if (iterations.length === 0) {
      rows.push(`| ${cell(pair)} | - | no iteration | - | - |`);
      last.push('no iteration');
      open.push(`- ${pair}: no iteration-<N>/ in ${dir}`);
      continue;
    }
    iterations.forEach((it, i) => {
      const v = readJson(join(dir, it, 'verdict.json'));
      rows.push(`| ${cell(pair)} | ${it.slice(10)} | ${v?.verdict ?? 'no verdict.json'} | ${v?.numeric?.verdict ?? '-'} | ${v?.visual?.verdict ?? '-'} |`);
      if (i !== iterations.length - 1) return;
      last.push(v?.verdict ?? 'no verdict.json');
      const itDir = join(dir, it);
      const visual = readJson(join(itDir, 'visual.json'));
      const findings = Array.isArray(visual?.findings) ? visual.findings : [];
      if (v?.verdict !== 'PASS') {
        for (const f of findings.filter((x) => x.scope === 'in-scope')) {
          open.push(`- ${pair} (iteration ${it.slice(10)}), visual, ${f.category} at [${f.region}]: ${cell(f.description)}`);
        }
        if (v?.numeric?.verdict === 'FAIL') {
          for (const fix of recommendedFixes(join(itDir, 'numeric-design-review.md'))) open.push(`- ${pair} (iteration ${it.slice(10)}), numeric: ${cell(fix)}`);
        }
        if (v && v.verdict === NOT_RUN) open.push(`- ${pair} (iteration ${it.slice(10)}): ${cell(v.reason)}`);
        if (!v) open.push(`- ${pair} (iteration ${it.slice(10)}): no verdict.json; run merge-verdicts.mjs on it`);
      }
      for (const f of findings.filter((x) => x.scope === 'out-of-scope')) {
        outOfScope.push(`- ${pair} (iteration ${it.slice(10)}), ${f.category} at [${f.region}]: ${cell(f.description)} (reason: ${cell(f.reason ?? 'none given')})`);
      }
    });
  }
  const overall = last.every((v) => v === 'PASS') ? 'PASS' : last.includes('FAIL') ? 'FAIL' : last.includes(NOT_RUN) ? NOT_RUN : 'INCOMPLETE';
  lines.push(`Verdict of the last iteration of every pair: ${overall}`, '');
  lines.push('## Verdict per pair per iteration', '', '| Pair | Iteration | Verdict | Numeric judge | Visual judge |', '| --- | --- | --- | --- | --- |', ...rows, '');
  lines.push('## Open in-scope differences (last iteration)', '', ...(open.length ? open : ['None.']), '');
  lines.push('## Out-of-scope findings', '', ...(outOfScope.length ? outOfScope : ['None.']), '');
  return lines.join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
  const usage = 'usage: node merge-verdicts.mjs <iteration-dir> [--expected <png>] | --summary <view-id> --views <ui-views.json> --root <ui-verification> [--out <file>]';
  if (args[0] === '--summary') {
    const viewId = args[1];
    const viewsFile = opt('--views');
    const root = opt('--root');
    if (!viewId || viewId.startsWith('--') || !viewsFile || !root) { console.error(usage); process.exit(2); }
    const view = (readJson(resolve(viewsFile))?.views ?? []).find((v) => v.id === viewId);
    if (!view || !Array.isArray(view.pairs) || view.pairs.length === 0) { console.error(`no view "${viewId}" with pairs in ${viewsFile}`); process.exit(2); }
    const text = buildSummary(view, root);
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
