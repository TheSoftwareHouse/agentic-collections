// The first group drives a fake playwright-cli and always runs; the last renders in a real browser
// and is skipped when no playwright-cli binary is installed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('../build-final-results.mjs', import.meta.url));
const FIXTURE = fileURLToPath(new URL('../fixtures/task', import.meta.url));
// A real playwright-cli for the browser test, from the environment; the test skips without one.
const REAL_CLI = process.env.PLAYWRIGHT_CLI_BIN ?? '';

const made = [];
process.on('exit', () => made.forEach((d) => rmSync(d, { recursive: true, force: true })));
const tmp = () => { const d = realpathSync(mkdtempSync(join(tmpdir(), 'bfr-'))); made.push(d); return d; };

// A repository holding specifications/t1 (the fixture, with or without its finished final-results).
function taskRepo({ withFinal }) {
  const d = tmp();
  execFileSync('git', ['init', '-q'], { cwd: d });
  const task = join(d, 'specifications/t1');
  cpSync(FIXTURE, task, { recursive: true });
  if (!withFinal) rmSync(join(task, 'final-results'), { recursive: true, force: true });
  return { d, task };
}

// A stand-in binary: logs argv, writes bytes for `screenshot`, copies the page it opened aside.
function fakeCli() {
  const dir = tmp();
  const bin = join(dir, 'fake-cli.mjs');
  writeFileSync(bin, `#!/usr/bin/env node
import { appendFileSync, copyFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const a = process.argv.slice(2).filter((x) => !x.startsWith('-s='));
appendFileSync(process.env.FAKE_LOG, a.join(' ') + '\\n');
if (a[0] === 'open') copyFileSync(fileURLToPath(a[1]), process.env.FAKE_LOG + '.' + a[1].split('/').pop());
if (a[0] === 'screenshot') writeFileSync(a.find((x) => x.startsWith('--filename=')).slice(11), 'png bytes');
`);
  chmodSync(bin, 0o755);
  return { bin, log: join(dir, 'log.txt') };
}
const build = (task, extra = [], env = {}) =>
  spawnSync(process.execPath, [SCRIPT, task, ...extra], { encoding: 'utf8', cwd: tmp(), env: { ...process.env, ...env } });

test('--check passes on the complete fixture', () => {
  const { task } = taskRepo({ withFinal: true });
  const r = build(task, ['--check']);
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test('--check fails when summary.md links a video that is missing', () => {
  const { task } = taskRepo({ withFinal: true });
  unlinkSync(join(task, 'final-results/demo.mp4'));
  const r = build(task, ['--check']);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /video missing/);
});

test('--check accepts no video when summary.md says it was not recorded', () => {
  const { task } = taskRepo({ withFinal: true });
  unlinkSync(join(task, 'final-results/demo.mp4'));
  writeFileSync(join(task, 'final-results/summary.md'), '# Final results\n\n## Demo video\n\nDemo video: not recorded.\n');
  const r = build(task, ['--check']);
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test('--check fails when one side-by-side is missing', () => {
  const { task } = taskRepo({ withFinal: true });
  unlinkSync(join(task, 'final-results/settings/1280-dark-en-default-side-by-side.png'));
  const r = build(task, ['--check']);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /settings\/1280-dark-en-default: sideBySide image missing/);
  assert.doesNotMatch(r.stdout, /notes/);
});

test('build copies the last passing iteration, renders the pages, writes summary.md and excludes the folder once', () => {
  const { d, task } = taskRepo({ withFinal: false });
  const video = join(tmp(), 'walkthrough.mp4');
  writeFileSync(video, 'not a real video\n');
  const decisions = join(tmp(), 'decisions.md');
  writeFileSync(decisions, '- Kept the compact spacing.\n');
  const fake = fakeCli();
  const env = { PLAYWRIGHT_CLI_BIN: fake.bin, FAKE_LOG: fake.log };
  const r = build(task, ['--video', video, '--decisions', decisions], env);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const out = join(task, 'final-results');
  // notes: iteration 2 passed (40x32 implementation), not iteration 1.
  const actualBytes = (f) => readFileSync(join(out, f));
  assert.deepEqual(actualBytes('notes/375-light-en-default-implementation.png'), readFileSync(join(task, 'ui-verification/Notes-375/iteration-2/actual.png')));
  assert.deepEqual(actualBytes('notes/375-light-en-default-design.png'), readFileSync(join(task, 'ui-verification/Notes-375/expected/expected.png')));
  assert.deepEqual(actualBytes('settings/1280-dark-en-default-design.png'), readFileSync(join(task, 'ui-verification/settings-1280-dark-en-default/figma-expected.png')));
  assert.ok(existsSync(join(out, 'notes/375-light-en-default-side-by-side.png')));
  assert.ok(!existsSync(join(out, 'notes/375-light-en-default-side-by-side.html')), 'the temporary page is removed');
  assert.equal(readFileSync(join(out, 'demo.mp4'), 'utf8'), 'not a real video\n');
  // The page the CLI opened shows design and implementation side by side, from local files.
  const page = readFileSync(fake.log + '.375-light-en-default-side-by-side.html', 'utf8');
  assert.match(page, /375-light-en-default-design\.png.*375-light-en-default-implementation\.png/s);
  assert.doesNotMatch(page, /https?:/);
  assert.match(readFileSync(fake.log, 'utf8'), /^open file:\/\//m);
  const summary = readFileSync(join(out, 'summary.md'), 'utf8');
  assert.match(summary, /\| notes \| 375-light-en-default \| PASS \| 2 \|/);
  assert.match(summary, /\| settings \| 1280-dark-en-default \| PASS \| 1 \|/);
  assert.match(summary, /Components at \[0, 0, 40, 4\]: The global header differs.*the plan does not touch the header/);
  assert.match(summary, /demo\.mp4/);
  assert.match(summary, /\[demo\.mp4\]\(demo\.mp4\): AV1 video, which some players cannot decode\./);
  assert.match(summary, /Kept the compact spacing/);
  // Complete now, and excluded in the clone's info/exclude, once.
  assert.equal(build(task, ['--check']).status, 0);
  assert.equal(build(task, ['--video', video], env).status, 0);
  const exclude = readFileSync(join(d, '.git/info/exclude'), 'utf8').split('\n').filter((l) => l === '/specifications/t1/final-results/');
  assert.equal(exclude.length, 1);
  const status = execFileSync('git', ['status', '--porcelain'], { cwd: d, encoding: 'utf8' });
  assert.doesNotMatch(status, /final-results/);
});

test('a pair whose last iteration did not pass stops the build before anything is written', () => {
  const { task } = taskRepo({ withFinal: false });
  writeFileSync(join(task, 'ui-verification/Notes-375/iteration-2/verdict.json'), '{"verdict":"FAIL"}\n');
  const fake = fakeCli();
  const env = { PLAYWRIGHT_CLI_BIN: fake.bin, FAKE_LOG: fake.log };
  const r = build(task, [], env);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /notes\/375-light-en-default: last iteration 2 is FAIL, not PASS/);
  assert.ok(!existsSync(join(task, 'final-results')));
});

test('a later failing re-check outranks an earlier PASS', () => {
  const { task } = taskRepo({ withFinal: false });
  const it3 = join(task, 'ui-verification/Notes-375/iteration-3');
  mkdirSync(it3);
  writeFileSync(join(it3, 'verdict.json'), '{"verdict":"VERIFICATION NOT RUN"}\n');
  // A later iteration without a verdict.json (a capture still running) does not count.
  mkdirSync(join(task, 'ui-verification/Notes-375/iteration-4'));
  const fake = fakeCli();
  const r = build(task, [], { PLAYWRIGHT_CLI_BIN: fake.bin, FAKE_LOG: fake.log });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /notes\/375-light-en-default: last iteration 3 is VERIFICATION NOT RUN, not PASS/);
  assert.doesNotMatch(r.stderr, /settings/);
});

test('--include-unresolved builds an escalated pair from its last iteration and lists it', () => {
  const { task } = taskRepo({ withFinal: false });
  const it3 = join(task, 'ui-verification/Notes-375/iteration-3');
  mkdirSync(it3);
  writeFileSync(join(it3, 'verdict.json'), '{"verdict":"FAIL"}\n');
  writeFileSync(join(it3, 'actual.png'), readFileSync(join(task, 'ui-verification/Notes-375/iteration-1/actual.png')));
  // A later capture that did not run has a verdict but no image: the FAIL's images are shown.
  const it4 = join(task, 'ui-verification/Notes-375/iteration-4');
  mkdirSync(it4);
  writeFileSync(join(it4, 'verdict.json'), '{"verdict":"VERIFICATION NOT RUN"}\n');
  const fake = fakeCli();
  const env = { PLAYWRIGHT_CLI_BIN: fake.bin, FAKE_LOG: fake.log };
  assert.equal(build(task, [], env).status, 1, 'without the flag it still stops');
  const r = build(task, ['--include-unresolved', 'notes'], env);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const out = join(task, 'final-results');
  assert.deepEqual(readFileSync(join(out, 'notes/375-light-en-default-implementation.png')), readFileSync(join(it3, 'actual.png')));
  const summary = readFileSync(join(out, 'summary.md'), 'utf8');
  assert.match(summary, /\| notes \| 375-light-en-default \| FAIL \| 3 \|/);
  assert.match(summary, /\| settings \| 1280-dark-en-default \| PASS \| 1 \|/);
  assert.match(summary, /## Unresolved pairs[\s\S]*- notes\/375-light-en-default: last iteration 4: VERIFICATION NOT RUN; images from iteration 3 \(FAIL\)/);
  assert.doesNotMatch(summary, /settings\/1280-dark-en-default: last iteration/);
  assert.equal(build(task, ['--check']).status, 0);
});

test('--include-unresolved lets in only the named views: any other unpassed pair still stops the build', () => {
  const { task } = taskRepo({ withFinal: false });
  writeFileSync(join(task, 'ui-verification/Notes-375/iteration-2/verdict.json'), '{"verdict":"FAIL"}\n');
  writeFileSync(join(task, 'ui-verification/settings-1280-dark-en-default/iteration-1/verdict.json'), '{"verdict":"FAIL"}\n');
  const fake = fakeCli();
  const env = { PLAYWRIGHT_CLI_BIN: fake.bin, FAKE_LOG: fake.log };
  const r = build(task, ['--include-unresolved', 'notes'], env);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /settings\/1280-dark-en-default: last iteration 1 is FAIL, not PASS/);
  assert.doesNotMatch(r.stderr, /notes\//);
  assert.ok(!existsSync(join(task, 'final-results')));
  const both = build(task, ['--include-unresolved', 'notes,settings'], env);
  assert.equal(both.status, 0, both.stdout + both.stderr);
  const summary = readFileSync(join(task, 'final-results/summary.md'), 'utf8');
  assert.match(summary, /- notes\/375-light-en-default: last iteration 2: FAIL/);
  assert.match(summary, /- settings\/1280-dark-en-default: last iteration 1: FAIL/);
});

test('--include-unresolved: an accepted pair with no images to show goes in without them; --check accepts it', () => {
  // A React Native screen: never captured, no design image exported.
  const { task } = taskRepo({ withFinal: false });
  rmSync(join(task, 'ui-verification/settings-1280-dark-en-default'), { recursive: true });
  const fake = fakeCli();
  const env = { PLAYWRIGHT_CLI_BIN: fake.bin, FAKE_LOG: fake.log };
  assert.equal(build(task, [], env).status, 1, 'without the flag it still stops');
  const r = build(task, ['--include-unresolved', 'settings'], env);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const out = join(task, 'final-results');
  assert.ok(!existsSync(join(out, 'settings')), 'no images for the pair');
  assert.ok(existsSync(join(out, 'notes/375-light-en-default-side-by-side.png')));
  const summary = readFileSync(join(out, 'summary.md'), 'utf8');
  assert.match(summary, /\| settings \| 1280-dark-en-default \| VERIFICATION NOT RUN \| – \| no images \|/);
  assert.match(summary, /## Unresolved pairs[\s\S]*- settings\/1280-dark-en-default: no verdict; no images to show/);
  assert.equal(build(task, ['--check']).status, 0);
  // A blocker pass: a verdict but no screenshot.
  const blocked = taskRepo({ withFinal: false });
  rmSync(join(blocked.task, 'ui-verification/settings-1280-dark-en-default/iteration-1/actual.png'));
  writeFileSync(join(blocked.task, 'ui-verification/settings-1280-dark-en-default/iteration-1/verdict.json'), '{"verdict":"VERIFICATION NOT RUN"}\n');
  assert.equal(build(blocked.task, ['--include-unresolved', 'settings'], env).status, 0);
  assert.match(readFileSync(join(blocked.task, 'final-results/summary.md'), 'utf8'), /- settings\/1280-dark-en-default: last iteration 1: VERIFICATION NOT RUN; no images to show/);
  assert.equal(build(blocked.task, ['--check']).status, 0);
});

test('--include-unresolved: a clean build has no unresolved section; bad view ids are usage errors', () => {
  const { task } = taskRepo({ withFinal: false });
  const fake = fakeCli();
  const env = { PLAYWRIGHT_CLI_BIN: fake.bin, FAKE_LOG: fake.log };
  assert.equal(build(task, ['--include-unresolved', 'notes'], env).status, 0);
  assert.doesNotMatch(readFileSync(join(task, 'final-results/summary.md'), 'utf8'), /Unresolved/);
  assert.equal(build(task, ['--check', '--include-unresolved', 'notes']).status, 2);
  assert.equal(build(task, ['--include-unresolved']).status, 2);
  assert.equal(build(task, ['--include-unresolved', '--video', 'v']).status, 2);
  const r = build(task, ['--include-unresolved', 'notes,nope']);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /nope/);
});

test('a pair with no verdict at all stops the build', () => {
  const { task } = taskRepo({ withFinal: false });
  rmSync(join(task, 'ui-verification/settings-1280-dark-en-default/iteration-1/verdict.json'));
  const fake = fakeCli();
  const r = build(task, [], { PLAYWRIGHT_CLI_BIN: fake.bin, FAKE_LOG: fake.log });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /settings\/1280-dark-en-default: no iteration with a verdict\.json/);
});

test('a missing video does not stop the build: summary.md says it was not recorded', () => {
  const { task } = taskRepo({ withFinal: false });
  const fake = fakeCli();
  const r = build(task, [], { PLAYWRIGHT_CLI_BIN: fake.bin, FAKE_LOG: fake.log });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /no demo video/);
  const out = join(task, 'final-results');
  assert.ok(!existsSync(join(out, 'demo.mp4')));
  assert.ok(existsSync(join(out, 'notes/375-light-en-default-side-by-side.png')));
  const summary = readFileSync(join(out, 'summary.md'), 'utf8');
  assert.match(summary, /Demo video: not recorded\./);
  assert.doesNotMatch(summary, /\[demo\.mp4\]/);
  assert.equal(build(task, ['--check']).status, 0);
});

test('a --video file that does not exist still stops the build', () => {
  const { task } = taskRepo({ withFinal: false });
  const fake = fakeCli();
  const r = build(task, ['--video', join(tmp(), 'absent.mp4')], { PLAYWRIGHT_CLI_BIN: fake.bin, FAKE_LOG: fake.log });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /video missing/);
  assert.ok(!existsSync(join(task, 'final-results')));
});

test('a failing CLI is reported with the command', () => {
  const { task } = taskRepo({ withFinal: false });
  const video = join(tmp(), 'v.mp4');
  writeFileSync(video, 'x\n');
  const r = build(task, ['--video', video], { PLAYWRIGHT_CLI_BIN: '/nonexistent/playwright-cli' });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /command failed/);
});

test('usage errors exit 2', () => {
  assert.equal(build('').status, 2);
  assert.equal(build('/x', ['--check', '--video', 'v']).status, 2);
});

test('side-by-side renders in a real browser, wide enough for both images', { skip: !(REAL_CLI && existsSync(REAL_CLI)) && 'no playwright-cli binary (set PLAYWRIGHT_CLI_BIN)' }, () => {
  const { task } = taskRepo({ withFinal: false });
  const video = join(tmp(), 'v.mp4');
  writeFileSync(video, 'x\n');
  const r = build(task, ['--video', video], { PLAYWRIGHT_CLI_BIN: REAL_CLI });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const png = readFileSync(join(task, 'final-results/notes/375-light-en-default-side-by-side.png'));
  assert.deepEqual([...png.subarray(0, 4)], [0x89, 0x50, 0x4e, 0x47]);
  assert.ok(png.readUInt32BE(16) >= 40 + 40 + 48, `width ${png.readUInt32BE(16)}`);
});
