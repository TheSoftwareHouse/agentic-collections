// Tests for the tsh-product-management Jira write guard (a PreToolUse hook).
//
//     node --test tests/jira-write-guard/guard-jira-write.test.mjs
//
// Each test spawns the real hook with a PreToolUse payload on stdin, in a throwaway directory
// that holds (or lacks) the Business Analysis artifacts the hook looks for. There is no
// network and no Jira: the hook only reads files under the payload's `cwd`.
//
// One test per row of the payload table in the migration plan. "silent" is the hook allowing
// the call (exit 0, empty stdout); `deny` and `ask` are JSON decisions on stdout.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HOOK = fileURLToPath(
  new URL("../../plugins/tsh-product-management/hooks/guard-jira-write.mjs", import.meta.url),
);

const JIRA_TASKS = `# Jira Tasks — w1

### Story 1.4: Import invoices 🔒

**Parent**: Billing
**Jira Key**: ACME-441
**Status**: Done

---

### Story 1.5: Export invoices

**Parent**: Billing
**Jira Key**: ACME-5
**Status**: To Do
`;

// ACME-5 as `compare_with_jira.py protect` leaves it when Jira closed it after the import.
const JIRA_TASKS_CLOSED_SINCE = JIRA_TASKS.replace("### Story 1.5: Export invoices", "### Story 1.5: Export invoices \u{1F512}")
  .replace("**Jira Key**: ACME-5\n**Status**: To Do", "**Jira Key**: ACME-5\n**Status**: Done");

const gateLedger = (gate2) => `# Gate Ledger — w1

| Gate | Artifact | Status | Approved at |
|---|---|---|---|
| 0 | intent-brief.md | approved | 2026-11-01 |
| 1 | extracted-tasks.md | approved | 2026-11-01 |
| 1.5 | quality-review.md | approved | 2026-11-01 |
| 1.75 | .roadmap-proposal.md | approved | 2026-11-01 |
${gate2}
`;

const GATES_APPROVED = gateLedger("| 2 | jira-tasks.md | approved | 2026-11-13 10:00 — project ACME, batch push |");
const GATES_PENDING = gateLedger("| 2 | jira-tasks.md | pending | — |");
// The Status cell decides: a pending row that mentions the word approves nothing.
const GATES_PENDING_SAYS_APPROVED = gateLedger("| 2 | jira-tasks.md | pending | project ACME, push once approved |");
// A project key inside an issue key does not name the project.
const GATES_OTHER_NAMES_ACME_ISSUE = gateLedger("| 2 | jira-tasks.md | approved | 2026-11-13 10:00 — project OTHER, links to ACME-5 |");
// Rework rounds live in their own table, keyed by story, never by a number: the hook reads
// any row that opens with "| 2 |" as the Gate 2 row, so a counter there would unlock writes.
const GATES_PENDING_WITH_ROUNDS = GATES_PENDING + `
## Rework rounds

| Story | Rounds | Last verdict | Note |
|---|---|---|---|
| Story 1.2 | 2 | REWORK REQUIRED — Story 1.2#2 | user-directed change approved 2026-11-21 for project ACME, not counted |
`;

// A finished task changed through a Changelog: Done and PO APPROVE may be reopened when
// their block carries the section and the approved Gate 2 row names them; Cancelled never.
const JIRA_TASKS_CHANGELOG = `# Jira Tasks — w1

### Story 3.1: Terms page 🔒

**Jira Key**: ACME-451
**Status**: Done

**Description**:
\`\`\`
h2. User Story

As the client, I want the terms published.

h2. Changelog

h3. 2026-12-01 — cards cannot be exchanged for cash
The client asked for it at the refinement of 2026-12-01.
\`\`\`

---

### Story 3.2: Old export 🔒

**Jira Key**: ACME-452
**Status**: Cancelled

**Description**:
\`\`\`
h2. Changelog

h3. 2026-12-01 — try to revive it
\`\`\`

---

### Story 3.3: Done, no changelog 🔒

**Jira Key**: ACME-453
**Status**: Done

---

### Story 3.4: Another finished story 🔒

**Jira Key**: ACME-460
**Status**: Done

**Description**:
\`\`\`
h2. Changelog

h3. 2026-12-01 — a change nobody approved
\`\`\`
`;
const GATES_REOPEN = gateLedger("| 2 | jira-tasks.md | approved | 2026-12-01 10:00 — project ACME, batch push, reopen ACME-451, reopen ACME-452, reopen ACME-453 |");
// The review's two rows, and the other ways a cell can mention a key without approving it.
const GATES_REOPEN_ONE_KEEP_OTHER = gateLedger("| 2 | jira-tasks.md | approved | 2026-12-01 10:00 — project ACME, reopen ACME-451; ACME-460 stays Done, do not touch |");
const GATES_DO_NOT_REOPEN = gateLedger("| 2 | jira-tasks.md | approved | 2026-12-01 10:00 — project ACME, client said do not reopen ACME-460 |");
const GATES_REOPEN_LIST = gateLedger("| 2 | jira-tasks.md | approved | 2026-12-01 10:00 — project ACME, reopen ACME-451, ACME-460 |");
// Every other way a cell can mention a reopen without being one; none approves ACME-460.
const GATES_REFUSALS = gateLedger([
  "| 2 | jira-tasks.md | approved | 2026-12-01 10:00 — project ACME, client asked not to reopen ACME-460 |",
  "| 2 | jira-tasks.md | approved | 2026-12-01 10:00 — project ACME, no need to reopen ACME-460 |",
  "| 2 | jira-tasks.md | approved | 2026-12-01 10:00 — project ACME, won't reopen ACME-460 |",
  "| 2 | jira-tasks.md | approved | 2026-12-01 10:00 — project ACME, reopen ACME-460 — rejected by the client |",
  "| 2 | jira-tasks.md | approved | 2026-12-01 10:00 — project ACME, rather than reopen ACME-460, file a new story |",
  "| 2 | jira-tasks.md | approved | 2026-12-01 10:00 — project ACME, do not `reopen ACME-460` |",
  "| 2 | jira-tasks.md | approved | 2026-12-01 10:00 — project ACME, reopen ACME-460? no |",
].join("\n"));
// The Status cell decides, not the word "approved" somewhere in the row.
const GATES_PENDING_MENTIONS_APPROVED = gateLedger("| 2 | jira-tasks.md | pending | project ACME, reopen ACME-451 once approved |");
// An issue key in a row for another project approves nothing in ACME.
const GATES_OTHER_PROJECT_REOPEN = gateLedger("| 2 | jira-tasks.md | approved | 2026-12-01 10:00 — project OTHER, reopen ACME-451 |");
const GATES_REOPEN_BACKTICKS = gateLedger("| 2 | jira-tasks.md | approved | 2026-12-01 10:00 — project ACME, reopen `ACME-451` |");
const GATES_REOPEN_460 = gateLedger("| 2 | jira-tasks.md | approved | 2026-12-01 10:00 — project ACME, reopen ACME-460 |");
// One key, two blocks: Done with a Changelog, and Cancelled. Cancelled wins.
const JIRA_TASKS_SAME_KEY_CANCELLED = JIRA_TASKS_CHANGELOG + `
---

### Story 3.5: The same issue, cancelled since 🔒

**Jira Key**: ACME-460
**Status**: Cancelled
`;
// A reopen counts only in a row for the key's own project, even when another row
// approves that project.
const GATES_REOPEN_IN_OTHER_ROW = gateLedger([
  "| 2 | jira-tasks.md | approved | 2026-12-01 10:00 — project OTHER, reopen ACME-451 |",
  "| 2 | jira-tasks.md | approved | 2026-12-01 10:00 — project ACME, batch push |",
].join("\n"));
const GATES_DONT_REOPEN = gateLedger("| 2 | jira-tasks.md | approved | 2026-12-01 10:00 — project ACME, don't reopen ACME-460, never reopen ACME-451 |");

// One protection trigger per block, so each is proven on its own.
const JIRA_TASKS_POLICY = `# Jira Tasks — w1

### Story 2.1: Lock only 🔒

**Jira Key**: ACME-441
**Status**: To Do

---

### Story 2.2: Cancelled

**Jira Key**: ACME-442
**Status**: Cancelled

---

### Story 2.3: PO approved

**Jira Key**: ACME-443
**Status**: PO APPROVE

---

### Story 2.4: Done without lock

**Jira Key**: ACME-444
**Status**: Done

---

### Story 2.5: Open

**Jira Key**: ACME-5
**Status**: To Do
`;

let root;
// A refusal written as the next item, after a comma or a semicolon; none approves ACME-460.
const GATES_REFUSED_AFTER = gateLedger([
  "| 2 | jira-tasks.md | approved | 2026-12-01 10:00 — project ACME, reopen ACME-451, reopen ACME-460, rejected by the PO |",
  "| 2 | jira-tasks.md | approved | 2026-12-01 10:00 — project ACME, reopen ACME-460; not approved |",
  "| 2 | jira-tasks.md | approved | 2026-12-01 10:00 — project ACME, reopen ACME-460 , declined |",
  "| 2 | jira-tasks.md | approved | 2026-12-01 10:00 — project ACME, reopen ACME-460 | rejected |",
].join("\n"));
// A Jira numbered list in the Description, before the Changelog: "## sub-rule" is not a heading.
const JIRA_TASKS_LIST_BEFORE_CHANGELOG = `# Jira Tasks — w1

### Story 3.6: Refund rules 🔒

**Jira Key**: ACME-470
**Status**: Done

**Description**:
\`\`\`
h2. Rules

# A refund within 30 days
## sub-rule: the card must be unused

h2. Changelog

h3. 2026-12-01 — the window is 60 days
\`\`\`
`;
const GATES_REOPEN_470 = gateLedger("| 2 | jira-tasks.md | approved | 2026-12-01 10:00 — project ACME, reopen ACME-470 |");
const fixtures = {};

function write(dir, relativePath, content) {
  const full = path.join(dir, relativePath);
  mkdirSync(path.dirname(full), { recursive: true });
  writeFileSync(full, content);
}

before(() => {
  root = mkdtempSync(path.join(tmpdir(), "jira-guard-"));
  const make = (name, files) => {
    fixtures[name] = path.join(root, name);
    mkdirSync(fixtures[name]);
    for (const [relativePath, content] of Object.entries(files)) write(fixtures[name], relativePath, content);
  };
  const w1 = "specifications/w1";
  const archived = "specifications/projects/p/sessions/2026-11-01-w0";
  make("A", {}); // no BA session: the guard stands down
  make("B", { [`${w1}/jira-tasks.md`]: JIRA_TASKS }); // BA session, no ledger
  make("C", { [`${w1}/.gates.md`]: GATES_APPROVED }); // approved for ACME, nothing protected
  make("D", { [`${w1}/jira-tasks.md`]: JIRA_TASKS, [`${w1}/.gates.md`]: GATES_APPROVED });
  make("S", { [`${archived}/jira-tasks.md`]: JIRA_TASKS, [`${archived}/.gates.md`]: GATES_APPROVED });
  make("P", { [`${w1}/jira-tasks.md`]: JIRA_TASKS_POLICY, [`${w1}/.gates.md`]: GATES_APPROVED });
  make("U", { [`${w1}/jira-tasks.md`]: JIRA_TASKS, [`${w1}/.gates.md`]: GATES_PENDING });
  make("H", { [`${w1}/jira-tasks.md`]: JIRA_TASKS, [`${w1}/.gates.md`]: GATES_PENDING_SAYS_APPROVED });
  make("I", { [`${w1}/jira-tasks.md`]: JIRA_TASKS, [`${w1}/.gates.md`]: GATES_OTHER_NAMES_ACME_ISSUE });
  make("R", { [`${w1}/jira-tasks.md`]: JIRA_TASKS, [`${w1}/.gates.md`]: GATES_PENDING_WITH_ROUNDS });
  make("Q", { [`${w1}/jira-tasks.md`]: JIRA_TASKS_CHANGELOG, [`${w1}/.gates.md`]: GATES_REOPEN });
  make("V", { [`${w1}/jira-tasks.md`]: JIRA_TASKS_CHANGELOG, [`${w1}/.gates.md`]: GATES_APPROVED });
  make("W", { [`${w1}/jira-tasks.md`]: JIRA_TASKS_CHANGELOG, [`${w1}/.gates.md`]: GATES_REOPEN_ONE_KEEP_OTHER });
  make("X", { [`${w1}/jira-tasks.md`]: JIRA_TASKS_CHANGELOG, [`${w1}/.gates.md`]: GATES_DO_NOT_REOPEN });
  make("Y", { [`${w1}/jira-tasks.md`]: JIRA_TASKS_CHANGELOG, [`${w1}/.gates.md`]: GATES_REOPEN_LIST });
  make("Z", { [`${w1}/jira-tasks.md`]: JIRA_TASKS_CHANGELOG, [`${w1}/.gates.md`]: GATES_DONT_REOPEN });
  make("N", { [`${w1}/jira-tasks.md`]: JIRA_TASKS_CHANGELOG, [`${w1}/.gates.md`]: GATES_REFUSALS });
  make("G", { [`${w1}/jira-tasks.md`]: JIRA_TASKS_CHANGELOG, [`${w1}/.gates.md`]: GATES_PENDING_MENTIONS_APPROVED });
  make("O", { [`${w1}/jira-tasks.md`]: JIRA_TASKS_CHANGELOG, [`${w1}/.gates.md`]: GATES_OTHER_PROJECT_REOPEN });
  make("K", { [`${w1}/jira-tasks.md`]: JIRA_TASKS_CHANGELOG, [`${w1}/.gates.md`]: GATES_REOPEN_BACKTICKS });
  make("L", { [`${w1}/jira-tasks.md`]: JIRA_TASKS_CHANGELOG, [`${w1}/.gates.md`]: GATES_REOPEN_IN_OTHER_ROW });
  make("E", { [`${w1}/jira-tasks.md`]: JIRA_TASKS_CHANGELOG, [`${w1}/.gates.md`]: GATES_REFUSED_AFTER });
  make("F", { [`${w1}/jira-tasks.md`]: JIRA_TASKS_LIST_BEFORE_CHANGELOG, [`${w1}/.gates.md`]: GATES_REOPEN_470 });
  make("T", { [`${w1}/jira-tasks.md`]: JIRA_TASKS_CLOSED_SINCE, [`${w1}/.gates.md`]: GATES_APPROVED });
  make("M", { [`${w1}/jira-tasks.md`]: JIRA_TASKS_SAME_KEY_CANCELLED, [`${w1}/.gates.md`]: GATES_REOPEN_460 });
});

after(() => {
  if (root) rmSync(root, { recursive: true, force: true });
});

const atlassian = (tool) => `mcp__plugin_tsh-core_atlassian__${tool}`;
const exec = (name, inputs) => ({ name, cloudId: "c", inputs });
const execWithoutName = (inputs) => ({ cloudId: "c", inputs });

/** Runs the hook with `input` on stdin in fixture `dir`. */
function spawnHook(dir, input) {
  return spawnSync(process.execPath, [HOOK], { input, cwd: fixtures[dir], encoding: "utf8" });
}

function runHook(dir, toolName, toolInput) {
  const payload = { hook_event_name: "PreToolUse", tool_name: toolName, tool_input: toolInput, cwd: fixtures[dir] };
  return spawnHook(dir, JSON.stringify(payload));
}

function assertSilent(result) {
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, "", "expected the hook to stay silent");
}

function assertDecision(result, decision, fragments) {
  assert.equal(result.status, 0, result.stderr);
  assert.notEqual(result.stdout, "", `expected ${decision}, but the hook stayed silent`);
  const output = JSON.parse(result.stdout).hookSpecificOutput;
  assert.equal(output.permissionDecision, decision, output.permissionDecisionReason);
  for (const fragment of fragments) {
    assert.ok(
      output.permissionDecisionReason.includes(fragment),
      `reason does not contain ${JSON.stringify(fragment)}: ${output.permissionDecisionReason}`,
    );
  }
}

const silent = { decision: null, fragments: [] };
const deny = (...fragments) => ({ decision: "deny", fragments });
const ask = (...fragments) => ({ decision: "ask", fragments });

/** One row of the payload table: one test. */
function row(number, dir, title, toolName, toolInput, expected) {
  test(`${number} ${dir} ${title}`, () => {
    const result = runHook(dir, toolName, toolInput);
    if (expected.decision === null) assertSilent(result);
    else assertDecision(result, expected.decision, expected.fragments);
  });
}

const GATE2 = "Gate 2 not approved";
const OTHER = "does not cover project OTHER";
const PROTECTED = (key) => `Protected Status Policy: ${key}`;
const UNCLASSIFIED = (runner) => `could not classify "${runner}`;

// Nested reference: the linked issue sits in `fields.issuelinks[0].outwardIssue.key`.
const nested = (key) => ({ issueIdOrKey: "ACME-5", fields: { issuelinks: [{ outwardIssue: { key } }] } });

row(1, "A", "executeWrite → createJiraIssue", atlassian("executeWrite"), exec("createJiraIssue", { projectKey: "ACME" }), silent);
row(2, "B", "discover", atlassian("discover"), { query: "create a jira issue" }, silent);
row(3, "B", "executeRead → getJiraIssue", atlassian("executeRead"), exec("getJiraIssue", { issueIdOrKey: "ACME-1" }), silent);
row(4, "D", "executeRead → listJiraIssueTransitions", atlassian("executeRead"), exec("listJiraIssueTransitions", { issueIdOrKey: "ACME-441" }), silent);
row(5, "B", "executeRead → editJiraIssue", atlassian("executeRead"), exec("editJiraIssue", { issueIdOrKey: "ACME-1" }), deny(GATE2));
row(6, "B", "executeWrite → createJiraIssue", atlassian("executeWrite"), exec("createJiraIssue", { projectKey: "ACME" }), deny(GATE2));
row(7, "C", "executeWrite → createJiraIssue", atlassian("executeWrite"), exec("createJiraIssue", { projectKey: "ACME" }), silent);
row(8, "D", "executeWrite → createJiraIssue", atlassian("executeWrite"), exec("createJiraIssue", { projectKey: "OTHER" }), deny(OTHER));
row(9, "D", "executeWrite → editJiraIssue", atlassian("executeWrite"), exec("editJiraIssue", { issueIdOrKey: "ACME-441" }), deny(PROTECTED("ACME-441")));
row(
  10, "D", "executeWrite → createJiraIssueLink", atlassian("executeWrite"),
  exec("createJiraIssueLink", { inwardIssue: "ACME-441", outwardIssue: "ACME-5", linkType: "Blocks" }),
  deny(PROTECTED("ACME-441")),
);
row(
  11, "D", "executeWrite → createJiraIssueLink", atlassian("executeWrite"),
  exec("createJiraIssueLink", { inwardIssue: "OTHER-1", outwardIssue: "ACME-5" }),
  deny(OTHER),
);
row(
  12, "C", "executeWrite → createJiraIssueLink", atlassian("executeWrite"),
  exec("createJiraIssueLink", { inwardIssue: "ACME-5", outwardIssue: "ACME-6" }),
  silent,
);
row(13, "D", "createIssueLink", atlassian("createIssueLink"), { inwardIssue: "ACME-441", outwardIssue: "ACME-5" }, deny(PROTECTED("ACME-441")));
row(14, "B", "executeDestructive → deleteJiraIssue", atlassian("executeDestructive"), exec("deleteJiraIssue", { issueIdOrKey: "ACME-2" }), deny(GATE2));
row(15, "C", "executeDestructive → deleteJiraIssue", atlassian("executeDestructive"), exec("deleteJiraIssue", { issueIdOrKey: "ACME-2" }), silent);
row(16, "B", "executeWrite → updateConfluenceContent", atlassian("executeWrite"), exec("updateConfluenceContent", { contentId: "123", body: "x" }), silent);
row(17, "B", "executeDestructive → deleteConfluenceContent", atlassian("executeDestructive"), exec("deleteConfluenceContent", { contentId: "123" }), silent);
row(
  18, "B", "executeWrite → mergeBitbucketRepoPullRequest", atlassian("executeWrite"),
  exec("mergeBitbucketRepoPullRequest", { workspace: "w", repoSlug: "r", pullRequestId: 1 }),
  silent,
);
row(
  19, "B", "executeWrite → createCompassComponent", atlassian("executeWrite"),
  exec("createCompassComponent", { name: "svc" }),
  ask("could not classify", "createCompassComponent"),
);
row(20, "B", "executeWrite (no name)", atlassian("executeWrite"), execWithoutName({ projectKey: "ACME" }), ask(UNCLASSIFIED("executeWrite")));
row(21, "B", "executeWrite → linkJiraIssueToConfluencePage", atlassian("executeWrite"), exec("linkJiraIssueToConfluencePage", { issueIdOrKey: "ACME-1" }), deny(GATE2));
row(22, "B", "mcp__claude_ai_Atlassian__executeWrite → createJiraIssue", "mcp__claude_ai_Atlassian__executeWrite", exec("createJiraIssue", { projectKey: "ACME" }), deny(GATE2));
row(23, "D", "editJiraIssue", atlassian("editJiraIssue"), { issueIdOrKey: "ACME-441" }, deny(PROTECTED("ACME-441")));
row(24, "D", "createJiraIssue", atlassian("createJiraIssue"), { projectKey: "OTHER" }, deny(OTHER));
row(25, "C", "editJiraIssue", atlassian("editJiraIssue"), { issueIdOrKey: "ACME-5" }, silent);
row(26, "B", "addOrEditJiraIssueComment", atlassian("addOrEditJiraIssueComment"), { issueIdOrKey: "ACME-1" }, deny(GATE2));
row(27, "B", "transitionJiraIssue", atlassian("transitionJiraIssue"), { issueIdOrKey: "ACME-1" }, deny(GATE2));
row(28, "B", "listJiraIssueComments", atlassian("listJiraIssueComments"), { issueIdOrKey: "ACME-1" }, silent);

test("29 B getConfluenceContent, createConfluenceContent", () => {
  assertSilent(runHook("B", atlassian("getConfluenceContent"), { contentId: "123" }));
  assertSilent(runHook("B", atlassian("createConfluenceContent"), { contentId: "123" }));
});

row(30, "B", "manageJiraSprint", atlassian("manageJiraSprint"), { sprintId: 1 }, ask("could not classify"));
row(31, "S", "editJiraIssue", atlassian("editJiraIssue"), { issueIdOrKey: "ACME-441" }, silent);
row(32, "B", "mcp__github__create_issue", "mcp__github__create_issue", { title: "x" }, silent);

test("33 B stdin not json", () => {
  assertDecision(spawnHook("B", "not json"), "ask", ["could not parse"]);
});

// Malformed operation names — never an early allow, on any runner.
const projectInputs = { projectKey: "ACME" };
const readInputs = { issueIdOrKey: "ACME-1" };
row(34, "B", 'executeWrite, name ""', atlassian("executeWrite"), exec("", projectInputs), ask(UNCLASSIFIED("executeWrite")));
row(35, "B", 'executeWrite, name "   "', atlassian("executeWrite"), exec("   ", projectInputs), ask(UNCLASSIFIED("executeWrite")));
row(36, "B", "executeWrite, name null", atlassian("executeWrite"), exec(null, projectInputs), ask(UNCLASSIFIED("executeWrite")));
row(37, "B", "executeWrite, name 42", atlassian("executeWrite"), exec(42, projectInputs), ask(UNCLASSIFIED("executeWrite")));
row(38, "B", "executeWrite, name {op}", atlassian("executeWrite"), exec({ op: "createJiraIssue" }, projectInputs), ask(UNCLASSIFIED("executeWrite")));
row(39, "B", "executeRead (no name)", atlassian("executeRead"), execWithoutName(readInputs), ask(UNCLASSIFIED("executeRead")));
row(40, "B", "executeRead, name 42", atlassian("executeRead"), exec(42, readInputs), ask(UNCLASSIFIED("executeRead")));
row(41, "B", "executeDestructive (no name)", atlassian("executeDestructive"), execWithoutName({ issueIdOrKey: "ACME-2" }), ask(UNCLASSIFIED("executeDestructive")));

// Prefixes, case and mixed products — Jira wins.
row(42, "B", "executeWrite → jira_edit_issue", atlassian("executeWrite"), exec("jira_edit_issue", readInputs), deny(GATE2));
row(43, "B", "executeWrite → confluence_update_page", atlassian("executeWrite"), exec("confluence_update_page", { pageId: "123" }), silent);
row(44, "B", "executeWrite → jira_edit_bitbucket_issue", atlassian("executeWrite"), exec("jira_edit_bitbucket_issue", readInputs), deny(GATE2));
row(45, "B", "executeDestructive → JiRa_deleteConfluenceContent", atlassian("executeDestructive"), exec("JiRa_deleteConfluenceContent", { contentId: "123" }), deny(GATE2));
row(46, "B", "executeWrite → linkBitbucketPullRequestToJiraIssue", atlassian("executeWrite"), exec("linkBitbucketPullRequestToJiraIssue", readInputs), deny(GATE2));
row(47, "B", 'executeWrite → "  createJiraIssue  "', atlassian("executeWrite"), exec("  createJiraIssue  ", projectInputs), deny(GATE2));

// executeRead: valid reads pass, write-verb names are gated.
row(48, "B", 'executeRead → " editJiraIssue "', atlassian("executeRead"), exec(" editJiraIssue ", readInputs), deny(GATE2));
row(49, "B", "executeRead → jira_edit_issue", atlassian("executeRead"), exec("jira_edit_issue", readInputs), deny(GATE2));
row(50, "B", "executeRead → jira_get_issue", atlassian("executeRead"), exec("jira_get_issue", readInputs), silent);
row(51, "B", "executeRead → updateConfluenceContent", atlassian("executeRead"), exec("updateConfluenceContent", { contentId: "123" }), silent);
row(
  52, "B", "executeRead → createCompassComponent", atlassian("executeRead"),
  exec("createCompassComponent", { name: "svc" }),
  ask("could not classify", "createCompassComponent"),
);
row(53, "B", "executeRead → listJiraIssueTransitions", atlassian("executeRead"), exec("listJiraIssueTransitions", readInputs), silent);
row(54, "B", "executeRead → listJiraIssueComments", atlassian("executeRead"), exec("listJiraIssueComments", readInputs), silent);
row(55, "B", "executeRead → searchJiraIssuesUsingJql", atlassian("executeRead"), exec("searchJiraIssuesUsingJql", { jql: "project = ACME" }), silent);

// Nested references: a primary call and the same call wrapped in a runner must agree.
row(56, "D", "editJiraIssue N(ACME-441)", atlassian("editJiraIssue"), nested("ACME-441"), deny(PROTECTED("ACME-441")));
row(57, "D", "executeWrite → editJiraIssue N(ACME-441)", atlassian("executeWrite"), exec("editJiraIssue", nested("ACME-441")), deny(PROTECTED("ACME-441")));
row(58, "D", "editJiraIssue N(OTHER-1)", atlassian("editJiraIssue"), nested("OTHER-1"), deny(OTHER));
row(59, "D", "executeWrite → editJiraIssue N(OTHER-1)", atlassian("executeWrite"), exec("editJiraIssue", nested("OTHER-1")), deny(OTHER));

// executeDestructive: protection and project scope.
row(60, "D", "executeDestructive → deleteJiraIssue ACME-441", atlassian("executeDestructive"), exec("deleteJiraIssue", { issueIdOrKey: "ACME-441" }), deny(PROTECTED("ACME-441")));
row(61, "D", "executeDestructive → deleteJiraIssue OTHER-2", atlassian("executeDestructive"), exec("deleteJiraIssue", { issueIdOrKey: "OTHER-2" }), deny(OTHER));

// Each protection trigger on its own.
row(62, "P", "editJiraIssue ACME-441 (lock only)", atlassian("editJiraIssue"), { issueIdOrKey: "ACME-441" }, deny(PROTECTED("ACME-441")));
row(63, "P", "executeWrite → editJiraIssue ACME-442 (Cancelled)", atlassian("executeWrite"), exec("editJiraIssue", { issueIdOrKey: "ACME-442" }), deny(PROTECTED("ACME-442")));
row(64, "P", "executeWrite → editJiraIssue ACME-443 (PO APPROVE)", atlassian("executeWrite"), exec("editJiraIssue", { issueIdOrKey: "ACME-443" }), deny(PROTECTED("ACME-443")));
row(65, "P", "executeWrite → editJiraIssue ACME-444 (Done)", atlassian("executeWrite"), exec("editJiraIssue", { issueIdOrKey: "ACME-444" }), deny(PROTECTED("ACME-444")));
row(66, "P", "executeWrite → editJiraIssue ACME-5", atlassian("executeWrite"), exec("editJiraIssue", { issueIdOrKey: "ACME-5" }), silent);

// Ledger present, Gate 2 pending.
row(67, "U", "executeWrite → createJiraIssue", atlassian("executeWrite"), exec("createJiraIssue", projectInputs), deny("none records Gate 2 as approved"));
row(68, "U", "createJiraIssue", atlassian("createJiraIssue"), projectInputs, deny("none records Gate 2 as approved"));
row(69, "U", "executeRead → getJiraIssue", atlassian("executeRead"), exec("getJiraIssue", readInputs), silent);

// `discover` and the runners match the tool name as sent: a product prefix makes it another tool.
row(70, "B", "mcp__atlassian__jira_discover", "mcp__atlassian__jira_discover", readInputs, ask("could not classify"));
row(
  71, "B", "mcp__jira__jira_executeRead → doSomething", "mcp__jira__jira_executeRead",
  exec("doSomething", readInputs),
  ask("could not classify"),
);

// PR 35 review. `executeRead` passes recognised reads only: an unrecognised verb is
// held like any other unknown, and a Confluence or Bitbucket name stays exempt.
row(72, "B", "executeRead → bulkEditJiraIssues", atlassian("executeRead"), exec("bulkEditJiraIssues", readInputs), ask("could not classify", "bulkEditJiraIssues", GATE2));
row(73, "U", "executeRead → bulkEditJiraIssues", atlassian("executeRead"), exec("bulkEditJiraIssues", readInputs), ask("could not classify", "none records Gate 2 as approved"));
row(74, "D", "executeRead → bulkEditJiraIssues ACME-441", atlassian("executeRead"), exec("bulkEditJiraIssues", { issueIdOrKey: "ACME-441" }), ask("could not classify", PROTECTED("ACME-441")));
row(75, "C", "executeRead → bulkEditJiraIssues ACME-5", atlassian("executeRead"), exec("bulkEditJiraIssues", { issueIdOrKey: "ACME-5" }), silent);
row(76, "B", "executeRead → manageJiraSprint", atlassian("executeRead"), exec("manageJiraSprint", { sprintId: 1, action: "start" }), ask("could not classify", "manageJiraSprint"));
row(77, "B", "executeRead → diffConfluenceContentVersions", atlassian("executeRead"), exec("diffConfluenceContentVersions", { contentId: "123" }), silent);

// `issue` in a runner operation name is Jira's, after the Confluence/Bitbucket exemption:
// the server runs v1's `createIssueLink` as `createJiraIssueLink`.
row(78, "D", "executeWrite → createIssueLink ACME-441", atlassian("executeWrite"), exec("createIssueLink", { inwardIssue: "ACME-441", outwardIssue: "ACME-5" }), deny(PROTECTED("ACME-441")));
row(79, "D", "executeWrite → createIssueLink OTHER-1", atlassian("executeWrite"), exec("createIssueLink", { inwardIssue: "OTHER-1", outwardIssue: "ACME-5" }), deny(OTHER));
row(80, "B", "executeRead → createIssueLink", atlassian("executeRead"), exec("createIssueLink", { inwardIssue: "ACME-1", outwardIssue: "ACME-5" }), deny(GATE2));
row(81, "C", "executeWrite → createIssueLink ACME-5", atlassian("executeWrite"), exec("createIssueLink", { inwardIssue: "ACME-5", outwardIssue: "ACME-6" }), silent);
row(82, "B", "executeWrite → createBitbucketRepoIssue", atlassian("executeWrite"), exec("createBitbucketRepoIssue", { workspace: "w", repoSlug: "r" }), silent);

// The rework-rounds table never opens Gate 2, however its notes are worded.
row(83, "R", "executeWrite → createJiraIssue with a rework table", atlassian("executeWrite"), exec("createJiraIssue", { projectKey: "ACME" }), deny(GATE2));

// Gate 2 counts only a row whose Status cell reads "approved", for a project the row
// names as a key of its own. Both were looser before: any row with the word, and any
// key inside an issue key.
row(105, "H", "executeWrite → createJiraIssue pending row that says approved", atlassian("executeWrite"), exec("createJiraIssue", { projectKey: "ACME" }), deny(GATE2));
row(106, "I", "executeWrite → createJiraIssue ACME with an ACME issue in OTHER's row", atlassian("executeWrite"), exec("createJiraIssue", { projectKey: "ACME" }), deny("does not cover project ACME"));
row(107, "I", "executeWrite → createJiraIssue OTHER with that row", atlassian("executeWrite"), exec("createJiraIssue", { projectKey: "OTHER" }), silent);

// A Changelog reopens a Done task only when the approved Gate 2 row names it; Cancelled,
// or Done with no Changelog, stays closed whatever the row says.
row(84, "Q", "executeWrite → editJiraIssue Done + changelog + reopen named", atlassian("executeWrite"), exec("editJiraIssue", { issueIdOrKey: "ACME-451" }), silent);
row(85, "Q", "executeWrite → transitionJiraIssue Done + changelog + reopen named", atlassian("executeWrite"), exec("transitionJiraIssue", { issueIdOrKey: "ACME-451", transition: { id: "11" } }), silent);
row(86, "V", "executeWrite → editJiraIssue Done + changelog, reopen not named", atlassian("executeWrite"), exec("editJiraIssue", { issueIdOrKey: "ACME-451" }), deny(PROTECTED("ACME-451"), "reopen ACME-451"));
row(87, "Q", "executeWrite → editJiraIssue Cancelled + changelog + reopen named", atlassian("executeWrite"), exec("editJiraIssue", { issueIdOrKey: "ACME-452" }), deny(PROTECTED("ACME-452")));
row(88, "Q", "executeWrite → editJiraIssue Done without changelog + reopen named", atlassian("executeWrite"), exec("editJiraIssue", { issueIdOrKey: "ACME-453" }), deny(PROTECTED("ACME-453")));
row(89, "Q", "executeWrite → editJiraIssue reopen for another project", atlassian("executeWrite"), exec("editJiraIssue", { issueIdOrKey: "OTHER-451" }), deny(OTHER));

// Each key needs its own `reopen`, and a negation right before it voids it. Before this,
// any key anywhere after the word "reopen" in the cell counted, and a full body overwrite
// of a Done story went through.
row(90, "W", "executeWrite → editJiraIssue key mentioned after another key's reopen", atlassian("executeWrite"), exec("editJiraIssue", { issueIdOrKey: "ACME-460" }), deny(PROTECTED("ACME-460"), "reopen ACME-460"));
// The reopen items close the row: a note after one may take it back, so it approves nothing.
row(91, "W", "executeWrite → editJiraIssue a reopen with a note after it", atlassian("executeWrite"), exec("editJiraIssue", { issueIdOrKey: "ACME-451" }), deny(PROTECTED("ACME-451"), "reopen ACME-451"));
row(92, "X", "executeWrite → editJiraIssue \"do not reopen\" the key", atlassian("executeWrite"), exec("editJiraIssue", { issueIdOrKey: "ACME-460" }), deny(PROTECTED("ACME-460")));
row(93, "Y", "executeWrite → editJiraIssue second key of a bare list", atlassian("executeWrite"), exec("editJiraIssue", { issueIdOrKey: "ACME-460" }), deny(PROTECTED("ACME-460")));
row(94, "Y", "executeWrite → editJiraIssue first key of a bare list", atlassian("executeWrite"), exec("editJiraIssue", { issueIdOrKey: "ACME-451" }), deny(PROTECTED("ACME-451"), "reopen ACME-451"));
row(95, "Z", "executeWrite → editJiraIssue \"don't reopen\" the key", atlassian("executeWrite"), exec("editJiraIssue", { issueIdOrKey: "ACME-460" }), deny(PROTECTED("ACME-460")));
row(96, "Z", "executeWrite → editJiraIssue \"never reopen\" the key", atlassian("executeWrite"), exec("editJiraIssue", { issueIdOrKey: "ACME-451" }), deny(PROTECTED("ACME-451")));
row(97, "N", "executeWrite → editJiraIssue seven refusals that mention reopen ACME-460", atlassian("executeWrite"), exec("editJiraIssue", { issueIdOrKey: "ACME-460" }), deny(PROTECTED("ACME-460")));
row(98, "K", "executeWrite → editJiraIssue reopen with the key in backticks", atlassian("executeWrite"), exec("editJiraIssue", { issueIdOrKey: "ACME-451" }), silent);
row(99, "G", "executeWrite → editJiraIssue pending row that mentions approved", atlassian("executeWrite"), exec("editJiraIssue", { issueIdOrKey: "ACME-451" }), deny(PROTECTED("ACME-451")));
row(100, "G", "executeWrite → createJiraIssue pending row that mentions approved", atlassian("executeWrite"), exec("createJiraIssue", { projectKey: "ACME" }), deny(GATE2));
row(101, "O", "executeWrite → createJiraIssue ACME with a reopen in OTHER's row", atlassian("executeWrite"), exec("createJiraIssue", { projectKey: "ACME" }), deny("does not cover project ACME"));
row(102, "O", "executeWrite → editJiraIssue ACME-451 reopened in OTHER's row", atlassian("executeWrite"), exec("editJiraIssue", { issueIdOrKey: "ACME-451" }), deny(PROTECTED("ACME-451"), "reopen ACME-451"));
row(103, "Q", "executeWrite → deleteJiraIssue a reopened task", atlassian("executeWrite"), exec("deleteJiraIssue", { issueIdOrKey: "ACME-451" }), deny(PROTECTED("ACME-451"), "only an edit, a transition or a new comment"));
row(104, "M", "executeWrite → editJiraIssue a key also Cancelled in another block", atlassian("executeWrite"), exec("editJiraIssue", { issueIdOrKey: "ACME-460" }), deny(PROTECTED("ACME-460")));
row(108, "Q", "executeDestructive → deleteJiraIssueComment on a reopened task", atlassian("executeDestructive"), exec("deleteJiraIssueComment", { issueIdOrKey: "ACME-451" }), deny(PROTECTED("ACME-451"), "only an edit, a transition or a new comment"));
row(109, "Q", "executeWrite → removeJiraIssueComment on a reopened task", atlassian("executeWrite"), exec("removeJiraIssueComment", { issueIdOrKey: "ACME-451" }), deny(PROTECTED("ACME-451")));
row(110, "Q", "executeDestructive → editJiraIssue on a reopened task", atlassian("executeDestructive"), exec("editJiraIssue", { issueIdOrKey: "ACME-451" }), deny(PROTECTED("ACME-451")));
row(111, "Q", "executeWrite → addOrEditJiraIssueComment on a reopened task", atlassian("executeWrite"), exec("addOrEditJiraIssueComment", { issueIdOrKey: "ACME-451" }), silent);
row(112, "L", "executeWrite → editJiraIssue reopen named in another project's row", atlassian("executeWrite"), exec("editJiraIssue", { issueIdOrKey: "ACME-451" }), deny(PROTECTED("ACME-451"), "reopen ACME-451"));
row(113, "Q", "executeWrite → addOrEditJiraIssueComment editing an existing comment", atlassian("executeWrite"), exec("addOrEditJiraIssueComment", { issueIdOrKey: "ACME-451", commentId: "10001", commentBody: "" }), deny(PROTECTED("ACME-451"), "new comment"));
row(114, "Q", "executeWrite → addOrEditJiraIssueComment adding a new comment", atlassian("executeWrite"), exec("addOrEditJiraIssueComment", { issueIdOrKey: "ACME-451", commentBody: "Reopened: the terms change, see the Changelog." }), silent);
row(115, "Q", "ExecuteDestructive → editJiraIssue, any case", atlassian("ExecuteDestructive"), exec("editJiraIssue", { issueIdOrKey: "ACME-451" }), deny(PROTECTED("ACME-451")));
row(116, "E", "executeWrite → editJiraIssue a reopen refused in the next item or cell", atlassian("executeWrite"), exec("editJiraIssue", { issueIdOrKey: "ACME-460" }), deny(PROTECTED("ACME-460"), "reopen ACME-460"));
row(117, "E", "executeWrite → editJiraIssue a reopen with another item after it", atlassian("executeWrite"), exec("editJiraIssue", { issueIdOrKey: "ACME-451" }), deny(PROTECTED("ACME-451"), "reopen ACME-451"));
// The operation is matched whole, never by its last word.
row(118, "Q", "executeWrite → \"deleteJiraIssue editJiraIssue\" on a reopened task", atlassian("executeWrite"), exec("deleteJiraIssue editJiraIssue", { issueIdOrKey: "ACME-451" }), deny(PROTECTED("ACME-451")));
row(119, "Q", "executeWrite → \"deleteJiraIssue→editJiraIssue\" on a reopened task", atlassian("executeWrite"), exec("deleteJiraIssue→editJiraIssue", { issueIdOrKey: "ACME-451" }), deny(PROTECTED("ACME-451")));
row(120, "Q", "executeWrite → \"deleteJiraIssue__editJiraIssue\" on a reopened task", atlassian("executeWrite"), exec("deleteJiraIssue__editJiraIssue", { issueIdOrKey: "ACME-451" }), deny(PROTECTED("ACME-451")));
row(121, "F", "executeWrite → editJiraIssue a reopen with a numbered list before the Changelog", atlassian("executeWrite"), exec("editJiraIssue", { issueIdOrKey: "ACME-470" }), silent);
// A reopen moves the issue back to work: a transition that names a finished status as its
// destination is not one. A transition by id says nothing about where it lands (row 85).
row(122, "Q", "executeWrite → transitionJiraIssue a reopened task to Cancelled", atlassian("executeWrite"), exec("transitionJiraIssue", { issueIdOrKey: "ACME-451", targetStatus: { name: "Cancelled" } }), deny(PROTECTED("ACME-451"), "cannot be moved to Cancelled"));
row(123, "Q", "transitionJiraIssue a reopened task to PO APPROVE, direct tool", atlassian("transitionJiraIssue"), { issueIdOrKey: "ACME-451", targetStatus: { name: "po approve" } }, deny(PROTECTED("ACME-451"), "cannot be moved to po approve"));
row(124, "Q", "executeWrite → transitionJiraIssue a reopened task to To Do by name", atlassian("executeWrite"), exec("transitionJiraIssue", { issueIdOrKey: "ACME-451", targetStatus: { name: "To Do" } }), silent);
// An open task is not this policy's business, whatever status it moves to.
row(125, "D", "executeWrite → transitionJiraIssue an open task to Done", atlassian("executeWrite"), exec("transitionJiraIssue", { issueIdOrKey: "ACME-5", targetStatus: { name: "Done" } }), silent);
// A task Jira closed after the import, once `compare_with_jira.py protect` has written the
// status and the lock into its block: no write passes without a Changelog and a reopen.
row(126, "T", "executeWrite → editJiraIssue a task marked Done after the import", atlassian("executeWrite"), exec("editJiraIssue", { issueIdOrKey: "ACME-5", fields: { description: "overwritten" } }), deny(PROTECTED("ACME-5")));
row(127, "T", "executeWrite → transitionJiraIssue a task marked Done after the import", atlassian("executeWrite"), exec("transitionJiraIssue", { issueIdOrKey: "ACME-5", transition: { id: "11" } }), deny(PROTECTED("ACME-5")));
