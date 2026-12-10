#!/usr/bin/env node
/**
 * PreToolUse guard for Jira write operations in tsh-product-management.
 *
 * Enforces two policies that prose alone cannot:
 *
 *   1. Gate 2 — no Jira create/update/transition before the user has approved
 *      the formatted backlog. Approval is recorded in
 *      `specifications/<workshop>/.gates.md` by the
 *      `orchestrating-business-analysis` skill, and it is SCOPED: the Gate 2 row
 *      names the target project key, and a write is allowed only when every
 *      project it targets is named by an approved row in a live ledger.
 *
 *   2. Protected Status Policy — a task whose block in `jira-tasks.md` carries a
 *      🔒 in its heading, or a Status of Done, Cancelled, or PO APPROVE, is
 *      immutable. One exception: a Done or PO APPROVE task whose block carries a
 *      Changelog section (`h2. Changelog`) may be written once the approved Gate 2
 *      row lists it as an item of its own, `reopen <KEY>`, and then only for an edit,
 *      a transition or a new comment — the push appends the entry, moves the issue to To
 *      Do and comments why. A transition that names a finished status as its
 *      destination is not a reopen and stays denied. A Cancelled task is never written,
 *      nor is a key Cancelled in any live block. A Gate 2 row approves only when its Status cell reads
 *      `approved`.
 *
 * Archived artifacts do not exist for this guard: any path under a `sessions`
 * directory is skipped. Otherwise workshop one's approved ledger would hold the
 * gate open for workshop two forever, and a stale archived 🔒 would block a
 * legitimately reopened issue with no recovery path.
 *
 * One residual this guard cannot close: two live (unarchived) workshops pushing
 * to the SAME project share gate state, because a tool call carries no signal of
 * which workshop it serves. Project scoping narrows the blast radius to that one
 * project; prompt archiving after verification (which the workflow already
 * mandates) removes it.
 *
 * Contract: reads the PreToolUse payload as JSON on stdin. Emits a deny decision
 * as JSON on stdout when a policy is violated; stays silent (exit 0) when the
 * call is allowed, so normal permission rules still apply on top.
 *
 * Failure mode is deliberate: an unreadable or missing gate ledger means "not
 * approved", so it denies. An internal error in the hook itself falls back to
 * "ask" rather than silently allowing or blocking.
 */

import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join } from "node:path";

/**
 * Tool-name matching is deliberately prefix-agnostic. The Atlassian MCP server
 * may be wired up as a plain `atlassian` server (`mcp__atlassian__*`) or as a
 * managed connector with a different key (`mcp__atlassian-rovo__*`, etc.), so
 * matching on a hardcoded `mcp__atlassian__` prefix would silently never fire.
 */
const ATLASSIAN_TOOL_PATTERN = /^mcp__.*(atlassian|jira|rovo|confluence)/i;

/**
 * Both policies are Jira policies: Gate 2 approves a Jira push, and the protected
 * statuses are Jira issue statuses. A Confluence write — publishing a domain
 * dictionary, updating a page — is outside both, so a tool whose name carries
 * `confluence` and not `jira` is left to the normal permission prompt. The
 * `hooks.json` matcher still lists `confluence` so the Atlassian server's mixed
 * tool set reaches this script at all; the exemption is decided here, once.
 */
const CONFLUENCE_TOOL_PATTERN = /confluence/i;
const JIRA_TOOL_PATTERN = /jira/i;

/**
 * Classification is an explicit read allowlist with a gated default, and every
 * pattern is ANCHORED to the start of the bare tool name.
 *
 * Unanchored substring matching was wrong in both directions. It denied reads:
 * `getTransitionsForJiraIssue`, `getIssueLinkTypes` and the Confluence comment
 * readers all contain a write noun (`transition`, `link`, `comment`), so they
 * failed the read test and hit the gate — and the first of those is required by
 * the workflow's own "check the status before updating" rule, which made the
 * gate block the read that exists to protect the write. And it allowed writes:
 * a bare `me` matched `merge` and `rename`, so `mergeJiraIssues` would have
 * classified as a read and skipped the gate entirely.
 *
 * Anything unrecognized is treated as a potential write rather than waved
 * through, so a future server version cannot re-open the hole by adding a verb
 * nobody listed here.
 */
const READ_PREFIXES =
  /^(get|search|list|read|fetch|lookup|view|find|query|describe|count|export|download)/i;
const WRITE_PREFIXES =
  /^(create|edit|update|transition|delete|remove|add|move|rank|assign|comment|link|unlink|set|merge|rename|archive|restore|publish|upload|attach|clone|convert|import|post|put|patch)/i;

/**
 * Reads whose names do not start with a verb. `atlassianUserInfo` is the reason
 * `info` used to be in the read pattern; an exact entry buys the same allowance
 * without letting `info` match anywhere inside a name.
 */
const READ_EXACT = new Set(["atlassianuserinfo", "userinfo", "whoami", "me"]);

/** @returns {"read"|"write"|"unknown"} */
function classify(bareName) {
  if (READ_EXACT.has(bareName.toLowerCase())) return "read";
  if (READ_PREFIXES.test(bareName)) return "read";
  if (WRITE_PREFIXES.test(bareName)) return "write";
  return "unknown";
}

const PRODUCT_PREFIX_PATTERN = /^(jira|confluence)_/i;

/**
 * The tool name as the server sent it: everything after the LAST `__`, the whole
 * name when there is none.
 *
 * A plugin-provided server is named `mcp__plugin_<plugin>_<server>__<tool>`, and
 * that is the default case here because tsh-core bundles Atlassian. Stripping
 * only `^mcp__[^_]*(__)?` left `_tsh-core_atlassian__editJiraIssue` as the "bare"
 * name — harmless today only because no server key happens to contain a listed
 * verb, and silently wrong the moment one does.
 */
function rawToolName(toolName) {
  const lastSeparator = toolName.lastIndexOf("__");
  return lastSeparator === -1 ? toolName : toolName.slice(lastSeparator + 2);
}

/** The raw tool name without a community server's product prefix; feeds `classify` only. */
function bareToolName(toolName) {
  // Community servers name every tool `jira_<verb>_…` / `confluence_<verb>_…`;
  // strip that product prefix so the verb classification below still applies
  // and reads are not held at the gate.
  return rawToolName(toolName).replace(PRODUCT_PREFIX_PATTERN, "");
}

/**
 * Atlassian's v2 server exposes a few primary tools (`getJiraIssue`,
 * `editJiraIssue`, …) plus `discover` and three runners — `executeRead`,
 * `executeWrite`, `executeDestructive` — each called with
 * `{ name, cloudId, inputs }`. The runner's own name says nothing about what it
 * does: the operation is `tool_input.name` and its fields sit in
 * `tool_input.inputs`. So a runner call is classified by its tier and its
 * operation name, not by the tool name. `discover` and the runners are matched
 * on the tool name exactly as sent (case aside), never with a `jira_` /
 * `confluence_` prefix stripped: `jira_discover` and `jira_executeRead` are not
 * v2's tools and fall to the verb classification like any other name.
 *
 *   - `discover` is a catalogue lookup that runs nothing: never gated.
 *   - `executeRead` passes only an operation `classify` recognises as a read.
 *     The server refuses a write operation sent through `executeRead` today, but
 *     the guard does not rely on a check it cannot see: a name whose verb it does
 *     not recognise is `unknown` like anywhere else (a Confluence or Bitbucket
 *     name aside), and a write-verb name is handled like `executeWrite`.
 *   - `executeWrite` / `executeDestructive` are classified by the operation
 *     name, Jira first: a name carrying `jira` is a write whatever its verb,
 *     because the tier already says it writes. A name carrying `confluence` or
 *     `bitbucket` is exempt, like a Confluence tool: neither policy is about
 *     them. After that exemption, a name carrying `issue` is a Jira write too:
 *     the server accepts v1 names as aliases, and v1's `createIssueLink` runs as
 *     `createJiraIssueLink` (confirmed against the live v2 server, 2026-11-14).
 *     Anything else (Compass, Jira Service Management, a name nobody recognises)
 *     is `unknown`, so it is held with `ask`.
 *   - A missing, empty or non-string name is `unknown` on every runner,
 *     `executeRead` included. It is never an early allow: a name the guard cannot
 *     read must not be the way past it.
 *
 * Products match the trimmed name AS SENT, never the name with its `jira_` /
 * `confluence_` prefix stripped (`verbName`, which only feeds `classify`).
 * Stripping first would erase the very word that says an operation is Jira's:
 * `jira_edit_bitbucket_issue` would read as a Bitbucket operation and be
 * exempted. Jira wins whenever its name appears, in any case.
 *
 * The target visitors stop at a fixed depth from the object they are handed.
 * Handing them the whole `tool_input` would put the operation's fields one level
 * deeper than on a primary call, so a nested reference a primary call catches
 * would slip past. A runner call therefore runs them on `inputs` — the same
 * depth as a primary call — and also on the whole `tool_input`, which still
 * catches a key the model put beside `inputs`; the results are unioned.
 */
const RUNNER_TOOLS = new Set(["executeread", "executewrite", "executedestructive"]);
const BITBUCKET_OPERATION_PATTERN = /bitbucket/i;
const ISSUE_OPERATION_PATTERN = /issue/i;
const ALLOWED = Object.freeze({ kind: "allow" });

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/**
 * The operation a runner call names, normalised once: `op` is the trimmed name
 * as sent ("" when absent or not a string), `verbName` is `op` without its
 * product prefix, and `label` is what an `ask` reason shows.
 */
function normaliseOperation(runner, toolInput) {
  const name = isPlainObject(toolInput) ? toolInput.name : undefined;
  const op = typeof name === "string" ? name.trim() : "";
  return {
    op,
    verbName: op.replace(PRODUCT_PREFIX_PATTERN, ""),
    label: `${runner} → ${op || "(no operation name)"}`,
  };
}

/** The objects the target visitors run on for a runner call. */
function runnerPolicyInputs(toolInput) {
  return isPlainObject(toolInput) && isPlainObject(toolInput.inputs)
    ? [toolInput.inputs, toolInput]
    : [toolInput];
}

/** @returns {{kind: "allow"} | {kind: "write"|"unknown", label: string, policyInputs: object[]}} */
function resolveRunnerCall(runner, toolInput) {
  const { op, verbName, label } = normaliseOperation(runner, toolInput);
  const policyInputs = runnerPolicyInputs(toolInput);
  const gated = (kind) => ({ kind, label, policyInputs });

  // A name the guard cannot read is never an early allow, whichever runner.
  if (op === "") return gated("unknown");
  const jira = JIRA_TOOL_PATTERN.test(op);
  const exempt = !jira && (CONFLUENCE_TOOL_PATTERN.test(op) || BITBUCKET_OPERATION_PATTERN.test(op));
  // The read runner passes a recognised read only. An unrecognised verb is held
  // like any other unknown; a write verb falls through to the product rules
  // below, exactly as `executeWrite` would.
  if (runner.toLowerCase() === "executeread") {
    const verb = classify(verbName);
    if (verb === "read") return ALLOWED;
    if (verb === "unknown") return exempt ? ALLOWED : gated("unknown");
  }
  if (jira) return gated("write");
  if (exempt) return ALLOWED;
  if (ISSUE_OPERATION_PATTERN.test(op)) return gated("write");
  return gated("unknown");
}

/**
 * Decides what a call is before any filesystem work, so that fetching issues and
 * searching boards stays fast and never prompts.
 * @returns {{kind: "allow"} | {kind: "write"|"unknown", label: string, policyInputs: object[]}}
 */
function resolveCall(toolName, toolInput) {
  // `discover` and the runners are matched on the name as sent, not on the name
  // `bareToolName` strips: `jira_discover` or `jira_executeRead` is some other
  // server's tool, and treating it as v2's would silently allow it.
  const raw = rawToolName(toolName);
  const tool = raw.toLowerCase();

  if (tool === "discover") return ALLOWED;
  if (RUNNER_TOOLS.has(tool)) return resolveRunnerCall(raw, toolInput);

  const bare = bareToolName(toolName);

  // A Confluence tool. Neither policy applies to Confluence; let the normal
  // permission rules decide. A name carrying both products is still gated.
  if (CONFLUENCE_TOOL_PATTERN.test(toolName) && !JIRA_TOOL_PATTERN.test(toolName)) return ALLOWED;

  // Read-only Atlassian call.
  const kind = classify(bare);
  if (kind === "read") return ALLOWED;
  return { kind, label: bare, policyInputs: [toolInput] };
}

/** Union of what `visitor` finds in each of the call's policy inputs. */
function unionOf(policyInputs, visitor) {
  return [...new Set(policyInputs.flatMap((input) => visitor(input)))];
}

const KEY_FIELD_PATTERN =
  /(^|_)(issueIdOrKey|issueKey|issueid|key|issues|issueKeys|inwardIssue|outwardIssue)($|_)/i;
const PROJECT_FIELD_PATTERN = /(^|_)(projectKey|projectKeyOrId|projectIdOrKey|project)($|_)/i;
const ISSUE_KEY_PATTERN = /\b([A-Z][A-Z0-9_]{1,19}-\d+)\b/g;
const PROJECT_KEY_VALUE_PATTERN = /^[A-Z][A-Z0-9_]{1,19}$/;
const MAX_SCAN_DEPTH = 6;

/**
 * Artifacts that mark a session as BA work. Without one of these the gate
 * concept does not apply, so the guard stands down — otherwise a user-level
 * install of this hook would block ordinary Jira use in unrelated projects.
 */
const BA_ARTIFACTS = [".gates.md", "jira-tasks.md", "extracted-tasks.md"];

/**
 * `pushing-to-jira.md` step 11 archives a workshop's artifacts under
 * `specifications/projects/<p>/sessions/<date>-<workshop>/`. Everything below a
 * directory with this name is history, not live gate state.
 */
const ARCHIVE_DIR = "sessions";

function decide(decision, reason) {
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: decision,
        permissionDecisionReason: reason,
      },
    })
  );
  process.exit(0);
}

function allow() {
  // Emit nothing: the call falls through to the normal permission flow.
  process.exit(0);
}

function readStdin() {
  try {
    return readFileSync(0, "utf8");
  } catch {
    return "";
  }
}

/**
 * ONE traversal collects every file this guard reads, keyed by filename.
 *
 * The matcher fires on every Atlassian call, so each recursive walk here is a
 * per-call cost paid in a fresh node process. The previous shape ran five
 * independent walks over the same tree (three for the BA-artifact probe, one
 * for jira-tasks.md, one for the ledgers); this runs exactly one.
 *
 * Skips noisy directories and the `sessions` archive tree — archived ledgers
 * and task files are not live state.
 */
function scanForArtifacts(dir, targets, depth = 0, found = null) {
  if (found === null) {
    found = new Map();
    for (const name of targets) found.set(name, []);
  }
  if (depth > MAX_SCAN_DEPTH) return found;
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return found;
  }
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (
        entry.name === "node_modules" ||
        entry.name === ".git" ||
        entry.name === "dist" ||
        entry.name === "build" ||
        entry.name === ARCHIVE_DIR ||
        // `.claude` is the one dotdirectory a team plausibly keeps project
        // files in, so it stays scanned while other dotdirectories are noise.
        (entry.name.startsWith(".") && entry.name !== ".claude")
      ) {
        continue;
      }
      scanForArtifacts(full, targets, depth + 1, found);
    } else if (found.has(entry.name)) {
      found.get(entry.name).push(full);
    }
  }
  return found;
}

function readText(path) {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return "";
  }
}

/**
 * Approved Gate 2 rows of a ledger, verbatim. Row shape:
 *   | 2 | jira-tasks.md | approved | 2026-08-19 14:32 — project ACME, batch push |
 * The trailing cell must name the target project key — approval is per project,
 * and `approvedForProject` below matches against the row text.
 */
function approvedGate2Rows(ledgerText) {
  return ledgerText
    .split("\n")
    .filter((line) => /^\s*\|\s*2(\.0)?\s*\|/.test(line))
    // The Status cell, the third, decides: a row whose other cells merely mention the
    // word ("pending | push once approved") approves nothing.
    .filter((line) => (line.split("|")[3] ?? "").trim().toLowerCase() === "approved");
}

/**
 * Case-sensitive word match: Jira project keys are uppercase by convention
 * (`PROJECT_KEY_VALUE_PATTERN` enforces it), so `ACME` cannot collide with prose
 * like "batch push". Keys are [A-Z0-9_]+ — no regex metacharacters to escape.
 */
function approvedForProject(approvedRows, projectKey) {
  // Not inside an issue key: "ACME-5" in a row approved for OTHER does not approve ACME.
  const asWord = new RegExp(`\\b${projectKey}\\b(?!-\\d)`);
  return approvedRows.some((row) => asWord.test(row));
}

/** Collect issue keys from fields that plausibly identify a target issue. */
function targetIssueKeys(toolInput) {
  const keys = new Set();
  const visit = (node, fieldName, depth) => {
    if (depth > 5 || node == null) return;
    if (typeof node === "string") {
      if (fieldName && KEY_FIELD_PATTERN.test(fieldName)) {
        for (const match of node.matchAll(ISSUE_KEY_PATTERN)) keys.add(match[1]);
      }
      return;
    }
    if (Array.isArray(node)) {
      for (const item of node) visit(item, fieldName, depth + 1);
      return;
    }
    if (typeof node === "object") {
      for (const [childName, value] of Object.entries(node)) {
        visit(value, childName, depth + 1);
      }
    }
  };
  visit(toolInput, null, 0);
  return [...keys];
}

/**
 * The project keys a call targets: prefixes of any issue keys in the payload,
 * plus bare project-key fields (creates carry `projectKey`, not an issue key).
 */
function targetProjectKeys(toolInput) {
  const projects = new Set();
  for (const issueKey of targetIssueKeys(toolInput)) {
    projects.add(issueKey.slice(0, issueKey.lastIndexOf("-")));
  }
  const visit = (node, fieldName, depth) => {
    if (depth > 5 || node == null) return;
    if (typeof node === "string") {
      if (
        fieldName &&
        PROJECT_FIELD_PATTERN.test(fieldName) &&
        PROJECT_KEY_VALUE_PATTERN.test(node.trim())
      ) {
        projects.add(node.trim());
      }
      return;
    }
    if (Array.isArray(node)) {
      for (const item of node) visit(item, fieldName, depth + 1);
      return;
    }
    if (typeof node === "object") {
      for (const [childName, value] of Object.entries(node)) {
        visit(value, childName, depth + 1);
      }
    }
  };
  visit(toolInput, null, 0);
  return [...projects];
}

const BLOCK_HEADING_PATTERN = /^#{2,4}\s/;
const PROTECTED_MARK = "\u{1F512}"; // 🔒
const JIRA_KEY_LINE_PATTERN = /^\s*\*{0,2}jira\s*key\*{0,2}\s*:/i;
const STATUS_LINE_PATTERN = /^\s*\*{0,2}status\*{0,2}\s*:/i;
const PROTECTED_STATUS_PATTERN = /\b(done|cancelled|canceled|po\s+approve)\b/i;
const REOPENABLE_STATUS_PATTERN = /\b(done|po\s+approve)\b/i;
// Looser than the backlog check on purpose: this counts the heading anywhere in the
// block, while `check_backlog.py` (`split_changelog`) counts it only inside the
// Description fence and blocks it anywhere else. The check runs before Gate 2 and is the
// strict one. Do not bring it into line with this pattern; tighten this one instead.
const CHANGELOG_LINE_PATTERN = /^\s*h2\.\s*Changelog\s*$/i;
// A status a transition names as its destination (`targetStatus.name`), when that
// status is a finished one.
const FINISHED_TARGET_PATTERN = /^\s*(done|cancelled|canceled|po\s+approve)\s*$/i;

/**
 * Which of `candidateKeys` are protected in the live `jira-tasks.md` files.
 *
 * The benchmark template puts `**Jira Key**:` and `**Status**:` on their own
 * lines under a `###` task heading, and the 🔒 marker in the heading itself —
 * so a task is parsed as a BLOCK, never as one line. A block is protected when
 * its heading carries 🔒 (or the word PROTECTED), or its Status line names a
 * protected status. Keys are read from the Jira Key line only: a block whose
 * prose merely mentions "blocked by ACME-441" must not protect ACME-441.
 *
 * A single line carrying both a candidate key and the 🔒 marker also counts, so
 * inline notations ("ACME-441 — status: Done 🔒") stay recognized.
 */
function protectedKeys(jiraTaskFiles, candidateKeys) {
  if (candidateKeys.length === 0) return { hits: [], reopenable: [] };
  const wanted = new Set(candidateKeys);
  const hits = new Set();
  const reopenable = new Set();
  const cancelled = new Set();
  for (const path of jiraTaskFiles) {
    const lines = readText(path).split("\n");
    let blockKeys = [];
    let blockProtected = false;
    let blockReopenStatus = false;
    let blockCancelled = false;
    let blockChangelog = false;
    const closeBlock = () => {
      if (blockProtected) {
        for (const key of blockKeys) if (wanted.has(key)) hits.add(key);
        if (blockReopenStatus && blockChangelog && !blockCancelled) {
          for (const key of blockKeys) if (wanted.has(key)) reopenable.add(key);
        }
        if (blockCancelled) for (const key of blockKeys) cancelled.add(key);
      }
      blockKeys = [];
      blockProtected = false;
      blockReopenStatus = false;
      blockCancelled = false;
      blockChangelog = false;
    };
    // Inside a field's code fence `#` and `##` are a Jira numbered list, not a heading:
    // ending the block there would lose the Changelog section that follows.
    let inFence = false;
    for (const line of lines) {
      if (/^\s*```/.test(line)) {
        inFence = !inFence;
        continue;
      }
      if (!inFence && BLOCK_HEADING_PATTERN.test(line)) {
        closeBlock();
        if (line.includes(PROTECTED_MARK) || /\bPROTECTED\b/.test(line)) {
          blockProtected = true;
        }
        continue;
      }
      if (JIRA_KEY_LINE_PATTERN.test(line)) {
        for (const match of line.matchAll(ISSUE_KEY_PATTERN)) blockKeys.push(match[1]);
      } else if (STATUS_LINE_PATTERN.test(line) && PROTECTED_STATUS_PATTERN.test(line)) {
        blockProtected = true;
        if (REOPENABLE_STATUS_PATTERN.test(line)) blockReopenStatus = true;
        if (/\b(cancelled|canceled)\b/i.test(line)) blockCancelled = true;
      } else if (CHANGELOG_LINE_PATTERN.test(line)) {
        blockChangelog = true;
      }
      if (line.includes(PROTECTED_MARK)) {
        for (const match of line.matchAll(ISSUE_KEY_PATTERN)) {
          if (wanted.has(match[1])) hits.add(match[1]);
        }
      }
    }
    closeBlock();
  }
  // A key Cancelled in any live block or file is never reopenable, whatever another
  // block of the same key says.
  return { hits: [...hits], reopenable: [...reopenable].filter((key) => !cancelled.has(key)) };
}

/**
 * An approved Gate 2 row, for the key's own project, that lists this key as an item of
 * its own: lower-case `reopen <KEY>`, after the cell's start, a comma, a semicolon or an
 * em or en dash (not a hyphen), with nothing after it up to the end of the row but other
 * `reopen <KEY>` items — as in "project ACME, batch push, reopen ACME-451, reopen
 * ACME-452". The reopen items close the row, so nothing written after one can take it
 * back unseen: "reopen ACME-460, rejected by the PO" and "reopen ACME-460; not approved"
 * approve nothing, and neither does "reopen ACME-451; ACME-460 stays Done" for either
 * key. A refusal inside the item voids it too ("do not reopen ACME-460", "won't reopen
 * ACME-460", "reopen ACME-460 — rejected"), and so does a key that only follows another
 * key's reopen ("reopen ACME-451, ACME-460"). A refusal in an earlier item ("client said
 * no, reopen ACME-451") does not: write each reopen only once it is approved. Any other
 * shape — "Reopen ACME-451", "reopen: ACME-451", "reopen ACME-451." — approves nothing.
 * The key may sit in backticks. A key is only ever A-Z, 0-9 and one hyphen, so it is
 * safe inside the pattern.
 */
function reopenApproved(approvedRows, key) {
  const another = "[,;]\\s*reopen\\s+`?[A-Z][A-Z0-9_]*-\\d+`?\\s*";
  const item = new RegExp(`(?:^|[|,;—–]\\s*)reopen\\s+\`?${key}\`?\\s*(?:${another})*\\|?\\s*$`);
  const project = key.split("-")[0];
  return approvedRows.some((row) => item.test(row) && approvedForProject([row], project));
}

// The writes a reopen may make, by their exact names on the bundled Atlassian server
// (v1 and v2): the edit that appends the Changelog entry, the transition back to To Do,
// and a new comment. Anything else — a delete, an edit or removal of an existing comment,
// a link, a move — stays denied on a protected issue, reopened or not, and so does a call
// through the `executeDestructive` runner. The guard matches operation names, not
// servers: other names (such as `jira_update_issue`) are not recognised, so a reopen
// through them is denied — it fails closed.
const REOPEN_OPERATIONS =
  /^(?:editJiraIssue|updateJiraIssue|transitionJiraIssue|addCommentToJiraIssue|addOrEditJiraIssueComment)$/;

function main() {
  const raw = readStdin();
  if (!raw.trim()) allow();

  let payload;
  try {
    payload = JSON.parse(raw);
  } catch {
    decide("ask", "BA guard could not parse the PreToolUse payload. Confirm this Jira write manually.");
  }

  const toolName = payload.tool_name || payload.toolName || "";

  // 1. Not an Atlassian/Jira tool at all.
  if (!ATLASSIAN_TOOL_PATTERN.test(toolName)) allow();

  // 2. What the call is. `discover`, a read and a Confluence/Bitbucket operation
  //    are allowed here, before any filesystem work, so that fetching issues and
  //    searching boards stays fast and never prompts. What is left is a write or
  //    an unknown, with the label and the objects its policy targets come from.
  const toolInput = payload.tool_input || payload.toolInput || {};
  const call = resolveCall(toolName, toolInput);
  if (call.kind === "allow") allow();
  const { kind, label, policyInputs } = call;

  const cwd = payload.cwd || process.cwd();
  if (!existsSync(cwd) || !statSync(cwd).isDirectory()) {
    decide("ask", "BA guard could not resolve the working directory. Confirm this Jira write manually.");
  }

  // 3. Is this a BA session? Without live BA artifacts on disk there is no gate
  //    to enforce, so stand down and let normal permission rules apply. This
  //    keeps a user-level install from blocking ordinary Jira work in other
  //    projects — and archived-only repositories count as no BA session.
  //    The same single scan also feeds the protected-task and ledger checks.
  const artifacts = scanForArtifacts(cwd, BA_ARTIFACTS);
  if (BA_ARTIFACTS.every((name) => artifacts.get(name).length === 0)) allow();

  // A recognized write that fails a policy is denied. An unrecognized tool is
  // held for the user with `ask` instead: the guard is reporting that it could
  // not classify the call, which is a question, not a policy violation. Either
  // way the model cannot proceed on its own.
  const verdict = kind === "write" ? "deny" : "ask";
  const unclassified =
    kind === "write"
      ? ""
      : `BA guard could not classify "${label}" as a read or a write, ` +
        "so it is being treated as a potential write. ";

  // Policy 2 first: a protected issue is never writable, gate or no gate.
  // Only live jira-tasks.md files count — an archived copy marking a key 🔒
  // must not block an issue whose status was legitimately reopened since.
  const { hits, reopenable } = protectedKeys(
    artifacts.get("jira-tasks.md"),
    unionOf(policyInputs, targetIssueKeys)
  );
  // The one exception: a Done or PO APPROVE task with a Changelog section, named as
  // `reopen <KEY>` by an approved Gate 2 row. The row is still checked for its project
  // below, like any write.
  const reopenRows = artifacts.get(".gates.md").flatMap((path) => approvedGate2Rows(readText(path)));
  // The operation as sent, whole: the runner's `name`, or the tool's own name. Never a
  // part of it — "deleteJiraIssue editJiraIssue" is not an edit.
  const rawTool = rawToolName(toolName);
  const viaRunner = RUNNER_TOOLS.has(rawTool.toLowerCase());
  const operation = viaRunner
    ? typeof toolInput?.name === "string"
      ? toolInput.name.trim()
      : ""
    : rawTool;
  // A comment may be added, never edited: `addOrEditJiraIssueComment` with a `commentId`
  // replaces an existing comment, someone else's too, and may blank it.
  const editsAComment = policyInputs.some(
    (input) => input && typeof input === "object" && input.commentId != null && input.commentId !== ""
  );
  // A reopen moves the issue back to work. A transition whose `targetStatus` names Done,
  // Cancelled or PO APPROVE closes it again, so the approval does not cover it. Only a
  // destination given by name can be read: a transition sent by its id, or by its own
  // name, says nothing here about where it lands, and passes.
  const finishedTarget = policyInputs
    .map((input) => (input && typeof input === "object" ? input.targetStatus : undefined))
    .map((target) => (target && typeof target === "object" ? target.name : undefined))
    .find((name) => typeof name === "string" && FINISHED_TARGET_PATTERN.test(name));
  const reopenOperation =
    REOPEN_OPERATIONS.test(operation) &&
    !editsAComment &&
    finishedTarget === undefined &&
    rawTool.toLowerCase() !== "executedestructive";
  const blocked = hits.filter(
    (key) => !(reopenOperation && reopenable.includes(key) && reopenApproved(reopenRows, key))
  );
  // "Ask for the reopen" fits only a reopen operation; any other write to a reopenable
  // key gets the general message, which says what a reopen allows.
  const awaitingReopen = reopenOperation
    ? blocked.filter((key) => reopenable.includes(key) && !reopenApproved(reopenRows, key))
    : [];
  if (awaitingReopen.length > 0 && awaitingReopen.length === blocked.length) {
    decide(
      verdict,
      unclassified +
        `Protected Status Policy: ${awaitingReopen.join(", ")} ${
          awaitingReopen.length === 1 ? "is" : "are"
        } Done or PO APPROVE with a Changelog entry, but no approved Gate 2 row for its project lists ` +
        `${awaitingReopen.map((k) => `reopen ${k}`).join(", ")} as an item of its own at the end of the row. Ask the user to approve the reopen at Gate 2 ` +
        "and record it as the row's last items, with nothing after them, then retry."
    );
  }
  if (blocked.length > 0 && finishedTarget !== undefined) {
    decide(
      verdict,
      unclassified +
        `Protected Status Policy: ${blocked.join(", ")} cannot be moved to ${finishedTarget.trim()}. ` +
        "A reopen moves a Done or PO APPROVE task back to To Do; a transition into Done, Cancelled or " +
        "PO APPROVE is not a reopen, whatever the Gate 2 row approves."
    );
  }
  if (blocked.length > 0) {
    decide(
      verdict,
      unclassified +
        `Protected Status Policy: ${blocked.join(", ")} ${
          blocked.length === 1 ? "is" : "are"
        } recorded in jira-tasks.md with a protected status (Done, Cancelled, or PO APPROVE) or a 🔒 marker, ` +
        "and cannot be modified this way. A Done or PO APPROVE task takes a change only as a new " +
        "h2. Changelog entry at the end of its Description, with `reopen <KEY>` as an item of its own " +
        "at the end of the approved Gate 2 row, and then only an edit, a transition or a new comment, through " +
        "`executeWrite` or the direct tool, by the bundled Atlassian server's operation names; a Cancelled task " +
        "takes none. If the status in jira-tasks.md is stale, re-import the backlog — that refreshes it " +
        "and clears a stale marker."
    );
  }

  // Policy 1: Gate 2 must be approved in a LIVE ledger, for the project this
  // write targets. An approval names its project; it unlocks nothing else.
  const ledgers = artifacts.get(".gates.md");
  if (ledgers.length === 0) {
    decide(
      verdict,
      unclassified +
        "Gate 2 not approved: no live gate ledger found (expected specifications/<workshop>/.gates.md; " +
        "archived ledgers under sessions/ do not count). " +
        "Create the ledger, complete Gates 0/1/1.5, and record explicit Gate 2 approval before pushing to Jira."
    );
  }

  const approvedRows = ledgers.flatMap((path) => approvedGate2Rows(readText(path)));
  if (approvedRows.length === 0) {
    decide(
      verdict,
      unclassified +
        `Gate 2 not approved: found ${ledgers.length} live gate ledger(s) but none records Gate 2 as approved ` +
        "(the Status cell of the row numbered 2 must read exactly `approved`; anything else goes in the last cell). " +
        "Present the formatted tasks, get explicit user approval for the target Jira project, " +
        "record it in the ledger's Gate 2 row (naming the project key), then retry."
    );
  }

  const projects = unionOf(policyInputs, targetProjectKeys);
  const uncovered = projects.filter((key) => !approvedForProject(approvedRows, key));
  if (uncovered.length > 0) {
    decide(
      verdict,
      unclassified +
        `Gate 2 approval does not cover project ${uncovered.join(", ")}: an approved Gate 2 row exists, ` +
        "but its scope names a different project. Approval is per project — get explicit user approval " +
        `for ${uncovered.join(", ")} and record it in the Gate 2 row (e.g. "project ${uncovered[0]}") before retrying.`
    );
  }

  // A write whose payload names no project at all (rare) falls back to the
  // ledger-level check above: some live ledger has an approved Gate 2 row.
  allow();
}

try {
  main();
} catch (error) {
  decide("ask", `BA guard failed unexpectedly (${error && error.message}). Confirm this Jira write manually.`);
}
