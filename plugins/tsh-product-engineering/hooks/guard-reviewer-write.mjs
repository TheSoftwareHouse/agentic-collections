#!/usr/bin/env node
/**
 * PreToolUse guard for Write calls made by the four read-only reviewer agents
 * (ui-reviewer, ui-visual-reviewer, code-reviewer, feature-verifier).
 *
 * The reviewers judge work and never change it. They get the Write tool only so
 * they can save their own report, and "write only the report" in an agent's prompt
 * is a request, not a control. This makes it one: a Write by a reviewer is allowed
 * only to its own report type
 *   ui-reviewer                       specifications/**\/iteration-*\/numeric-design-review.md
 *   ui-visual-reviewer                specifications/**\/iteration-*\/visual.json
 *   code-reviewer, feature-verifier   specifications/*\/reports/*.md
 * and denied anywhere else, so one judge cannot overwrite or pre-empt another's report.
 * These paths start at the project's root: the repository or worktree the call's `cwd`
 * lies in, or the directory the session started in (`CLAUDE_PROJECT_DIR`). The `cwd` is
 * not taken as the root itself: a subagent starts where the main conversation last
 * `cd`-ed to, which may be a subfolder. The path is resolved first, so
 * `specifications/../src/x.ts` and an absolute path outside the project are denied like
 * any other.
 *
 * Cost: hooks.json runs this for the Write tool only. For any caller that is not
 * one of the four reviewers (the main conversation, every other agent) the process
 * starts, reads stdin, and exits with no output before touching the filesystem.
 *
 * What it does not cover: a reviewer that writes through Bash (`>`, `sed -i`). That
 * is caught afterwards by guard-readonly.mjs, which compares the working tree before
 * and after the read-only pass.
 *
 * Contract: reads the PreToolUse payload as JSON on stdin (`tool_name`,
 * `tool_input.file_path`, and `agent_type` when a subagent makes the call); emits a
 * deny decision as JSON on stdout, or stays silent (exit 0) for no decision. A
 * payload that cannot be parsed allows the call: a broken guard must not lock
 * people out.
 */

import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";

const NUMERIC_REPORT = {
  pattern: /^specifications\/(?:[^/]+\/)*iteration-[^/]+\/numeric-design-review\.md$/,
  path: "specifications/<task-id>/…/iteration-<N>/numeric-design-review.md",
};
const VISUAL_REPORT = {
  pattern: /^specifications\/(?:[^/]+\/)*iteration-[^/]+\/visual\.json$/,
  path: "specifications/<task-id>/…/iteration-<N>/visual.json",
};
const TASK_REPORT = {
  pattern: /^specifications\/[^/]+\/reports\/[^/]+\.md$/,
  path: "specifications/<task-id>/reports/<name>.md",
};

// The exact `agent_type` a plugin agent's tool call carries is `<plugin-name>:<agent-name>`,
// also when it runs nested under another subagent (probed in `claude -p` on Claude Code
// 2.1.341, 2026-12-17). Bare names are not matched: a user's own agent that happens to be
// called `code-reviewer` is not this plugin's reviewer and is left alone. Each maps to its one
// report type.
const OWN_REPORT = {
  "tsh-product-engineering:ui-reviewer": NUMERIC_REPORT,
  "tsh-product-engineering:ui-visual-reviewer": VISUAL_REPORT,
  "tsh-product-engineering:code-reviewer": TASK_REPORT,
  "tsh-product-engineering:feature-verifier": TASK_REPORT,
};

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

let payload;
try {
  payload = JSON.parse(readFileSync(0, "utf8"));
} catch {
  process.exit(0);
}

const own = Object.hasOwn(OWN_REPORT, payload?.agent_type) ? OWN_REPORT[payload.agent_type] : null;
if (!own) process.exit(0);

const filePath = payload.tool_input?.file_path;
const cwd = resolve(payload.cwd || process.cwd());

// The closest folder at or above `dir` that holds `.git` (a folder, or a file in a worktree).
function repositoryRoot(dir) {
  for (let d = dir; ; d = dirname(d)) {
    if (existsSync(join(d, ".git"))) return d;
    if (d === dirname(d)) return null;
  }
}

const roots = [repositoryRoot(cwd) ?? cwd];
if (process.env.CLAUDE_PROJECT_DIR) roots.push(resolve(process.env.CLAUDE_PROJECT_DIR));

const target = typeof filePath === "string" && filePath !== "" ? resolve(cwd, filePath) : null;
const allowed =
  target !== null && roots.some((root) => own.pattern.test(relative(root, target).split(sep).join("/")));

if (!allowed) {
  deny(
    `${payload.agent_type} is read-only: it may write only its own report, ${own.path}. ` +
      `Refused: ${filePath ?? "(no file_path)"}. Return the finding in your report instead of changing files.`
  );
}
process.exit(0);
