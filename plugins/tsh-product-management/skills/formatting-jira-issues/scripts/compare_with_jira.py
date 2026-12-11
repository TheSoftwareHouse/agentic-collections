#!/usr/bin/env python3
"""Compare the local backlog with Jira before Gate 2, so a push never overwrites an
edit someone made in Jira since the import or the last push.

    compare_with_jira.py compare <jira-tasks.md> <.jira-current.json> [--snapshot <.jira-snapshot.json>]
    compare_with_jira.py protect <jira-tasks.md> <.jira-current.json> [--snapshot <.jira-snapshot.json>]
    compare_with_jira.py refresh <jira-tasks.md> <.jira-snapshot.json> <read-back.json>

`.jira-current.json` is what Jira holds now, written by the conversation from the
Atlassian read tools, in the snapshot's issue fields:
  {"fetched_at": "...", "missing": ["ACME-14"], "issues": [{"key", "type", "status",
   "updated", "summary", "parent", "priority", "labels", "description",
   "acceptance_criteria"}]}
`missing` lists keys that were asked for and that Jira no longer returns.

`compare` only ever compares like with like, so a difference of formatting is never
drift: Jira now against Jira in the snapshot (changed in Jira), the task's block now
against its block in the snapshot (changed locally). With no snapshot it cannot tell
who changed what: it compares Jira's fields with the block's fields and reports each
difference with its side unknown. It prints JSON with these groups:

  changed_locally      only the local block changed: the push sends it
  changed_in_jira      only Jira changed: needs a decision
  conflicts            both changed: needs a decision, never overwritten by default
  only_in_jira         in Jira's scope, not in the local backlog
  only_local           a key Jira no longer returns, or a task not created yet
  skipped_protected    Jira's status is now Done, Cancelled or PO APPROVE: the body is
                       never pushed. A local change is named, never dropped silently:
                       on Done or PO APPROVE it goes as a Changelog entry, on
                       Cancelled it is not sent. `marked_locally` is false while
                       jira-tasks.md or the snapshot still holds the status from
                       before: run `protect`, or neither the backlog check nor the
                       Jira write guard sees the task as protected. `jira_fields`
                       lists what else changed in Jira since the snapshot
  differs              no snapshot: Jira and the block disagree, side unknown
  in_sync              count of tasks equal on both sides

`protect` writes into jira-tasks.md what Jira says now about every task it holds in a
protected status: the status on the task's Status line and the lock in its heading. It
makes the same two changes to the task's block in the snapshot and sets the snapshot's
status, and nothing else: the block the snapshot holds stays the one from the import or
the last push, so an edit made locally since then still shows as a change, and the
backlog check blocks it. Run it before the backlog check whenever `skipped_protected`
has an entry with `marked_locally` false. It prints what it marked, under
`body_changed_in_jira` the keys whose text also changed in Jira, and under
`not_in_snapshot` the keys the snapshot holds no block for, so the backlog check cannot
tell an edit of theirs: import both kinds again and refresh their snapshot entries.

`refresh` runs after a verified push: for each issue of the read-back it writes Jira's
fields and the task's current block into the snapshot, creating it when there is none,
so the next comparison starts from the last state both sides shared.

A jira-tasks.md with no epic or story heading it can read is never compared: every
issue would look "only in Jira" and nothing local would show. The report says "format
not recognised" under `not_recognised`, carries no groups, and exits 3, so the gate asks
the person instead.

Exit 0 = nothing needs a decision, 1 = something does, 2 = the script itself failed,
3 = the backlog's format was not recognised, so nothing was compared.
Standard library only.
"""

import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "orchestrating-business-analysis" / "scripts"))
from check_backlog import PROTECTED, blocks_by_key, normalise, parse  # noqa: E402

FIELDS = ("summary", "description", "acceptance_criteria", "priority", "labels", "parent", "type", "status")
# The fields local_view() builds from a jira-tasks.md block, and so the only ones a block
# can be compared on without a snapshot: parent and type are never in the block's view.
LOCAL_FIELDS = ("summary", "description", "acceptance_criteria", "priority", "labels")
TITLE_PREFIX = re.compile(r"^(?:Story \d+\.\d+:|Epic:)\s*")
LOCK = "\U0001F512"
HEADING_RE = re.compile(r"^#{2,4}\s")
KEY_LINE_RE = re.compile(r"^\*\*Jira Key\*\*:\s*([A-Z][A-Z0-9]+-\d+)\s*$")
# Any case, as parse() reads field names: a second Status line would never settle.
STATUS_LINE_RE = re.compile(r"^\*\*Status\*\*:", re.I)


def norm(value):
    if value is None:
        return ""
    if isinstance(value, list):
        return sorted(str(v).strip().strip("`") for v in value)
    return "\n".join(l.rstrip() for l in str(value).replace("\r\n", "\n").strip().splitlines())


def jira_changes(before, now):
    return [f for f in FIELDS if norm(before.get(f)) != norm(now.get(f))]


def local_view(task):
    """The fields of a jira-tasks.md block, in Jira's terms, for the no-snapshot case."""
    labels = task.fields.get("labels", "")
    return {
        "summary": TITLE_PREFIX.sub("", task.title).replace("🔒", "").strip(),
        "description": task.fences.get("description"),
        "acceptance_criteria": task.fences.get("acceptance criteria"),
        "priority": task.fields.get("priority"),
        "labels": [l.strip() for l in labels.split(",") if l.strip() and l.strip() != "—"],
        "status": task.fields.get("status"),
    }


def compare(backlog, current_path, snapshot_path):
    fmt, tasks, _, lines = parse(Path(backlog))
    if fmt != "jira":
        raise ValueError(f"{backlog} is not a jira-tasks.md file")
    if not any(t.kind in ("story", "epic") for t in tasks):
        return {"backlog": str(backlog), "groups": None, "needs_decision": None,
                "not_recognised": [{"check": "compare", "reason": "format not recognised: no "
                                    "`### Epic: <title>` or `### Story 1.2: <title>` heading was found, "
                                    "so nothing was compared"}]}
    blocks = blocks_by_key(lines)
    by_key = {t.fields.get("jira key"): t for t in tasks if re.match(r"^[A-Z][A-Z0-9]+-\d+$", t.fields.get("jira key", ""))}
    current = json.loads(Path(current_path).read_text(encoding="utf-8"))
    jira = {i["key"]: i for i in current.get("issues", [])}
    missing = set(current.get("missing", []))
    snap = None
    if snapshot_path and Path(snapshot_path).exists():
        snap = {i["key"]: i for i in json.loads(Path(snapshot_path).read_text(encoding="utf-8")).get("issues", [])}
    out = {k: [] for k in ("changed_locally", "changed_in_jira", "conflicts", "only_in_jira",
                           "only_local", "skipped_protected", "differs")}
    in_sync = 0

    for t in tasks:
        if t.kind == "story" or t.kind == "epic":
            key = t.fields.get("jira key", "")
            if key in ("", "—", "-"):
                out["only_local"].append({"title": t.title, "reason": "not created in Jira yet"})

    for key, t in by_key.items():
        title = t.title
        if key in missing or key not in jira:
            out["only_local"].append({"key": key, "title": title, "reason": "Jira no longer returns this issue"})
            continue
        now = jira[key]
        before = snap.get(key) if snap else None
        local_changed = None
        if before is not None and before.get("local_block") is not None:
            local_changed = normalise(before["local_block"]) != blocks.get(key, "")
        status_now = str(now.get("status", "")).strip()
        if status_now.lower() in PROTECTED:
            changed = local_changed if local_changed is not None else bool(
                [f for f in LOCAL_FIELDS if norm(local_view(t).get(f)) != norm(now.get(f))])
            entry = {"key": key, "title": title, "status": status_now, "local_change": bool(changed),
                     "marked_locally": marked_locally(t, before, status_now)}
            if before is not None:
                also = [f for f in jira_changes(before, now) if f != "status"]
                if also:
                    entry["jira_fields"] = also
            if changed:
                cancelled = status_now.lower() in ("cancelled", "canceled")
                entry["route"] = "refused" if cancelled else "changelog"
                entry["message"] = (f"Skipped: in Jira it is now {status_now}; your local change will not be sent."
                                    if cancelled else
                                    f"In Jira it is now {status_now}; your local change will go as a Changelog entry.")
            out["skipped_protected"].append(entry)
            continue
        if before is None:
            view = local_view(t)
            diff = [f for f in LOCAL_FIELDS if norm(view.get(f)) != norm(now.get(f))]
            if diff:
                out["differs"].append({"key": key, "title": title, "fields": diff,
                                       "reason": "no snapshot: who changed it is unknown"})
            else:
                in_sync += 1
            continue
        jira_diff = jira_changes(before, now)
        if local_changed is None:
            local_changed = False
        if jira_diff and local_changed:
            out["conflicts"].append({"key": key, "title": title, "jira_fields": jira_diff})
        elif jira_diff:
            out["changed_in_jira"].append({"key": key, "title": title, "jira_fields": jira_diff})
        elif local_changed:
            out["changed_locally"].append({"key": key, "title": title})
        else:
            in_sync += 1

    for key, issue in jira.items():
        if key not in by_key:
            out["only_in_jira"].append({"key": key, "summary": issue.get("summary")})

    needs = any(out[g] for g in ("changed_in_jira", "conflicts", "only_in_jira", "differs")) or \
        any(e.get("reason", "").startswith("Jira no longer") for e in out["only_local"]) or \
        any(e["local_change"] or not e["marked_locally"] for e in out["skipped_protected"])
    return {"backlog": str(backlog), "snapshot": snap is not None, "groups": out,
            "in_sync": in_sync, "needs_decision": needs}


def marked_locally(task, before, status_now):
    """True when the file and the snapshot both hold Jira's protected status for the task,
    which is what the Jira write guard and the backlog check read."""
    same = str(task.fields.get("status", "")).strip().lower() == status_now.lower()
    in_snapshot = before is None or str(before.get("status", "")).strip().lower() == status_now.lower()
    # parse() drops the lock from the title, so it is read from the heading line.
    return same and bool(task.lines) and LOCK in task.lines[0] and in_snapshot


def mark_block(lines, status):
    """One task's block, heading first, with `status` on its Status line and the lock in
    its heading. Lines inside a code fence are never touched."""
    out, fence, done = list(lines), False, False
    key_at = None
    if out and HEADING_RE.match(out[0]) and LOCK not in out[0]:
        out[0] = out[0].rstrip() + " " + LOCK
    for i, line in enumerate(out):
        if line.strip().startswith("```"):
            fence = not fence
            continue
        if fence:
            continue
        if KEY_LINE_RE.match(line) and key_at is None:
            key_at = i
        if STATUS_LINE_RE.match(line) and not done:
            out[i], done = f"**Status**: {status}", True
    if not done and key_at is not None:
        out.insert(key_at + 1, f"**Status**: {status}")
    return out


def protect(backlog, current_path, snapshot_path):
    path = Path(backlog)
    with path.open(encoding="utf-8", newline="") as f:
        text = f.read()
    eol = "\r\n" if "\r\n" in text else "\n"   # the file keeps its own line ending
    lines = text.splitlines()
    current = json.loads(Path(current_path).read_text(encoding="utf-8"))
    now = {i["key"]: i for i in current.get("issues", [])
           if str(i.get("status", "")).strip().lower() in PROTECTED}
    # The file's blocks, split as blocks_by_key splits them: a heading or a `---` outside
    # a code fence starts a new one.
    spans, start, key, fence = [], 0, None, False
    for i, line in enumerate(lines):
        if line.strip().startswith("```"):
            fence = not fence
            continue
        if fence:
            continue
        if HEADING_RE.match(line) or line.strip() == "---":
            spans.append((start, i, key))
            start, key = (i + 1 if line.strip() == "---" else i), None
            continue
        m = KEY_LINE_RE.match(line)
        if m:
            key = m.group(1)
    spans.append((start, len(lines), key))

    # Last block first: marking may add a Status line, which moves every line after it.
    marked = []
    for start, end, key in reversed(spans):
        if key not in now:
            continue
        status = str(now[key]["status"]).strip()
        new = mark_block(lines[start:end], status)
        if new != lines[start:end]:
            lines[start:end] = new
            if key not in [m["key"] for m in marked]:
                marked.insert(0, {"key": key, "status": status})
    if marked:
        with path.open("w", encoding="utf-8", newline="") as f:
            f.write(eol.join(lines) + (eol if text.endswith(("\n", "\r")) else ""))

    in_file = {s[2] for s in spans}
    in_snapshot, also_in_jira, no_block = [], [], []
    sp = Path(snapshot_path) if snapshot_path else None
    if sp is not None and sp.exists():
        snap = json.loads(sp.read_text(encoding="utf-8"))
        with_block = {i.get("key") for i in snap.get("issues", []) if i.get("local_block") is not None}
        no_block = sorted(k for k in now if k in in_file and k not in with_block)
        for issue in snap.get("issues", []):
            key = issue.get("key")
            if key not in now:
                continue
            status = str(now[key]["status"]).strip()
            if [f for f in jira_changes(issue, now[key]) if f != "status"]:
                also_in_jira.append(key)
            block = issue.get("local_block")
            new_block = None if block is None else normalise("\n".join(mark_block(block.splitlines(), status)))
            if issue.get("status") != status or new_block != block:
                issue["status"], issue["local_block"] = status, new_block
                in_snapshot.append(key)
        if in_snapshot:
            sp.write_text(json.dumps(snap, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return {"marked": marked, "marked_in_snapshot": in_snapshot,
            "snapshot": sp is not None and sp.exists(),
            "not_in_backlog": sorted(k for k in now if k not in in_file),
            "body_changed_in_jira": also_in_jira, "not_in_snapshot": no_block}


def refresh(backlog, snapshot_path, readback_path):
    lines = Path(backlog).read_text(encoding="utf-8").splitlines()
    blocks = blocks_by_key(lines)
    readback = json.loads(Path(readback_path).read_text(encoding="utf-8"))
    sp = Path(snapshot_path)
    snap = json.loads(sp.read_text(encoding="utf-8")) if sp.exists() else {"schema": 1, "issues": []}
    index = {i["key"]: n for n, i in enumerate(snap["issues"])}
    written = []
    for issue in readback.get("issues", []):
        entry = {f: issue.get(f) for f in ("key", "type", "status", "updated") + FIELDS[:-2]}
        entry["local_block"] = blocks.get(issue["key"])
        if issue["key"] in index:
            snap["issues"][index[issue["key"]]] = entry
        else:
            snap["issues"].append(entry)
        written.append(issue["key"])
    if readback.get("fetched_at"):
        snap["refreshed_at"] = readback["fetched_at"]
    sp.write_text(json.dumps(snap, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return {"refreshed": written, "without_block": [k for k in written if blocks.get(k) is None]}


def main(argv):
    try:
        if len(argv) in (3, 5) and argv[0] == "compare":
            snapshot = None
            if len(argv) == 5:
                if argv[3] != "--snapshot":
                    raise ValueError(f"unknown argument {argv[3]}")
                snapshot = argv[4]
            report = compare(argv[1], argv[2], snapshot)
            print(json.dumps(report, indent=2, ensure_ascii=False))
            if report.get("not_recognised"):
                return 3
            return 1 if report["needs_decision"] else 0
        if len(argv) in (3, 5) and argv[0] == "protect":
            snapshot = None
            if len(argv) == 5:
                if argv[3] != "--snapshot":
                    raise ValueError(f"unknown argument {argv[3]}")
                snapshot = argv[4]
            print(json.dumps(protect(argv[1], argv[2], snapshot), indent=2, ensure_ascii=False))
            return 0
        if len(argv) == 4 and argv[0] == "refresh":
            out = refresh(argv[1], argv[2], argv[3])
            print(json.dumps(out, indent=2))
            return 1 if out["without_block"] else 0
        raise ValueError("usage: compare_with_jira.py compare <jira-tasks.md> <.jira-current.json> "
                         "[--snapshot <.jira-snapshot.json>] | protect <jira-tasks.md> <.jira-current.json> "
                         "[--snapshot <.jira-snapshot.json>] | refresh <jira-tasks.md> "
                         "<.jira-snapshot.json> <read-back.json>")
    except (OSError, ValueError, KeyError, json.JSONDecodeError) as e:
        print(json.dumps({"error": str(e)}), file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
