#!/usr/bin/env python3
"""Check a workshop backlog before Gate 1 and Gate 2, so a gate rests on checks a
script decided rather than on how sure the model sounds.

    check_backlog.py check <backlog.md> [--questions <register.md> ...] [--snapshot <.jira-snapshot.json>]
    check_backlog.py snapshot <jira-tasks.md> <.jira-snapshot.json>

`check` reads `extracted-tasks.md` (before Gate 1) or `jira-tasks.md` (before Gate 2)
and prints one JSON report. Findings come in two kinds:

  blocking  mechanically decidable and always wrong; the gate is not asked while one
            stands:
            - a story with no acceptance criteria;
            - numbered criteria with a gap or a repeated number, or one criterion
              written twice in a story;
            - a question ID (Q-001) that no given register holds — the default Q-NNN
              form only: a project that chose another prefix gets no such check;
            - a reference that resolves to nothing: a relative link to a missing file,
              "Story 1.4" or "Epic 3" absent from the backlog, a Parent naming no epic;
            - in jira-tasks.md, a Description or Acceptance Criteria field over 32,767
              characters, Jira's limit for a text field;
            - with a snapshot, a change to a task whose status was protected at import
              (Done, Cancelled, PO APPROVE), or its removal. The one change allowed is
              a new Changelog entry (`h2. Changelog`) on a Done or PO APPROVE task,
              with the rest of the task untouched: it is advisory, because the push
              reopens the issue and Gate 2 must name it.
  advisory  heuristics over wording; listed at the gate, never failing it. Whether a
            criterion carries one behaviour is the quality reviewer's call (Pass L), not
            a pattern's: a pattern over "and" raised dozens of false alarms per backlog.
            - a vague word where a number belongs ("fast", "user-friendly");
            - a story with no error or boundary path;
            - an open marker ("TBD", "to be confirmed") with no question ID;
            - a question ID whose card is already closed;
            - a field over 32,000 characters, close to Jira's limit.

A check that cannot run says so under "skipped", never as passing: no register given,
no snapshot given or none at the path given, criteria not written in English (the
wording heuristics are English only).

A backlog the script cannot read is never passed, and blocked only by what it can
still check. When it finds no story heading (`### Story 1.2: <title>`), it runs no
story, reference or question check — they would report every reference as broken —
and says "format not recognised"; the protected-task check reads the snapshot's keys,
needs no story heading and still runs, so a changed protected task blocks first. The
Jira field check runs only on the epic and story blocks it can read. When the backlog
cites a question ID in another form than Q-NNN, such as OQ-3 or Q-12, the
register cannot be checked for it: those IDs are named, "format not recognised", and
are never treated as unknown. Either way the report carries `not_recognised` and the
exit is 3, so the gate asks the person instead of passing or stopping on a guess.

`snapshot` completes the import snapshot: for every issue in the snapshot it records
the task's block as `jira-tasks.md` holds it right after the import, so a later check
can tell what changed locally. The rest of the snapshot is written at import from what
Jira returned.

Exit 0 = no blocking finding, 1 = blocking findings, 2 = the script itself failed,
3 = no blocking finding, but part of the backlog is in a format not recognised.
Standard library only.
"""

import json
import re
import sys
from pathlib import Path

PROTECTED = ("done", "cancelled", "canceled", "po approve")
JIRA_TEXT_LIMIT = 32767
JIRA_TEXT_MARGIN = 32000
QUESTION_RE = re.compile(r"\bQ-\d{3,}\b")
# A question ID in some other form: OQ-3, Q-12. A quarter ("Q1") has no hyphen, and a Jira
# key of a project whose key merely ends in Q (HQ-7, FAQ-1) is not a question.
OTHER_QUESTION_RE = re.compile(r"\b(?:OQ|Q)-\d+\b")
JIRA_KEY_FIELD_RE = re.compile(r"^\*\*Jira Key\*\*:\s*([A-Z][A-Z0-9]+-\d+)\s*$")
NOT_RECOGNISED = "format not recognised"
STORY_REF_RE = re.compile(r"\bStory (\d+\.\d+)\b")
EPIC_REF_RE = re.compile(r"\bEpic (\d+)\b")
LINK_RE = re.compile(r"\[[^\]]*\]\(\s*([^()\s]+)\s*\)")
CODE_SPAN_RE = re.compile(r"(`+)(?!`).*?(?<!`)\1(?!`)")
FIELD_RE = re.compile(r"^\*\*([^*]+)\*\*:\s*(.*)$")
NUMBERED_RE = re.compile(r"^\s*(?:\d+\.|#)\s+(.*)$")
NUMBER_RE = re.compile(r"^\s*(\d+)\.\s+")
BULLET_RE = re.compile(r"^\s*(?:[-*]\s+(?:\[[ xX]\]\s+)?|\(/\)\s+)(.*)$")
# Inside a Jira field: a group heading (h4.) and a nested list item (** or ##) are not
# criteria of their own; they belong to the group or the criterion above them.
JIRA_NOT_CRITERION = re.compile(r"^\s*(?:h[1-6]\.\s|\*\*\s|##\s)")
OPEN_MARKER_RE = re.compile(r"\b(TBD|TBC|to be confirmed|to be decided)\b", re.I)
VAGUE = ("fast", "faster", "quick", "quickly", "slow", "easy", "easily", "simple", "simply",
         "intuitive", "user-friendly", "friendly", "seamless", "seamlessly", "robust",
         "appropriate", "appropriately", "reasonable", "efficient", "efficiently",
         "responsive", "timely", "soon", "flexible", "scalable", "reliable", "adequate",
         "sufficient", "optimal", "many", "few", "several", "various", "large", "small")
VAGUE_RE = re.compile(r"\b(" + "|".join(re.escape(w) for w in VAGUE) + r")\b", re.I)
ERROR_RE = re.compile(r"\b(error|invalid|fail\w*|reject\w*|refus\w*|denied|deny|declin\w*|"
                      r"cancel\w*|cannot|can't|not|no|never|unable|unavailable|insufficient|"
                      r"wrong|expired|missing|timeout|times out|blocked|limit|exceed\w*|empty|"
                      r"duplicate)\b", re.I)
ENGLISH_RE = re.compile(r"\b(the|is|are|a|an|to|when|then|given|and|of)\b", re.I)


class Task:
    def __init__(self, kind, ident, title, line):
        self.kind, self.ident, self.title, self.line = kind, ident, title, line
        self.fields, self.criteria, self.criteria_lines = {}, [], []
        self.criteria_found, self.fences, self.lines = False, {}, []


def strip_code(text):
    return CODE_SPAN_RE.sub("", text)


def parse(path):
    """Tasks of an extracted-tasks.md or jira-tasks.md file, in order."""
    text = path.read_text(encoding="utf-8")
    lines = text.splitlines()
    fmt = "jira" if "**Jira Key**" in text or path.name.startswith("jira-tasks") else "extracted"
    tasks, epics, cur, field, fence = [], {}, None, None, None
    epic_re = re.compile(r"^## Epic (\d+):\s*(.+?)\s*$") if fmt == "extracted" else \
        re.compile(r"^###\s+Epic:\s*(.+?)\s*(?:🔒)?\s*$")
    story_re = re.compile(r"^###\s+Story (\d+\.\d+):\s*(.+?)\s*(?:🔒)?\s*$")
    for no, line in enumerate(lines, 1):
        if fence is not None:
            if line.strip().startswith("```"):
                cur.fences[fence] = "\n".join(cur.fences[fence])
                fence = None
            else:
                cur.fences[fence].append(line)
                cur.lines.append(line)
                if field == "acceptance criteria" and line.strip() and not JIRA_NOT_CRITERION.match(line):
                    cur.criteria.append(line.strip())
                    cur.criteria_lines.append(no)
            continue
        m_epic, m_story = epic_re.match(line), story_re.match(line)
        if m_epic or m_story or line.startswith("## ") or (fmt == "jira" and line.startswith("### ")):
            cur, field = None, None
            if m_epic:
                if fmt == "extracted":
                    epics[m_epic.group(2).lower()] = m_epic.group(1)
                    epics[m_epic.group(1)] = m_epic.group(1)
                    cur = Task("epic", m_epic.group(1), m_epic.group(2), no)
                else:
                    epics[m_epic.group(1).lower()] = m_epic.group(1)
                    cur = Task("epic", None, m_epic.group(1), no)
                tasks.append(cur)
            elif m_story:
                cur = Task("story", m_story.group(1), m_story.group(2), no)
                tasks.append(cur)
            if cur:
                cur.lines.append(line)
            continue
        if cur is None:
            continue
        cur.lines.append(line)
        m_field = FIELD_RE.match(line)
        if m_field:
            field = m_field.group(1).strip().lower()
            cur.fields[field] = m_field.group(2).strip()
            if field == "acceptance criteria":
                cur.criteria_found = True
            continue
        if line.strip().startswith("```") and field:
            fence = field
            cur.fences[fence] = []
            continue
        listed = (NUMBERED_RE.match(line) or BULLET_RE.match(line)) and not line[:1].isspace()
        if listed and (field == "acceptance criteria"
                       or (not cur.criteria_found and re.search(r"\bGIVEN\b", line))):
            cur.criteria.append(line.strip())
            cur.criteria_lines.append(no)
    if fence is not None:
        raise ValueError(f"{path}: a code fence opened in {cur.title} is never closed")
    return fmt, tasks, epics, lines


def register_ids(paths):
    """(open IDs, closed IDs) from the given registers."""
    open_ids, closed_ids = set(), set()
    for p in paths:
        text = Path(p).read_text(encoding="utf-8")
        closed_part = text.split("## Closed", 1)[1] if "## Closed" in text else ""
        closed_part = closed_part.split("\n## ", 1)[0]
        open_part = text.split("## Closed", 1)[0]
        for m in re.finditer(r"^\|\s*(Q-\d{3,})\s*\|", closed_part, re.M):
            closed_ids.add(m.group(1))
        for m in re.finditer(r"^(?:####\s+(Q-\d{3,})\b|\|\s*(Q-\d{3,})\s*\|)", open_part, re.M):
            open_ids.add(m.group(1) or m.group(2))
    return open_ids, closed_ids


CHANGELOG_RE = re.compile(r"^\s*h2\.\s*Changelog\s*$", re.I)
REOPENABLE = ("done", "po approve")


def split_changelog(block):
    """(the block without its Changelog section, the section). The section counts only
    inside the Description field's code fence, from its heading to the fence's end, so it
    is always the last part of the Description. An `h2. Changelog` line anywhere else — in
    the Acceptance Criteria, after a fence — stays part of the body, and a change there
    blocks like any other. Blank lines just before the Description's closing fence are
    dropped on both sides, so a delivered Description that ends with one still takes an
    entry."""
    lines = block.splitlines()
    desc = next((i for i, l in enumerate(lines) if re.match(r"^\*\*Description\*\*:", l)), None)
    open_at = next((i for i in range(desc + 1, len(lines)) if lines[i].strip().startswith("```")), None) \
        if desc is not None else None
    close_at = next((i for i in range(open_at + 1, len(lines)) if lines[i].strip().startswith("```")), None) \
        if open_at is not None else None
    if close_at is None:
        return normalise(block), ""
    start = next((i for i in range(open_at + 1, close_at) if CHANGELOG_RE.match(lines[i])), None)
    head = lines[:close_at if start is None else start]
    while head and not head[-1].strip():
        head.pop()
    body = normalise("\n".join(head + lines[close_at:]))
    return body, ("" if start is None else normalise("\n".join(lines[start:close_at])))


def new_entries(log_then, log_now):
    """True when log_now is log_then with one or more whole entries added after it, each
    opening with an `h3.` line: an existing entry is never edited, and a bare heading with
    no entry is no change."""
    if log_then:
        if not log_now.startswith(log_then + "\n"):
            return False
        added = log_now[len(log_then):]
    else:
        lines = log_now.splitlines()
        if not lines or not CHANGELOG_RE.match(lines[0]):
            return False
        added = "\n".join(lines[1:])
    first = next((l for l in added.splitlines() if l.strip()), None)
    return first is not None and first.strip().startswith("h3.")


def normalise(block):
    return "\n".join(l.rstrip() for l in block.strip("\n").splitlines()).strip()


def blocks_by_key(lines, repeated=None):
    """{Jira key: block text} for jira-tasks.md, a block running from one heading to the next.

    Only a heading or a `---` outside a code fence starts a new block. Inside a Jira field
    `#` and `##` are a numbered list and `----` a rule, so a line such as "## sub-rule" in
    a Description is part of the task, and whatever follows it is still compared.

    A key that heads more than one block is added to `repeated`: only its last block is
    kept, so the others would never be compared."""
    out, cur, key, fence = {}, [], None, False
    def close():
        if key:
            if key in out and repeated is not None and key not in repeated:
                repeated.append(key)
            out[key] = normalise("\n".join(cur))
    for line in lines:
        if line.strip().startswith("```"):
            fence = not fence
            cur.append(line)
            continue
        if not fence and (re.match(r"^#{2,4}\s", line) or line.strip() == "---"):
            close()
            cur, key = [], None
            if line.strip() == "---":
                continue
        cur.append(line)
        m = None if fence else re.match(r"^\*\*Jira Key\*\*:\s*([A-Z][A-Z0-9]+-\d+)\s*$", line)
        if m:
            key = m.group(1)
    close()
    return out


def check(backlog, questions, snapshot):
    path = Path(backlog)
    fmt, tasks, epics, lines = parse(path)
    blocking, advisory, skipped = [], [], []

    def add(kind, check_name, where, line, message):
        (blocking if kind == "blocking" else advisory).append(
            {"check": check_name, "where": where, "line": line, "message": message})

    stories = [t for t in tasks if t.kind == "story"]
    if not stories:
        # Story, reference and question checks would report every reference as broken,
        # so they do not run. The Jira field and protected-task checks need no story
        # heading and still run: a changed Done task blocks whatever the headings say.
        skipped.append({"check": "backlog-format",
                        "reason": f"{NOT_RECOGNISED}: no story heading of the form "
                                  "`### Story 1.2: <title>` was found, so no story, reference or "
                                  "question check ran"})
    ref_lines = lines if stories else []
    story_ids = {t.ident for t in stories}
    for t in stories:
        where = f"Story {t.ident}"
        if not t.criteria:
            add("blocking", "no-acceptance-criteria", where, t.line,
                f"Story {t.ident} ({t.title}) has no acceptance criteria.")
            continue
        numbers = [int(NUMBER_RE.match(c).group(1)) for c in t.criteria if NUMBER_RE.match(c)]
        if numbers and numbers != list(range(1, len(numbers) + 1)):
            add("blocking", "criterion-numbering", where, t.criteria_lines[0],
                f"Criteria are numbered {numbers}; expected 1 to {len(numbers)} with no gap or repeat.")
        seen = {}
        for c, no in zip(t.criteria, t.criteria_lines):
            body = (NUMBERED_RE.match(c) or BULLET_RE.match(c))
            body = (body.group(1) if body else c).strip().lower()
            if body in seen:
                add("blocking", "duplicate-criterion", where, no,
                    f"The same criterion appears twice (lines {seen[body]} and {no}).")
            seen.setdefault(body, no)

    for t in tasks:
        if fmt != "jira":
            break
        for name, text in t.fences.items():
            size = len(text)
            where = f"Story {t.ident}" if t.ident else f"Epic {t.title}"
            if size > JIRA_TEXT_LIMIT:
                add("blocking", "jira-field-too-long", where, t.line,
                    f"{name.title()} is {size} characters; Jira accepts at most {JIRA_TEXT_LIMIT}.")
            elif size > JIRA_TEXT_MARGIN:
                add("advisory", "jira-field-near-limit", where, t.line,
                    f"{name.title()} is {size} characters, close to Jira's {JIRA_TEXT_LIMIT}.")
        parent = t.fields.get("parent")
        if t.kind == "story" and parent and parent not in ("—", "-") and parent.lower() not in epics:
            add("blocking", "dangling-reference", f"Story {t.ident}", t.line,
                f"Parent \"{parent}\" names no epic in this backlog.")

    in_heading = re.compile(r"^#{2,4}\s")
    fence_open = False
    for no, raw in enumerate(ref_lines, 1):
        if raw.strip().startswith("```"):
            fence_open = not fence_open
        line = strip_code(raw)
        if in_heading.match(line):
            continue
        for m in STORY_REF_RE.finditer(line):
            if m.group(1) not in story_ids:
                add("blocking", "dangling-reference", f"line {no}", no,
                    f"Story {m.group(1)} is referred to but not in this backlog.")
        if fmt == "extracted":
            for m in EPIC_REF_RE.finditer(line):
                if m.group(1) not in epics:
                    add("blocking", "dangling-reference", f"line {no}", no,
                        f"Epic {m.group(1)} is referred to but not in this backlog.")
        if not fence_open:
            for m in LINK_RE.finditer(line):
                target = m.group(1).split("#", 1)[0]
                if not target or re.match(r"^[a-z]+:", target):
                    continue
                if not (path.parent / target).exists():
                    add("blocking", "dangling-reference", f"line {no}", no,
                        f"The link to {target} resolves to nothing.")
        if OPEN_MARKER_RE.search(line) and not QUESTION_RE.search(line):
            add("advisory", "open-marker-without-question", f"line {no}", no,
                "An open marker names no question; cite the card, or settle it.")

    cited = {(m.group(0), no) for no, l in enumerate(ref_lines, 1) for m in QUESTION_RE.finditer(l)}
    jira_keys = {m.group(1) for l in lines for m in [JIRA_KEY_FIELD_RE.match(l)] if m}
    other = sorted({(m.group(0), no) for no, l in enumerate(ref_lines, 1) for m in OTHER_QUESTION_RE.finditer(l)
                    if not QUESTION_RE.fullmatch(m.group(0)) and m.group(0) not in jira_keys},
                   key=lambda x: x[1])
    if other:
        named = ", ".join(f"{qid} (line {no})" for qid, no in other[:10]) + (" and more" if len(other) > 10 else "")
        skipped.append({"check": "unknown-question",
                        "reason": f"{NOT_RECOGNISED}: {named} are not Q-NNN IDs, so no register was "
                                  "checked for them"})
    if cited:
        if not questions:
            skipped.append({"check": "unknown-question",
                            "reason": "the backlog cites question IDs and no register was given"})
        else:
            open_ids, closed_ids = register_ids(questions)
            for qid, no in sorted(cited, key=lambda x: x[1]):
                if qid in closed_ids:
                    add("advisory", "closed-question-cited", f"line {no}", no,
                        f"{qid} is closed; cite what now carries its answer.")
                elif qid not in open_ids:
                    add("blocking", "unknown-question", f"line {no}", no,
                        f"{qid} is in no question register given.")

    criteria = [c for t in stories for c in t.criteria]
    english = criteria and sum(bool(ENGLISH_RE.search(c)) for c in criteria) * 2 >= len(criteria)
    if criteria and not english:
        skipped.append({"check": "wording-heuristics",
                        "reason": "the criteria are not written in English"})
    elif english:
        for t in stories:
            for c, no in zip(t.criteria, t.criteria_lines):
                if VAGUE_RE.search(c) and not re.search(r"\d", c):
                    add("advisory", "vague-word", f"Story {t.ident}", no,
                        f"\"{VAGUE_RE.search(c).group(0)}\" where a number may belong.")
            if t.criteria and not any(ERROR_RE.search(c) for c in t.criteria):
                add("advisory", "no-error-path", f"Story {t.ident}", t.line,
                    "No criterion covers an error, a refusal or a boundary.")

    if snapshot is None:
        skipped.append({"check": "protected-task-changed", "reason": "no import snapshot given"})
    elif fmt != "jira":
        skipped.append({"check": "protected-task-changed", "reason": "only jira-tasks.md has Jira tasks"})
    elif not Path(snapshot).is_file():
        # The documented Gate 2 command always passes --snapshot; a backlog never imported
        # from Jira has none, which is no snapshot, not a broken run.
        skipped.append({"check": "protected-task-changed",
                        "reason": f"no import snapshot at {snapshot}: the backlog was never imported"})
    else:
        snap = json.loads(Path(snapshot).read_text(encoding="utf-8"))
        repeated = []
        current = blocks_by_key(lines, repeated)
        for issue in snap.get("issues", []):
            if str(issue.get("status", "")).strip().lower() not in PROTECTED:
                continue
            key, before = issue.get("key"), issue.get("local_block")
            if key in repeated:
                add("blocking", "protected-task-changed", key, None,
                    f"{key} had a protected status ({issue['status']}) at import and now heads more than "
                    "one block in the backlog. Keep one block per Jira key.")
            elif before is None:
                skipped.append({"check": "protected-task-changed",
                                "reason": f"{key} has no local_block in the snapshot; run `snapshot` after import"})
            elif key not in current:
                add("blocking", "protected-task-changed", key, None,
                    f"{key} had a protected status ({issue['status']}) at import and is gone from the backlog.")
            elif current[key] != normalise(before):
                status = str(issue.get("status", "")).strip().lower()
                body_now, log_now = split_changelog(current[key])
                body_then, log_then = split_changelog(before)
                if status in REOPENABLE and body_now == body_then and new_entries(log_then, log_now):
                    add("advisory", "reopen-by-changelog", key, None,
                        f"{key} ({issue['status']}) has a new Changelog entry: the push moves it to To Do "
                        f"with a comment, and the Gate 2 row must end with `reopen {key}` as an item of its own.")
                else:
                    add("blocking", "protected-task-changed", key, None,
                        f"{key} had a protected status ({issue['status']}) at import and has been changed "
                        "locally. Only a new Changelog entry may change a Done or PO APPROVE task; "
                        "a Cancelled one takes no change.")

    return report(path, fmt, stories, blocking, advisory, skipped)


def report(path, fmt, stories, blocking, advisory, skipped):
    not_recognised = [s for s in skipped if s["reason"].startswith(NOT_RECOGNISED)]
    return {"file": str(path), "format": fmt,
            "summary": {"stories": len(stories), "blocking": len(blocking), "advisory": len(advisory),
                        "not_recognised": len(not_recognised)},
            "blocking": blocking, "advisory": advisory, "skipped": skipped,
            "not_recognised": not_recognised}


def record_blocks(backlog, snapshot):
    lines = Path(backlog).read_text(encoding="utf-8").splitlines()
    current = blocks_by_key(lines)
    snap_path = Path(snapshot)
    snap = json.loads(snap_path.read_text(encoding="utf-8"))
    missing = []
    for issue in snap.get("issues", []):
        if issue.get("key") in current:
            issue["local_block"] = current[issue["key"]]
        else:
            missing.append(issue.get("key"))
    snap_path.write_text(json.dumps(snap, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return {"recorded": len(snap.get("issues", [])) - len(missing), "missing": missing}


def main(argv):
    try:
        if len(argv) >= 2 and argv[0] == "check":
            args, questions, snapshot, i = argv[1:], [], None, 0
            backlog = args[0]
            rest = args[1:]
            while i < len(rest):
                if rest[i] == "--questions" and i + 1 < len(rest):
                    questions.append(rest[i + 1]); i += 2
                elif rest[i] == "--snapshot" and i + 1 < len(rest):
                    snapshot = rest[i + 1]; i += 2
                else:
                    raise ValueError(f"unknown argument {rest[i]}")
            result = check(backlog, questions, snapshot)
            print(json.dumps(result, indent=2, ensure_ascii=False))
            return 1 if result["blocking"] else 3 if result["not_recognised"] else 0
        if len(argv) == 3 and argv[0] == "snapshot":
            out = record_blocks(argv[1], argv[2])
            print(json.dumps(out, indent=2))
            return 1 if out["missing"] else 0
        raise ValueError("usage: check_backlog.py check <backlog.md> [--questions <register.md> ...] "
                         "[--snapshot <.jira-snapshot.json>] | snapshot <jira-tasks.md> <.jira-snapshot.json>")
    except (OSError, ValueError, KeyError, json.JSONDecodeError) as e:
        print(json.dumps({"error": str(e)}), file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
