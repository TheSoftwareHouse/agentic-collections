// cleanup-task.mjs on a scratch git repository.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { node, script, tmp } from './helpers.mjs';

function repo() {
  const root = join(tmp(), 'shop');
  mkdirSync(join(root, 'specifications', 'T-7', 'self-check', 's1'), { recursive: true });
  execFileSync('git', ['init', '-q'], { cwd: root });
  writeFileSync(join(root, 'specifications', 'T-7', 'self-check', 's1', '375.png'), 'x');
  writeFileSync(join(root, 'specifications', 'T-7', 'plan.md'), 'plan');
  const tmpRoot = tmp();
  const auth = join(tmpRoot, `${basename(root)}-T-7-auth`);
  mkdirSync(auth);
  writeFileSync(join(auth, 'notes.json'), '{"cookies":[]}');
  const other = join(tmpRoot, `${basename(root)}-T-8-auth`);
  mkdirSync(other);
  return { root, task: join(root, 'specifications', 'T-7'), tmpRoot, auth, other };
}

test('removes the task sign-ins and self-check folder, nothing else', () => {
  const r = repo();
  const out = node(script('cleanup-task.mjs'), [r.task, '--tmp', r.tmpRoot]);
  assert.equal(out.status, 0, out.stderr);
  assert.equal(existsSync(r.auth), false);
  assert.equal(existsSync(join(r.task, 'self-check')), false);
  assert.equal(existsSync(join(r.task, 'plan.md')), true);
  assert.equal(existsSync(r.other), true, 'another task\'s sign-ins stay');
  assert.match(out.stdout, /^removed .*shop-T-7-auth\nremoved .*self-check\n$/);
});

test('a second run finds both absent and succeeds', () => {
  const r = repo();
  node(script('cleanup-task.mjs'), [r.task, '--tmp', r.tmpRoot]);
  const out = node(script('cleanup-task.mjs'), [r.task, '--tmp', r.tmpRoot]);
  assert.equal(out.status, 0, out.stderr);
  assert.match(out.stdout, /^absent .*\nabsent .*\n$/);
});

test('refuses a folder that is not specifications/<task-id>/ at the root', () => {
  const r = repo();
  for (const dir of [r.root, join(r.root, 'specifications'), join(r.task, 'self-check')]) {
    const out = node(script('cleanup-task.mjs'), [dir, '--tmp', r.tmpRoot]);
    assert.equal(out.status, 2, dir);
  }
  assert.equal(existsSync(r.auth), true);
});

test('refuses a folder outside a git working tree, and bad usage', () => {
  const dir = join(tmp(), 'specifications', 'T-7');
  mkdirSync(dir, { recursive: true });
  assert.equal(node(script('cleanup-task.mjs'), [dir, '--tmp', tmp()]).status, 2);
  assert.equal(node(script('cleanup-task.mjs'), []).status, 2);
  assert.equal(node(script('cleanup-task.mjs'), ['a', 'b']).status, 2);
});

test('a repository folder name with other characters maps them to "-", as the worker does', () => {
  const root = join(tmp(), 'web.app');
  const task = join(root, 'specifications', 'T1');
  mkdirSync(task, { recursive: true });
  execFileSync('git', ['init', '-q'], { cwd: root });
  const tmpRoot = tmp();
  const auth = join(tmpRoot, 'web-app-T1-auth');
  mkdirSync(auth);
  const out = node(script('cleanup-task.mjs'), [task, '--tmp', tmpRoot]);
  assert.equal(out.status, 0, out.stderr);
  assert.equal(existsSync(auth), false);
  assert.match(out.stdout, /^removed .*web-app-T1-auth\n/);
});
