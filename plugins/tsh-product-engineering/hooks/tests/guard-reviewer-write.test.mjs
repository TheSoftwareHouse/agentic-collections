import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const HOOK = fileURLToPath(new URL('../guard-reviewer-write.mjs', import.meta.url));
const CWD = '/work/app';

function run(payload) {
  const r = spawnSync('node', [HOOK], { input: typeof payload === 'string' ? payload : JSON.stringify(payload), encoding: 'utf8' });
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
