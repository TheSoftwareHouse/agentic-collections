#!/usr/bin/env python3
"""Compare the local backlog with Jira before Gate 2, so a push never overwrites an
edit someone made in Jira since the import or the last push.

    compare_with_jira.py compare <jira-tasks.md> <.jira-current.json> [--snapshot <.jira-snapshot.json>]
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
                       Cancelled it is not sent
  differs              no snapshot: Jira and the block disagree, side unknown
  in_sync              count of tasks equal on both sides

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
            entry = {"key": key, "title": title, "status": status_now, "local_change": bool(changed)}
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
        any(e["local_change"] for e in out["skipped_protected"])
    return {"backlog": str(backlog), "snapshot": snap is not None, "groups": out,
            "in_sync": in_sync, "needs_decision": needs}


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
        if len(argv) == 4 and argv[0] == "refresh":
            out = refresh(argv[1], argv[2], argv[3])
            print(json.dumps(out, indent=2))
            return 1 if out["without_block"] else 0
        raise ValueError("usage: compare_with_jira.py compare <jira-tasks.md> <.jira-current.json> "
                         "[--snapshot <.jira-snapshot.json>] | refresh <jira-tasks.md> "
                         "<.jira-snapshot.json> <read-back.json>")
    except (OSError, ValueError, KeyError, json.JSONDecodeError) as e:
        print(json.dumps({"error": str(e)}), file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
