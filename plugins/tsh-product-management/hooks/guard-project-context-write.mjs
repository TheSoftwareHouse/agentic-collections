#!/usr/bin/env node
/**
 * PreToolUse guard: an agent edits a knowledge base only in a write worktree.
 *
 * A knowledge base changes through a branch and a pull request, and the project-context
 * skills make that branch in a worktree beside the person's clone, so the clone itself
 * stays on a clean default branch that `sync_project_context.py` can fast-forward. An
 * agent that edits the clone directly breaks that, however clearly the skills say not to.
 * This makes the rule a control: an Edit or Write of a file in the main checkout of a
 * knowledge base is denied, with the route to take instead.
 *
 * It acts only in a repository that opts in, by a file `.tsh-worktree-only` at its root.
 * `/tsh-product-management:initializing-project-context` creates it in every new
 * knowledge base. A repository without it is never touched, whatever its name or shape:
 * an existing knowledge base whose team works on branches in its clone keeps working as
 * before, and stays out until it adds the file. A team that decides to work that way
 * later deletes the file, through a pull request.
 *
 * For a file in a repository with the marker:
 *   - a linked worktree (`.git` is a file): allowed — this is where the skills write;
 *   - the main checkout (`.git` is a folder) of a repository with no remote: allowed — a
 *     knowledge base that exists only on this machine has nothing to branch from, and the
 *     skills write in it directly after their own yes;
 *   - the main checkout of a repository with a remote: denied.
 *
 * Cost: it runs on every Edit and Write, because no `if` filter in hooks.json can see a
 * marker file. Outside a marked repository it walks up from the file to the nearest
 * `.git`, checks one path for the marker and exits; it never starts git.
 *
 * What it does not cover: a shell command that writes the file (`sed -i`, `>`), and a
 * file the person edits themselves. Branch protection on the host is the guarantee; this
 * stops the common mistake before it is made.
 *
 * Contract: reads the PreToolUse payload as JSON on stdin; emits a deny decision as JSON
 * on stdout, or stays silent (exit 0) so normal permission rules apply. Any error inside
 * the hook allows the call: a broken guard must not lock anyone out of their files.
 */

import { readFileSync, statSync } from "node:fs";
import path from "node:path";

const MARKER = ".tsh-worktree-only";

function deny(reason) {
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason: reason,
      },
    })
  );
  process.exit(0);
}

function stat(p) {
  try {
    return statSync(p);
  } catch {
    return null;
  }
}

// The nearest enclosing checkout of `file`: its root, and whether it is a main checkout.
// The file may not exist yet (a Write), so the walk starts at its folder, existing or not.
function checkoutOf(file) {
  let dir = path.dirname(file);
  for (;;) {
    const git = stat(path.join(dir, ".git"));
    if (git) return { root: dir, main: git.isDirectory() };
    const up = path.dirname(dir);
    if (up === dir) return null;
    dir = up;
  }
}

function hasRemote(root) {
  const config = readFileSync(path.join(root, ".git", "config"), "utf8");
  return /^\s*\[remote\s+"/m.test(config);
}

try {
  const payload = JSON.parse(readFileSync(0, "utf8"));
  const raw = payload.tool_input?.file_path;
  if (typeof raw !== "string" || raw === "") process.exit(0);
  const file = path.resolve(payload.cwd ?? process.cwd(), raw);
  const checkout = checkoutOf(file);
  if (!checkout || !stat(path.join(checkout.root, MARKER))) process.exit(0);
  if (!checkout.main || !hasRemote(checkout.root)) process.exit(0);
  const name = path.basename(checkout.root);
  deny(
    `${raw} is in your clone of the ${name} knowledge base, which is edited only in a write ` +
      `worktree (it has ${MARKER} at its root). Make the change with ` +
      `/tsh-product-management:writing-project-knowledge: it creates a branch in a worktree ` +
      `beside the clone after your yes, and edits there. Do not retry this edit in the clone. ` +
      `A team that deliberately works on branches in its clone deletes ${MARKER} through a pull request.`
  );
} catch {
  // fall through: allow
}
process.exit(0);
