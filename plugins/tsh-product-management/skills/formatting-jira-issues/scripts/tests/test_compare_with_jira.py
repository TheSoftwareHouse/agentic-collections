#!/usr/bin/env python3
"""Tests for compare_with_jira.py: a snapshot from the import, Jira's state now with one
issue edited in Jira, and every other group — local change, both sides, gone from Jira,
new in Jira, now protected, whitespace only — plus the no-snapshot case and the refresh
after a push.

    python3 plugins/tsh-product-management/skills/formatting-jira-issues/scripts/tests/test_compare_with_jira.py
"""

import copy
import json
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parents[1]
COMPARE = SCRIPTS / "compare_with_jira.py"
CHECK = SCRIPTS.parents[1] / "orchestrating-business-analysis" / "scripts" / "check_backlog.py"


def block(n, key, title, description, criteria, status="To Do"):
    return f"""### Story 1.{n}: {title}

**Parent**: Gift cards
**Jira Key**: {key}
**Status**: {status}
**Priority**: High
**Labels**: `gift-cards`

**Description**:
```
{description}
```

**Acceptance Criteria**:
```
{criteria}
```

---

"""


STORIES = [
    (1, "ACME-11", "Customer buys a gift card", "As a customer, I want to buy a gift card.", "(/) The card is e-mailed within 5 minutes"),
    (2, "ACME-12", "Recipient redeems a gift card", "As a recipient, I want to redeem a card.", "(/) The balance is deducted at checkout"),
    (3, "ACME-13", "Customer checks the balance", "As a customer, I want to see the balance.", "(/) The balance page shows the amount left"),
    (4, "ACME-14", "Card expires", "As the shop, I want cards to expire after 12 months.", "(/) An expired card is rejected"),
    (5, "ACME-16", "Gift card terms", "As the client, I want the terms published.", "(/) The terms state the 12-month validity"),
    (6, "ACME-17", "Customer resends a card", "As a customer, I want to resend the e-mail.", "(/) The e-mail is sent again on request"),
]


def local_file(stories, extra=""):
    head = "# Gift cards - Jira Tasks\n\n### Epic: Gift cards\n\n**Jira Key**: ACME-10\n**Status**: To Do\n**Priority**: High\n\n" \
           "**Description**:\n```\nGift cards.\n```\n\n**Acceptance Criteria**:\n```\n(/) Cards can be bought\n```\n\n---\n\n"
    return head + "".join(block(*s) for s in stories) + extra


def jira_issue(n, key, title, description, criteria, status="To Do"):
    return {"key": key, "type": "Story", "status": status, "updated": "2026-11-20T10:00:00Z",
            "summary": title, "parent": "ACME-10", "priority": "High", "labels": ["gift-cards"],
            "description": description, "acceptance_criteria": criteria}


EPIC = {"key": "ACME-10", "type": "Epic", "status": "To Do", "updated": "2026-11-20T10:00:00Z",
        "summary": "Gift cards", "parent": None, "priority": "High", "labels": [],
        "description": "Gift cards.", "acceptance_criteria": "(/) Cards can be bought"}


class Compare(unittest.TestCase):
    def setUp(self):
        self.dir = Path(tempfile.mkdtemp(prefix="drift-"))
        self.backlog = self.dir / "jira-tasks.md"
        self.snapshot = self.dir / ".jira-snapshot.json"
        self.current = self.dir / ".jira-current.json"
        self.imported = [jira_issue(*s) for s in STORIES]
        self.backlog.write_text(local_file(STORIES), encoding="utf-8")
        self.snapshot.write_text(json.dumps({"schema": 1, "project": "ACME",
                                             "issues": [EPIC] + copy.deepcopy(self.imported)}), encoding="utf-8")
        r = subprocess.run([sys.executable, str(CHECK), "snapshot", self.backlog, self.snapshot], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def tearDown(self):
        shutil.rmtree(self.dir, ignore_errors=True)

    def run_compare(self, issues, missing=(), snapshot=True):
        self.current.write_text(json.dumps({"fetched_at": "2026-12-01T09:00:00Z", "missing": list(missing),
                                            "issues": [EPIC] + issues}), encoding="utf-8")
        args = [sys.executable, str(COMPARE), "compare", self.backlog, self.current]
        if snapshot:
            args += ["--snapshot", self.snapshot]
        r = subprocess.run(args, capture_output=True, text=True)
        return r.returncode, (json.loads(r.stdout) if r.stdout.strip() else None), r.stderr

    def keys(self, report, group):
        return [e.get("key") for e in report["groups"][group]]

    def test_nothing_changed(self):
        code, report, _ = self.run_compare(copy.deepcopy(self.imported))
        self.assertEqual(code, 0, report)
        self.assertEqual(report["in_sync"], 7)

    def test_every_group(self):
        now = copy.deepcopy(self.imported)
        now[0]["description"] = "As a customer, I want to buy a gift card for a friend."   # ACME-11 edited in Jira
        now[2]["acceptance_criteria"] = "(/) The balance page shows the amount and the expiry"  # ACME-13 both
        now[4]["status"] = "Done"                                                          # ACME-16 now protected
        now[5]["description"] = now[5]["description"] + "   \n"                             # ACME-17 whitespace only
        del now[3]                                                                         # ACME-14 gone from Jira
        now.append(jira_issue(7, "ACME-15", "Gift card for staff", "Staff can buy cards.", "(/) Staff pay half"))
        text = self.backlog.read_text(encoding="utf-8")
        text = text.replace("(/) The balance is deducted at checkout", "(/) The balance is deducted at checkout, to the cent")  # ACME-12 local
        text = text.replace("(/) The balance page shows the amount left", "(/) The balance page shows the amount left in EUR")  # ACME-13 both
        text = text.replace("(/) The terms state the 12-month validity", "(/) The terms state the 24-month validity")  # ACME-16 local
        text += "### Story 1.8: Gift card for corporate clients\n\n**Parent**: Gift cards\n**Jira Key**: —\n**Status**: —\n\n**Acceptance Criteria**:\n```\n(/) Invoices are issued\n```\n"
        self.backlog.write_text(text, encoding="utf-8")
        code, report, _ = self.run_compare(now, missing=["ACME-14"])
        self.assertEqual(code, 1)
        self.assertEqual(self.keys(report, "changed_in_jira"), ["ACME-11"])
        self.assertEqual(report["groups"]["changed_in_jira"][0]["jira_fields"], ["description"])
        self.assertEqual(self.keys(report, "changed_locally"), ["ACME-12"])
        self.assertEqual(self.keys(report, "conflicts"), ["ACME-13"])
        self.assertEqual(self.keys(report, "only_in_jira"), ["ACME-15"])
        self.assertIn("ACME-14", self.keys(report, "only_local"))
        self.assertIn("not created in Jira yet", [e["reason"] for e in report["groups"]["only_local"]])
        skipped = report["groups"]["skipped_protected"]
        self.assertEqual([e["key"] for e in skipped], ["ACME-16"])
        self.assertTrue(skipped[0]["local_change"])
        self.assertEqual(skipped[0]["message"], "In Jira it is now Done; your local change will go as a Changelog entry.")
        self.assertEqual(skipped[0]["route"], "changelog")
        self.assertNotIn("ACME-17", json.dumps(report["groups"]), "a whitespace difference is not drift")

    def test_a_cancelled_task_with_a_local_change_is_not_sent(self):
        now = copy.deepcopy(self.imported)
        now[4]["status"] = "Cancelled"
        self.backlog.write_text(self.backlog.read_text(encoding="utf-8").replace(
            "The terms state the 12-month validity", "The terms state the 24-month validity"), encoding="utf-8")
        code, report, _ = self.run_compare(now)
        entry = report["groups"]["skipped_protected"][0]
        self.assertEqual((code, entry["route"]), (1, "refused"))
        self.assertEqual(entry["message"], "Skipped: in Jira it is now Cancelled; your local change will not be sent.")

    def test_a_local_change_alone_needs_no_decision(self):
        self.backlog.write_text(self.backlog.read_text(encoding="utf-8").replace(
            "within 5 minutes", "within 2 minutes"), encoding="utf-8")
        code, report, _ = self.run_compare(copy.deepcopy(self.imported))
        self.assertEqual((code, self.keys(report, "changed_locally")), (0, ["ACME-11"]))

    def test_a_list_inside_a_field_does_not_hide_a_local_change(self):
        # "## " is a nested numbered list in Jira markup, not a heading.
        text = self.backlog.read_text(encoding="utf-8")
        first = text.index("**Description**:\n```\n", text.index("ACME-11"))
        text = text[:first] + "**Description**:\n```\n# Rule\n## sub-rule\n" + text[first + len("**Description**:\n```\n"):]
        self.backlog.write_text(text, encoding="utf-8")
        r = subprocess.run([sys.executable, str(CHECK), "snapshot", self.backlog, self.snapshot], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.backlog.write_text(text.replace("within 5 minutes", "within 2 minutes"), encoding="utf-8")
        code, report, _ = self.run_compare(copy.deepcopy(self.imported))
        self.assertIn("ACME-11", self.keys(report, "changed_locally"))

    def test_now_protected_without_a_local_change_is_still_listed(self):
        now = copy.deepcopy(self.imported)
        now[4]["status"] = "PO APPROVE"
        code, report, _ = self.run_compare(now)
        self.assertEqual(code, 0)
        self.assertEqual(report["groups"]["skipped_protected"][0]["local_change"], False)

    def test_now_protected_and_unchanged_without_a_snapshot_has_no_local_change(self):
        # parent and type are not in a block's local view, so they must not count as a change.
        now = copy.deepcopy(self.imported)
        now[0]["status"] = "Done"
        code, report, _ = self.run_compare(now, snapshot=False)
        self.assertEqual(code, 0, report)
        entry = report["groups"]["skipped_protected"][0]
        self.assertEqual((entry["key"], entry["local_change"]), ("ACME-11", False))
        self.assertNotIn("message", entry)

    def test_a_key_missing_from_the_snapshot_is_compared_on_the_block_alone(self):
        now = copy.deepcopy(self.imported)
        now[0]["status"] = "Done"
        snap = json.loads(self.snapshot.read_text(encoding="utf-8"))
        snap["issues"] = [i for i in snap["issues"] if i["key"] != "ACME-11"]
        self.snapshot.write_text(json.dumps(snap), encoding="utf-8")
        code, report, _ = self.run_compare(now)
        self.assertEqual(code, 0, report)
        self.assertFalse(report["groups"]["skipped_protected"][0]["local_change"])

    def test_without_a_snapshot_every_difference_has_an_unknown_side(self):
        now = copy.deepcopy(self.imported)
        now[0]["description"] = "As a customer, I want to buy a gift card for a friend."
        code, report, _ = self.run_compare(now, snapshot=False)
        self.assertEqual(code, 1)
        self.assertFalse(report["snapshot"])
        self.assertEqual(self.keys(report, "differs"), ["ACME-11"])
        self.assertEqual(report["groups"]["changed_in_jira"], [])
        self.assertEqual(report["in_sync"], 6, "identical issues are in sync even without a snapshot")

    def test_refresh_after_a_push_starts_the_next_comparison_from_it(self):
        self.backlog.write_text(self.backlog.read_text(encoding="utf-8").replace(
            "within 5 minutes", "within 2 minutes"), encoding="utf-8")
        pushed = copy.deepcopy(self.imported[0])
        pushed["acceptance_criteria"] = "(/) The card is e-mailed within 2 minutes"
        readback = self.dir / "read-back.json"
        readback.write_text(json.dumps({"fetched_at": "2026-12-01T10:00:00Z", "issues": [pushed]}), encoding="utf-8")
        r = subprocess.run([sys.executable, str(COMPARE), "refresh", self.backlog, self.snapshot, readback],
                           capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        now = copy.deepcopy(self.imported)
        now[0] = pushed
        code, report, _ = self.run_compare(now)
        self.assertEqual((code, report["in_sync"]), (0, 7), report)

    def test_refresh_creates_a_snapshot_when_there_is_none(self):
        self.snapshot.unlink()
        readback = self.dir / "read-back.json"
        readback.write_text(json.dumps({"issues": [EPIC] + copy.deepcopy(self.imported)}), encoding="utf-8")
        r = subprocess.run([sys.executable, str(COMPARE), "refresh", self.backlog, self.snapshot, readback],
                           capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        snap = json.loads(self.snapshot.read_text(encoding="utf-8"))
        self.assertTrue(all(i["local_block"] for i in snap["issues"]))
        self.assertEqual(self.run_compare(copy.deepcopy(self.imported))[0], 0)

    def test_a_backlog_in_an_unknown_format_is_not_compared(self):
        # Without this, every issue would be "only in Jira" and nothing local would show.
        self.backlog.write_text("# Gift cards\n\n## ACME-11 Buy a gift card\n\n**Jira Key**: ACME-11\n",
                                encoding="utf-8")
        code, report, _ = self.run_compare(copy.deepcopy(self.imported))
        self.assertEqual(code, 3, report)
        self.assertIsNone(report["groups"])
        self.assertIn("format not recognised", report["not_recognised"][0]["reason"])

    def test_bad_input_exits_2(self):
        r = subprocess.run([sys.executable, str(COMPARE), "compare", self.backlog], capture_output=True, text=True)
        self.assertEqual(r.returncode, 2)
        extracted = self.dir / "extracted-tasks.md"
        extracted.write_text("# Tasks\n\n## Epic 1: X\n\n### Story 1.1: Y\n\n- [ ] GIVEN a WHEN b THEN c\n", encoding="utf-8")
        self.current.write_text(json.dumps({"issues": []}), encoding="utf-8")
        r = subprocess.run([sys.executable, str(COMPARE), "compare", extracted, self.current], capture_output=True, text=True)
        self.assertEqual(r.returncode, 2, "only jira-tasks.md holds Jira issues")


if __name__ == "__main__":
    unittest.main()
