#!/usr/bin/env node
// Checks a visual judge's visual.json: the schema, verdict/finding consistency (every finding has
// a severity of critical, major or minor; FAIL needs an in-scope critical or major finding; PASS
// has none, though it may carry in-scope minor findings), every region inside the actual image,
// an out-of-scope finding carries a reason, and the recorded image sizes equal the real PNG sizes
// (read from the IHDR chunk, no image library).
// Usage: node check-visual-report.mjs <visual.json> --expected <png> --actual <png>
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const VERDICTS = ['PASS', 'FAIL', 'VERIFICATION NOT RUN'];
const CATEGORIES = ['Structure', 'Layout', 'Dimensions', 'Visual', 'Components'];
const SEVERITIES = ['critical', 'major', 'minor'];
// An in-scope critical or major finding: what makes a visual FAIL, and what the summary counts.
export const isBlockingFinding = (f) => f.scope === 'in-scope' && (f.severity === 'critical' || f.severity === 'major');
const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

// { w, h } of a PNG buffer, or null when it is not a PNG with a readable IHDR.
export function pngSize(buf) {
  if (buf.length < 24 || !buf.subarray(0, 8).equals(SIGNATURE) || buf.toString('latin1', 12, 16) !== 'IHDR') return null;
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

const isDim = (v) => Number.isInteger(v) && v > 0;
const isStr = (v) => typeof v === 'string' && v.trim() !== '';

// expected / actual: { w, h } read from the real PNGs, or null when the image is not a PNG.
export function checkVisualReport(report, { expected, actual }) {
  const problems = [];
  if (report === null || typeof report !== 'object' || Array.isArray(report)) return ['visual.json is not a JSON object'];

  if (!isStr(report.view)) problems.push('"view" must be a non-empty string');
  if (!isStr(report.pair)) problems.push('"pair" must be a non-empty string');
  if (!VERDICTS.includes(report.verdict)) problems.push(`verdict "${report.verdict}" is not one of ${VERDICTS.join(', ')}`);

  if (!expected) problems.push('the expected image is not a readable PNG');
  if (!actual) problems.push('the actual image is not a readable PNG');
  const images = report.images;
  if (images === null || typeof images !== 'object') {
    problems.push('"images" must hold expected and actual sizes');
  } else {
    for (const [name, real] of [['expected', expected], ['actual', actual]]) {
      const rec = images[name];
      if (!rec || !isDim(rec.w) || !isDim(rec.h)) problems.push(`"images.${name}" must be { w, h } in whole pixels`);
      else if (real && (rec.w !== real.w || rec.h !== real.h)) {
        problems.push(`"images.${name}" says ${rec.w}x${rec.h} but the PNG is ${real.w}x${real.h}`);
      }
    }
  }

  if (!Array.isArray(report.findings)) {
    problems.push('"findings" must be an array');
    return problems;
  }
  let blocking = 0;
  report.findings.forEach((f, i) => {
    const at = `finding ${i + 1}`;
    if (f === null || typeof f !== 'object') { problems.push(`${at} is not an object`); return; }
    const r = f.region;
    if (!Array.isArray(r) || r.length !== 4 || !r.every(Number.isFinite)) {
      problems.push(`${at}: "region" must be [x, y, w, h] numbers`);
    } else {
      const [x, y, w, h] = r;
      if (w <= 0 || h <= 0) problems.push(`${at}: region width and height must be positive`);
      else if (x < 0 || y < 0) problems.push(`${at}: region [${r}] starts outside the image`);
      else if (actual && (x + w > actual.w || y + h > actual.h)) {
        problems.push(`${at}: region [${r}] is outside the ${actual.w}x${actual.h} actual image`);
      }
    }
    if (!CATEGORIES.includes(f.category)) problems.push(`${at}: category "${f.category}" is not one of ${CATEGORIES.join(', ')}`);
    if (!isStr(f.description)) problems.push(`${at}: "description" must be a non-empty string`);
    if (!SEVERITIES.includes(f.severity)) problems.push(`${at}: severity "${f.severity}" is not one of ${SEVERITIES.join(', ')}`);
    if (isBlockingFinding(f)) blocking += 1;
    if (f.scope === 'out-of-scope') {
      if (!isStr(f.reason)) problems.push(`${at}: an out-of-scope finding needs a "reason"`);
    } else if (f.scope !== 'in-scope') problems.push(`${at}: scope "${f.scope}" is not in-scope or out-of-scope`);
  });

  if (report.verdict === 'FAIL' && blocking === 0) problems.push('verdict is FAIL but no in-scope finding is critical or major');
  if (report.verdict === 'PASS' && blocking > 0) problems.push(`verdict is PASS but ${blocking} in-scope finding(s) are critical or major`);
  return problems;
}

// Reads the three files; a file that cannot be read or parsed is a problem, not a crash.
export function checkVisualReportFiles(visualPath, expectedPath, actualPath) {
  let report;
  try {
    report = JSON.parse(readFileSync(visualPath, 'utf8'));
  } catch (e) {
    return [`cannot read ${visualPath} as JSON: ${e.message}`];
  }
  const size = (p) => { try { return pngSize(readFileSync(p)); } catch { return null; } };
  return checkVisualReport(report, { expected: size(expectedPath), actual: size(actualPath) });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
  const file = args[0];
  const expected = opt('--expected');
  const actual = opt('--actual');
  if (!file || file.startsWith('--') || !expected || !actual) {
    console.error('usage: node check-visual-report.mjs <visual.json> --expected <png> --actual <png>');
    process.exit(2);
  }
  const problems = checkVisualReportFiles(file, expected, actual);
  if (problems.length === 0) {
    console.log('OK');
  } else {
    for (const p of problems) console.log(`PROBLEM: ${p}`);
    process.exit(1);
  }
}
