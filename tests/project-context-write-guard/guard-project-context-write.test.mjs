// Tests for the tsh-product-management guard that keeps an agent's edits of a knowledge
// base in a write worktree (a PreToolUse hook).
//
//     node --test tests/project-context-write-guard/guard-project-context-write.test.mjs
//
// Each test spawns the real hook with a PreToolUse payload on stdin. The repositories are
// local `git init` folders in a throwaway directory; a "remote" is a path that is never
// contacted, and git runs with a fake identity and no global or system config. No test
// fetches or pushes. The hook itself runs `git check-ignore`, which reads only the clone. Claude Code's matcher in hooks.json is checked by hand (see
// .claude/rules/project-context-contract.md).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawnSync, execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HOOK = fileURLToPath(
  new URL("../../plugins/tsh-product-management/hooks/guard-project-context-write.mjs", import.meta.url),
);

let root;
let env;

function git(cwd, ...args) {
  execFileSync("git", args, { cwd, env, stdio: "pipe" });
}

// A repository with one commit holding `files`, and optionally an `origin` remote.
function repo(name, files, { remote = true } = {}) {
  const dir = path.join(root, name);
  mkdirSync(dir, { recursive: true });
  git(dir, "init", "--quiet", "--initial-branch=main");
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    writeFileSync(path.join(dir, rel), text);
  }
  git(dir, "add", "--all");
  git(dir, "commit", "--quiet", "-m", "init");
  if (remote) git(dir, "remote", "add", "origin", path.join(root, `${name}.git`));
  return dir;
}

const KB_FILES = {
  ".tsh-worktree-only": "marker\n",
  ".gitignore": "specifications/\n",
  "CLAUDE.md": "# acme-context\n",
  "docs/README.md": "# Areas\n",
  "docs/decisions/README.md": "# Decisions\n",
};

function run(payload, hookEnv = env) {
  const r = spawnSync(process.execPath, [HOOK], { input: JSON.stringify(payload), encoding: "utf8", env: hookEnv });
  assert.equal(r.status, 0, r.stderr);
  if (r.stdout.trim() === "") return "allow";
  return JSON.parse(r.stdout).hookSpecificOutput.permissionDecision;
}

const edit = (file, cwd = root) =>
  run({ tool_name: "Edit", cwd, tool_input: { file_path: file, old_string: "a", new_string: "b" } });
const write = (file, cwd = root) => run({ tool_name: "Write", cwd, tool_input: { file_path: file, content: "x\n" } });

let kb;
let worktree;

before(() => {
  root = mkdtempSync(path.join(tmpdir(), "write-guard-"));
  const config = path.join(root, "gitconfig");
  writeFileSync(config, "");
  env = {
    ...process.env,
    GIT_CONFIG_GLOBAL: config,
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_AUTHOR_NAME: "Test",
    GIT_AUTHOR_EMAIL: "test@example.invalid",
    GIT_COMMITTER_NAME: "Test",
    GIT_COMMITTER_EMAIL: "test@example.invalid",
  };
  kb = repo("acme-context", KB_FILES);
  worktree = path.join(root, "acme-context-worktrees", "docs-refunds");
  git(kb, "worktree", "add", "--quiet", "-b", "docs/refunds", worktree);
});

after(() => rmSync(root, { recursive: true, force: true }));

test("an edit in the main checkout of a marked knowledge base with a remote is denied", () => {
  assert.equal(edit(path.join(kb, "docs", "README.md")), "deny");
  assert.equal(edit(path.join(kb, "CLAUDE.md")), "deny");
});

test("a Write of a new file, in a folder that does not exist yet, is denied there too", () => {
  assert.equal(write(path.join(kb, "docs", "product", "refunds.md")), "deny");
});

test("a relative path is resolved against the session's folder", () => {
  assert.equal(edit("docs/README.md", kb), "deny");
});

test("the denial names the worktree route and how to opt out", () => {
  const r = spawnSync(process.execPath, [HOOK], {
    input: JSON.stringify({ tool_name: "Edit", cwd: root, tool_input: { file_path: path.join(kb, "CLAUDE.md") } }),
    encoding: "utf8",
  });
  const reason = JSON.parse(r.stdout).hookSpecificOutput.permissionDecisionReason;
  assert.match(reason, /writing-project-knowledge/);
  assert.match(reason, /worktree/);
  assert.match(reason, /\.tsh-worktree-only/);
});

test("an edit in a linked worktree of the knowledge base is allowed", () => {
  assert.equal(edit(path.join(worktree, "docs", "README.md")), "allow");
  assert.equal(write(path.join(worktree, "docs", "product", "refunds.md")), "allow");
});

test("a knowledge base with no remote yet is edited directly: allowed", () => {
  const local = repo("solo-context", KB_FILES, { remote: false });
  assert.equal(edit(path.join(local, "docs", "README.md")), "allow");
});

test("a *-context repository with docs/decisions/README.md but no marker is allowed", () => {
  // An existing knowledge base made without the template, whose team works on branches in
  // its clone: the name and the shape match, the remote is there, the marker is not.
  const { [".tsh-worktree-only"]: _, ...unmarked } = KB_FILES;
  const other = repo("legacy-context", unmarked);
  assert.equal(edit(path.join(other, "docs", "decisions", "README.md")), "allow");
  assert.equal(write(path.join(other, "docs", "new.md")), "allow");
});

test("an unrelated repository and a file outside any repository are allowed", () => {
  const code = repo("acme-backend", { "src/app.ts": "export {};\n" });
  assert.equal(edit(path.join(code, "src", "app.ts")), "allow");
  assert.equal(write(path.join(root, "loose", "notes.md")), "allow");
});

test("a payload without a file path, or one that is not JSON, is allowed", () => {
  assert.equal(run({ tool_name: "Edit", cwd: root, tool_input: {} }), "allow");
  const r = spawnSync(process.execPath, [HOOK], { input: "not json", encoding: "utf8" });
  assert.equal(r.status, 0);
  assert.equal(r.stdout, "");
});

test("a file the knowledge base's .gitignore ignores is allowed in the main checkout", () => {
  // A business-analysis session run in the clone keeps its working files there.
  assert.equal(write(path.join(kb, "specifications", "refunds", ".gates.md")), "allow");
  assert.equal(edit(path.join(kb, "specifications", "refunds", "jira-tasks.md")), "allow");
  assert.equal(write("specifications/refunds/.jira-snapshot.json", kb), "allow");
});

test("a tracked file under an ignored folder is still denied", () => {
  const dir = repo("forced-context", KB_FILES);
  mkdirSync(path.join(dir, "specifications"), { recursive: true });
  writeFileSync(path.join(dir, "specifications", "kept.md"), "tracked\n");
  git(dir, "add", "--force", "specifications/kept.md");
  git(dir, "commit", "--quiet", "-m", "track one");
  assert.equal(edit(path.join(dir, "specifications", "kept.md")), "deny");
});

test("when git cannot say whether a file is ignored, the edit is denied", () => {
  // No git on PATH: check-ignore cannot run, so an ignored path is not taken as ignored.
  const payload = {
    tool_name: "Write",
    cwd: root,
    tool_input: { file_path: path.join(kb, "specifications", "refunds", ".gates.md"), content: "x\n" },
  };
  assert.equal(run(payload, { PATH: path.join(root, "no-git-here") }), "deny");
});

test("the denial says where a session's own working files may stay", () => {
  const r = spawnSync(process.execPath, [HOOK], {
    input: JSON.stringify({ tool_name: "Edit", cwd: root, tool_input: { file_path: path.join(kb, "CLAUDE.md") } }),
    encoding: "utf8",
  });
  const reason = JSON.parse(r.stdout).hookSpecificOutput.permissionDecisionReason;
  assert.match(reason, /specifications\//);
  assert.match(reason, /\.gitignore/);
});
