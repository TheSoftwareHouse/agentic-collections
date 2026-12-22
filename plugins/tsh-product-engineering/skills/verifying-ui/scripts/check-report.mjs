#!/usr/bin/env node
// Checks a UI verification report against the contract in references/report-format.md
// and the orchestrator's gate: the literal verdict heading, the required sections, no FAIL
// with an empty Recommended Fixes unless Clarification Needed holds an item (which the
// orchestrator raises with the user), and the Differences table's severities: every row is
// Critical, Major or Minor (case-insensitive), the NONE row N/A; FAIL needs at least one
// in-scope Critical or Major row and PASS has none, though it may carry Minor rows. An optional
// Scope column (in-scope | out-of-scope) takes a row out of that rule; without it every row is
// in-scope. Usage: node check-report.mjs <numeric-design-review.md>
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const VERDICTS = ['PASS', 'FAIL', 'VERIFICATION NOT RUN'];
const REQUIRED = ['Component', 'Artifact Directory', 'Artifact Status', 'Blocker Resolution', 'Recommended Fixes'];

// N/A, None, _None_, "No fixes needed" (optionally followed by an explanation) in a list item,
// a paragraph or a table cell. A table's header row and separator row are not fixes.
const PLACEHOLDER = /^(n\/?a|none|no fixes( needed)?|nothing( to fix)?)(\s*[-—–:.].*)?$/i;
function onlyPlaceholders(lines) {
  const rows = lines.map((l) => l.trim()).filter((l) => l && !/^`{3,}/.test(l));
  const cells = [];
  rows.forEach((row, i) => {
    if (!row.startsWith('|')) { cells.push(row); return; }
    if (/^\|[\s:|-]+\|?$/.test(row) || /^\|[\s:|-]+\|?$/.test(rows[i + 1] ?? '')) return;
    cells.push(...row.split('|').slice(1, row.endsWith('|') ? -1 : undefined));
  });
  const text = cells.map((c) => c.replace(/^\s*(?:[-*]\s+)?/, '').replace(/[`_*]/g, '').trim()).filter(Boolean);
  return text.every((t) => PLACEHOLDER.test(t));
}

// The lines under a "Clarification Needed" heading of any level, up to the next heading.
function clarificationLines(lines) {
  const out = [];
  let inside = false;
  for (const line of lines) {
    if (/^#{1,6}\s/.test(line)) inside = /^#{1,6}\s+Clarification Needed\s*$/.test(line);
    else if (inside) out.push(line);
  }
  return out;
}

const SEVERITIES = ['critical', 'major', 'minor'];
const plain = (c) => c.replace(/\\\|/g, '|').trim().replace(/^[`_*]+|[`_*]+$/g, '').trim();
const splitRow = (row) => {
  const cells = row.trim().split(/(?<!\\)\|/).slice(1);
  if (row.trim().endsWith('|')) cells.pop();
  return cells.map(plain);
};

// The rows of every table under a "Differences" heading of any level, up to the next heading:
// { rows: [{ property, expected, actual, severity, scope }], problems }. severity is lower-case
// critical, major or minor, or null on the NONE row; scope is in-scope unless a Scope column says
// out-of-scope.
export function differenceRows(text) {
  const rows = [];
  const problems = [];
  const lines = [];
  let inside = false;
  for (const line of text.split(/\r?\n/)) {
    if (/^#{1,6}\s/.test(line)) inside = /^#{1,6}\s+Differences\s*$/.test(line);
    else if (inside) lines.push(line.trim());
  }
  let header = null;
  lines.forEach((line, i) => {
    if (!line.startsWith('|')) { header = null; return; }
    if (/^\|[\s:|-]+\|?$/.test(line)) return;
    if (header === null) {
      const names = splitRow(line).map((c) => c.toLowerCase());
      const col = (re) => names.findIndex((n) => re.test(n));
      header = { severity: col(/^severity$/), scope: col(/^scope$/), property: col(/^property/), expected: col(/^expected/), actual: col(/^actual/) };
      if (header.severity < 0) problems.push('the Differences table has no "Severity" column');
      return;
    }
    if (header.severity < 0) return;
    const cells = splitRow(line);
    const get = (k) => (header[k] >= 0 ? cells[header[k]] ?? '' : '');
    const property = header.property >= 0 ? get('property') : cells[0] ?? '';
    const at = `Differences row "${property}"`;
    const none = /^none$/i.test(property);
    const sev = get('severity').toLowerCase();
    let severity = null;
    if (none) {
      if (!/^n\/?a$/.test(sev)) problems.push(`${at}: the NONE row's severity must be N/A, not "${get('severity')}"`);
    } else if (SEVERITIES.includes(sev)) severity = sev;
    else problems.push(`${at}: severity "${get('severity')}" is not Critical, Major or Minor`);
    let scope = 'in-scope';
    if (header.scope >= 0 && !none) {
      const s = get('scope').toLowerCase();
      if (s === 'in-scope' || s === 'out-of-scope') scope = s;
      else problems.push(`${at}: scope "${get('scope')}" is not in-scope or out-of-scope`);
    }
    if (!none) rows.push({ property, expected: get('expected'), actual: get('actual'), severity, scope });
  });
  return { rows, problems };
}

export const isBlockingRow = (r) => r.scope === 'in-scope' && (r.severity === 'critical' || r.severity === 'major');

export function checkReport(text) {
  const problems = [];
  const lines = text.split(/\r?\n/);

  const heading = /^## Verification Result: (.*?)\s*$/;
  const headings = lines.map((l) => heading.exec(l)).filter(Boolean);
  let verdict = null;
  if (headings.length === 0) {
    problems.push('missing the literal heading "## Verification Result: <PASS|FAIL|VERIFICATION NOT RUN>"');
  } else {
    if (headings.length > 1) problems.push(`"## Verification Result" appears ${headings.length} times; it must appear once`);
    const value = headings[0][1];
    if (VERDICTS.includes(value)) verdict = value;
    else problems.push(`verdict "${value}" is not one of ${VERDICTS.join(', ')}`);
  }

  const sections = new Map();
  let current = null;
  for (const line of lines) {
    const m = /^### (.+?)\s*$/.exec(line);
    if (m) {
      current = m[1];
      if (sections.has(current)) problems.push(`section "${current}" appears more than once`);
      else sections.set(current, []);
    } else if (/^##\s/.test(line)) current = null;
    else if (current && sections.has(current)) sections.get(current).push(line);
  }
  for (const name of REQUIRED) {
    if (!sections.has(name)) problems.push(`missing required section "### ${name}"`);
    else if (sections.get(name).join('').trim() === '') problems.push(`section "### ${name}" is empty; write UNKNOWN and say why`);
  }

  if (verdict === 'FAIL' && sections.has('Recommended Fixes') && onlyPlaceholders(sections.get('Recommended Fixes')) && onlyPlaceholders(clarificationLines(lines))) {
    problems.push('verdict is FAIL but "Recommended Fixes" is empty, NONE or only placeholders, and "Clarification Needed" holds no item: treat it as VERIFICATION NOT RUN');
  }

  const differences = differenceRows(text);
  problems.push(...differences.problems);
  const blocking = differences.rows.filter(isBlockingRow).length;
  if (verdict === 'FAIL' && blocking === 0) problems.push('verdict is FAIL but no in-scope Differences row is Critical or Major: a FAIL needs one, Minor differences alone are a PASS');
  if (verdict === 'PASS' && blocking > 0) problems.push(`verdict is PASS but ${blocking} in-scope Differences row(s) are Critical or Major`);
  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = process.argv[2];
  if (!file) {
    console.error('usage: node check-report.mjs <numeric-design-review.md>');
    process.exit(2);
  }
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch (e) {
    console.error(`cannot read ${file}: ${e.message}`);
    process.exit(2);
  }
  const problems = checkReport(text);
  if (problems.length === 0) {
    console.log('OK');
  } else {
    for (const p of problems) console.log(`PROBLEM: ${p}`);
    process.exit(1);
  }
}
