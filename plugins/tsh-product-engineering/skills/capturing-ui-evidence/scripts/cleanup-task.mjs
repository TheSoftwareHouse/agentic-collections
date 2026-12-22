#!/usr/bin/env node
// Removes what UI work leaves outside the evidence once a task closes: the saved sign-ins and the
// self-check screenshots. One command, so neither depends on an `rm` being approved.
//   cleanup-task.mjs <task-dir> [--tmp <dir>]
// <task-dir> is specifications/<task-id>/ in a git working tree. It removes
//   <tmp>/<worktree>-<task-id>-auth/   the capture worker's saved login state (live session cookies)
//   <task-dir>/self-check/             ui-engineer's light self-check screenshots
// <worktree> is the folder name of the repository root with every character outside [A-Za-z0-9_-]
// replaced by `-`, as the capture worker names it; <tmp> is /tmp unless --tmp names another
// directory (tests). Nothing else is touched; a path already gone is fine. Prints one line per
// path: "removed <path>" or "absent <path>".
import { execFileSync } from 'node:child_process';
import { existsSync, realpathSync, rmSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';

const USAGE = 'usage: cleanup-task.mjs <task-dir> [--tmp <dir>]';
const args = process.argv.slice(2);
const t = args.indexOf('--tmp');
const tmpRoot = t >= 0 ? args.splice(t, 2)[1] : '/tmp';
const [taskArg] = args;
if (!taskArg || args.length !== 1 || !tmpRoot) {
  console.error(USAGE);
  process.exit(2);
}

const taskDir = resolve(taskArg);
if (!existsSync(taskDir)) {
  console.error(`${taskDir} does not exist`);
  process.exit(2);
}
let root;
try {
  root = execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd: taskDir, encoding: 'utf8' }).trim();
} catch {
  console.error(`${taskDir} is not inside a git working tree`);
  process.exit(2);
}
const real = realpathSync(taskDir);
if (dirname(real) !== join(realpathSync(root), 'specifications')) {
  console.error(`${taskDir} is not specifications/<task-id>/ at the repository root`);
  process.exit(2);
}

const taskId = basename(real);
const worktree = basename(root).replace(/[^A-Za-z0-9_-]/g, '-');
for (const path of [join(tmpRoot, `${worktree}-${taskId}-auth`), join(real, 'self-check')]) {
  if (existsSync(path)) {
    rmSync(path, { recursive: true, force: true });
    console.log(`removed ${path}`);
  } else {
    console.log(`absent ${path}`);
  }
}
