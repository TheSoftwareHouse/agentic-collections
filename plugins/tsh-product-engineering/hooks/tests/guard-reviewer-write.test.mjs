import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HOOK = fileURLToPath(new URL('../guard-reviewer-write.mjs', import.meta.url));
const CWD = '/work/app';

// CLAUDE_PROJECT_DIR is set only by the test that needs it, never taken from the caller's session.
function run(payload, projectDir) {
  const { CLAUDE_PROJECT_DIR: _, ...env } = process.env;
  if (projectDir) env.CLAUDE_PROJECT_DIR = projectDir;
  const r = spawnSync('node', [HOOK], { input: typeof payload === 'string' ? payload : JSON.stringify(payload), encoding: 'utf8', env });
  return { status: r.status, out: r.stdout ? JSON.parse(r.stdout) : null };
}
const write = (agent_type, file_path, extra = {}) =>
  run({ tool_name: 'Write', cwd: CWD, tool_input: { file_path, content: 'x' }, ...(agent_type ? { agent_type, agent_id: 'a1' } : {}), ...extra });
const denied = (r) => r.out?.hookSpecificOutput?.permissionDecision === 'deny';

const PE = (name) => `tsh-product-engineering:${name}`;
const REVIEWERS = ['ui-reviewer', 'ui-visual-reviewer', 'code-reviewer', 'feature-verifier'];

// Each reviewer writes only its own report type; the other two types are denied.
const REPORT = {
  numeric: ['specifications/t1/ui-verification/cart-375/iteration-2/numeric-design-review.md', `${CWD}/specifications/t1/ui-verification/board/iteration-1/numeric-design-review.md`],
  visual: ['specifications/t1/ui-verification/cart-375/iteration-2/visual.json'],
  task: ['specifications/t1/reports/code-review-1.md', 'specifications/t1/reports/verification-2.md'],
};
const OWN = { 'ui-reviewer': 'numeric', 'ui-visual-reviewer': 'visual', 'code-reviewer': 'task', 'feature-verifier': 'task' };

// Claude Code refuses a subagent's Write of a Markdown file whose name starts with
// "report", "summary", "findings" or "analysis" ("Subagents should return findings as
// text"), so no report a reviewer writes may carry such a name — the hook's paths and
// patterns included.
test('no reviewer report name is one Claude Code refuses to a subagent', () => {
  const hookPaths = [...readFileSync(HOOK, 'utf8').matchAll(/path: "([^"]+)"/g)].map((m) => m[1]);
  assert.ok(hookPaths.length >= 3, 'the hook names its report paths');
  for (const p of [...hookPaths, ...Object.values(REPORT).flat()]) {
    const base = p.split('/').pop();
    if (base.toLowerCase().endsWith('.md')) assert.doesNotMatch(base, /^(report|summary|findings|analysis)/i, p);
  }
  const patterns = [...readFileSync(HOOK, 'utf8').matchAll(/pattern: \/(.+)\/,/g)].map((m) => m[1]);
  assert.ok(patterns.length >= 3, 'the hook names its report patterns');
  // The file-name part of each pattern: what follows its last escaped slash.
  for (const re of patterns) assert.doesNotMatch(re.split('\\/').pop(), /^(report|summary|findings|analysis)/i, re);
});

for (const name of REVIEWERS) {
  test(`${PE(name)}: its own report type is allowed, the others are denied`, () => {
    for (const [type, paths] of Object.entries(REPORT)) {
      for (const p of paths) {
        const r = write(PE(name), p);
        assert.equal(r.status, 0);
        if (type === OWN[name]) assert.equal(r.out, null, p);
        else assert.ok(denied(r), `${name} may not write ${p}`);
      }
    }
  });
}

test('reviewer: a source path is denied with a reason', () => {
  const r = write(PE('ui-reviewer'), 'src/cart.tsx');
  assert.equal(r.status, 0);
  assert.ok(denied(r));
  assert.equal(r.out.hookSpecificOutput.hookEventName, 'PreToolUse');
  assert.match(r.out.hookSpecificOutput.permissionDecisionReason, /src\/cart\.tsx/);
});

test('reviewer: a specifications path that is not a report is denied', () => {
  for (const p of [
    'specifications/t1/plan.md',
    'specifications/t1/ui-views.json',
    'specifications/t1/ui-verification/board/iteration-1/actual.png',
    'specifications/t1/ui-verification/board/iteration-1/notes.md',
    'specifications/t1/reports/nested/x.md',
    'specifications/t1/reports/x.json',
    'specifications/reports/x.md',
    'specifications/t1/iteration-1/numeric-design-review.md.bak',
  ]) assert.ok(denied(write(PE('code-reviewer'), p)), p);
});

test('reviewer: dot-dot segments and outside paths are normalised, then denied', () => {
  for (const p of [
    'specifications/../src/x.ts',
    'specifications/t1/reports/../../../src/x.ts',
    '/etc/passwd',
    '/work/other/specifications/t1/reports/a.md',
    '../specifications/t1/reports/a.md',
  ]) assert.ok(denied(write(PE('feature-verifier'), p)), p);
});

test('reviewer: a dot-dot path that resolves back into an allowed file is allowed', () => {
  assert.equal(write(PE('code-reviewer'), 'specifications/t1/src/../reports/a.md').out, null);
});

// The orchestrator may have `cd`-ed before it launched the reviewer, and the reviewer starts there.
function repo({ git = true, worktree = false } = {}) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'guard-')));
  if (git && worktree) writeFileSync(join(root, '.git'), 'gitdir: /elsewhere\n');
  else if (git) mkdirSync(join(root, '.git'));
  for (const d of ['src/app', 'specifications/t1/ui-verification']) mkdirSync(join(root, d), { recursive: true });
  return root;
}
const VISUAL = 'specifications/t1/ui-verification/cart/iteration-2/visual.json';

test('reviewer in a subfolder of the repository: its own report is allowed, everything else denied', () => {
  for (const worktree of [false, true]) {
    const root = repo({ worktree });
    for (const sub of ['src/app', 'specifications/t1/ui-verification']) {
      const cwd = join(root, sub);
      assert.equal(write(PE('ui-visual-reviewer'), join(root, VISUAL), { cwd }).out, null, sub);
      for (const p of ['src/app/page.tsx', 'specifications/t1/ui-verification/cart/iteration-2/numeric-design-review.md', 'specifications/t1/plan.md', 'specifications/../src/x.ts']) {
        assert.ok(denied(write(PE('ui-visual-reviewer'), `${root}/${p}`, { cwd })), `${sub}: ${p}`);
      }
      assert.ok(denied(write(PE('ui-visual-reviewer'), join(repo(), VISUAL), { cwd })), 'another repository');
      assert.ok(denied(write(PE('ui-visual-reviewer'), join(root, 'src/app', VISUAL), { cwd })), 'a specifications folder below the root');
    }
  }
});

test('reviewer whose session stands outside the project: the project directory still counts', () => {
  const root = repo({ git: false });
  const payload = (p) => ({ tool_name: 'Write', cwd: repo(), agent_type: PE('ui-visual-reviewer'), tool_input: { file_path: p } });
  assert.equal(run(payload(join(root, VISUAL)), root).out, null);
  assert.ok(denied(run(payload(join(root, 'src/app/page.tsx')), root)));
  assert.ok(denied(run(payload(join(root, VISUAL)))), 'without the project directory it is another folder');
});

test('reviewer: a missing file_path is denied', () => {
  assert.ok(denied(run({ tool_name: 'Write', cwd: CWD, agent_type: PE('ui-reviewer'), tool_input: {} })));
});

test('no agent_type: exit 0, no output, even for a source path', () => {
  const r = write(null, 'src/cart.tsx');
  assert.equal(r.status, 0);
  assert.equal(r.out, null);
});

test('another agent: exit 0, no output', () => {
  for (const a of ['software-engineer', PE('software-engineer'), PE('ui-reviewer-extra'), 'other-plugin:code-reviewer']) {
    const r = write(a, 'src/cart.tsx');
    assert.equal(r.status, 0);
    assert.equal(r.out, null);
  }
});

test('unparseable input: exit 0, no output', () => {
  const r = run('not json');
  assert.equal(r.status, 0);
  assert.equal(r.out, null);
});

test('a bare reviewer name (a user\'s own agent of the same name): exit 0, no output', () => {
  for (const name of REVIEWERS) {
    const r = write(name, 'src/cart.tsx');
    assert.equal(r.status, 0);
    assert.equal(r.out, null, name);
  }
});
