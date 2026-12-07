#!/usr/bin/env python3
"""Tests for check_backlog.py: one clean backlog in each format, one fixture per
blocking finding, the advisory heuristics, what is skipped, and the exit codes.

    python3 plugins/tsh-product-management/skills/orchestrating-business-analysis/scripts/tests/test_check_backlog.py
"""

import json
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "check_backlog.py"

EXTRACTED = """# Gift cards - Extracted Tasks

## Epic 1: Buy a gift card

### Story 1.1: Customer buys a gift card

**User Story**: As a customer, I want to buy a gift card so that I can give it away.

**Source**: workshop 2026-11-20

**Acceptance Criteria**:
- [ ] GIVEN the shop WHEN the customer picks 25, 50 or 100 EUR and pays THEN the card is e-mailed within 5 minutes
- [ ] GIVEN a failed payment WHEN the customer pays THEN no card is sent and the error is shown

**Priority**: High

### Story 1.2: Recipient redeems a gift card

**User Story**: As a recipient, I want to redeem a card at checkout so that I pay less.

**Source**: workshop 2026-11-20

**Acceptance Criteria**:
- [ ] GIVEN a valid card WHEN it is applied at checkout THEN the balance is deducted
- [ ] GIVEN an expired card WHEN it is applied THEN it is rejected with the reason

**Priority**: High

## Dependencies

| Task | Depends On | Type | Notes |
|------|-----------|------|-------|
| Story 1.2 | Story 1.1 | Blocked by | a card must exist first |
"""

JIRA = """# Gift cards - Jira Tasks

### Epic: Gift cards

**Jira Key**: ACME-10
**Status**: To Do
**Priority**: High

**Description**:
```
h2. Overview

Customers buy and redeem digital gift cards.
```

**Acceptance Criteria**:
```
(/) A customer can buy a gift card
```

---

### Story 1.1: Customer buys a gift card

**Parent**: Gift cards
**Jira Key**: ACME-11
**Status**: To Do
**Priority**: High

**Description**:
```
h2. User Story

As a customer, I want to buy a gift card so that I can give it away.
```

**Acceptance Criteria**:
```
(/) The card is e-mailed within 5 minutes of payment
(/) A failed payment sends no card and shows the error
```

---

### Story 1.2: Gift card terms 🔒

**Parent**: Gift cards
**Jira Key**: ACME-12
**Status**: Done
**Priority**: Medium

**Description**:
```
h2. User Story

As the client, I want the terms published so that customers know the rules.
```

**Acceptance Criteria**:
```
(/) The terms page states the 12-month validity
(/) An expired card is rejected with the reason
```
"""

REGISTER = """# Open questions

## Open

| ID | Question | Section | Blocks | Status |
| --- | --- | --- | --- | --- |
| Q-002 | Can guests buy a gift card? | Business | Story 1.1 | open |

### Business

#### Q-002 · Can guests buy a gift card?

## Closed

| ID | Question | Answer | Where it went | Closed |
| --- | --- | --- | --- | --- |
| Q-001 | Which values? | 25, 50, 100 EUR | Story 1.1 | 2026-11-21 |
"""


class CheckBacklog(unittest.TestCase):
    def setUp(self):
        self.dir = Path(tempfile.mkdtemp(prefix="backlog-"))

    def tearDown(self):
        shutil.rmtree(self.dir, ignore_errors=True)

    def write(self, name, text):
        p = self.dir / name
        p.write_text(text, encoding="utf-8")
        return p

    def run_script(self, *args):
        r = subprocess.run([sys.executable, str(SCRIPT), *map(str, args)], capture_output=True, text=True)
        return r.returncode, (json.loads(r.stdout) if r.stdout.strip() else None), r.stderr

    def check(self, text, name="extracted-tasks.md", *extra):
        return self.run_script("check", self.write(name, text), *extra)

    def checks(self, report, kind):
        return [f["check"] for f in report[kind]]

    # --- clean -------------------------------------------------------------------

    def test_a_clean_extracted_backlog_passes(self):
        code, report, _ = self.check(EXTRACTED)
        self.assertEqual(code, 0, report)
        self.assertEqual(report["format"], "extracted")
        self.assertEqual(report["summary"]["stories"], 2)
        self.assertEqual(report["blocking"], [])

    def test_a_clean_jira_backlog_passes_and_says_what_it_skipped(self):
        code, report, _ = self.check(JIRA, "jira-tasks.md")
        self.assertEqual(code, 0, report)
        self.assertEqual(report["format"], "jira")
        self.assertIn("protected-task-changed", [s["check"] for s in report["skipped"]])

    def test_given_lines_count_without_the_criteria_heading(self):
        text = EXTRACTED.replace("**Acceptance Criteria**:\n", "")
        code, report, _ = self.check(text)
        self.assertEqual(code, 0, report)

    def test_groups_and_nested_items_are_not_criteria(self):
        text = EXTRACTED.replace(
            "- [ ] GIVEN a valid card WHEN it is applied at checkout THEN the balance is deducted\n",
            "**Redeeming**\n- [ ] GIVEN a valid card WHEN it is applied at checkout THEN the page shows:\n"
            "  - the amount deducted\n  - the balance left\n")
        code, report, _ = self.check(text)
        self.assertEqual(code, 0, report)
        jira = JIRA.replace("(/) The card is e-mailed within 5 minutes",
                            "h4. Delivery\n(/) The e-mail carries:\n** the card code\n** the value\n(/) The card is e-mailed within 5 minutes")
        code, report, _ = self.check(jira, "jira-tasks.md")
        self.assertEqual(code, 0, report)
        self.assertEqual(report["summary"]["stories"], 2)

    # --- blocking, one each --------------------------------------------------------

    def test_a_story_with_no_criteria(self):
        text = EXTRACTED.replace(
            "- [ ] GIVEN a valid card WHEN it is applied at checkout THEN the balance is deducted\n"
            "- [ ] GIVEN an expired card WHEN it is applied THEN it is rejected with the reason\n", "")
        code, report, _ = self.check(text)
        self.assertEqual(code, 1)
        self.assertEqual(self.checks(report, "blocking"), ["no-acceptance-criteria"])
        self.assertEqual(report["blocking"][0]["where"], "Story 1.2")

    def test_a_gap_in_criterion_numbering(self):
        text = EXTRACTED.replace("- [ ] GIVEN a valid card", "1. GIVEN a valid card").replace(
            "- [ ] GIVEN an expired card", "3. GIVEN an expired card")
        code, report, _ = self.check(text)
        self.assertEqual((code, self.checks(report, "blocking")), (1, ["criterion-numbering"]))

    def test_a_repeated_criterion_number(self):
        text = EXTRACTED.replace("- [ ] GIVEN a valid card", "1. GIVEN a valid card").replace(
            "- [ ] GIVEN an expired card", "1. GIVEN an expired card")
        code, report, _ = self.check(text)
        self.assertEqual((code, self.checks(report, "blocking")), (1, ["criterion-numbering"]))

    def test_a_criterion_written_twice(self):
        text = EXTRACTED.replace(
            "- [ ] GIVEN an expired card WHEN it is applied THEN it is rejected with the reason\n",
            "- [ ] GIVEN an expired card WHEN it is applied THEN it is rejected with the reason\n"
            "- [ ] GIVEN an expired card WHEN it is applied THEN it is rejected with the reason\n")
        code, report, _ = self.check(text)
        self.assertEqual((code, self.checks(report, "blocking")), (1, ["duplicate-criterion"]))

    def test_a_question_no_register_holds(self):
        register = self.write("questions.md", REGISTER)
        text = EXTRACTED.replace("**Priority**: High\n\n### Story 1.2",
                                 "Waiting on Q-009 for guest purchase.\n\n**Priority**: High\n\n### Story 1.2")
        code, report, _ = self.check(text, "extracted-tasks.md", "--questions", register)
        self.assertEqual((code, self.checks(report, "blocking")), (1, ["unknown-question"]))

    def test_a_story_reference_to_nothing(self):
        text = EXTRACTED.replace("| Story 1.2 | Story 1.1 |", "| Story 1.2 | Story 1.4 |")
        code, report, _ = self.check(text)
        self.assertEqual((code, self.checks(report, "blocking")), (1, ["dangling-reference"]))

    def test_an_epic_reference_to_nothing(self):
        text = EXTRACTED + "| Epic 1 | Epic 3 | Blocked by | payments first |\n"
        code, report, _ = self.check(text)
        self.assertEqual((code, self.checks(report, "blocking")), (1, ["dangling-reference"]))

    def test_a_link_to_a_missing_file(self):
        text = EXTRACTED.replace("**Source**: workshop 2026-11-20\n",
                                 "**Source**: [the notes](workshop-notes.md)\n", 1)
        code, report, _ = self.check(text)
        self.assertEqual((code, self.checks(report, "blocking")), (1, ["dangling-reference"]))
        self.write("workshop-notes.md", "# Notes\n")
        self.assertEqual(self.check(text)[0], 0, "the same link resolves once the file exists")

    def test_a_parent_naming_no_epic(self):
        text = JIRA.replace("**Parent**: Gift cards\n**Jira Key**: ACME-11", "**Parent**: Vouchers\n**Jira Key**: ACME-11")
        code, report, _ = self.check(text, "jira-tasks.md")
        self.assertEqual((code, self.checks(report, "blocking")), (1, ["dangling-reference"]))

    def test_a_jira_field_over_the_limit(self):
        long_text = "h2. Overview\n\n" + "x" * 32767
        text = JIRA.replace("h2. Overview\n\nCustomers buy and redeem digital gift cards.", long_text)
        code, report, _ = self.check(text, "jira-tasks.md")
        self.assertEqual((code, self.checks(report, "blocking")), (1, ["jira-field-too-long"]))

    def test_a_jira_field_close_to_the_limit_is_advisory(self):
        text = JIRA.replace("Customers buy and redeem digital gift cards.", "x" * 32100)
        code, report, _ = self.check(text, "jira-tasks.md")
        self.assertEqual(code, 0)
        self.assertIn("jira-field-near-limit", self.checks(report, "advisory"))

    def snapshot(self, jira_text):
        snap = self.write(".jira-snapshot.json", json.dumps({"schema": 1, "project": "ACME", "issues": [
            {"key": "ACME-11", "status": "To Do"}, {"key": "ACME-12", "status": "Done"}]}))
        backlog = self.write("jira-tasks.md", jira_text)
        code, out, _ = self.run_script("snapshot", backlog, snap)
        self.assertEqual((code, out["recorded"]), (0, 2))
        return snap

    def test_a_protected_task_changed_after_import(self):
        snap = self.snapshot(JIRA)
        changed = JIRA.replace("The terms page states the 12-month validity", "The terms page states the 24-month validity")
        code, report, _ = self.check(changed, "jira-tasks.md", "--snapshot", snap)
        self.assertEqual((code, self.checks(report, "blocking")), (1, ["protected-task-changed"]))
        self.assertEqual(report["blocking"][0]["where"], "ACME-12")

    def test_a_protected_task_removed_after_import(self):
        snap = self.snapshot(JIRA)
        removed = JIRA.split("---\n\n### Story 1.2")[0]
        code, report, _ = self.check(removed, "jira-tasks.md", "--snapshot", snap)
        self.assertEqual((code, self.checks(report, "blocking")), (1, ["protected-task-changed"]))

    def test_a_changelog_entry_on_a_done_task_is_advisory(self):
        snap = self.snapshot(JIRA)
        entry = ("As the client, I want the terms published so that customers know the rules.\n\n"
                 "h2. Changelog\n\nh3. 2026-12-01 — cards cannot be exchanged for cash\nAsked at the refinement.")
        changed = JIRA.replace("As the client, I want the terms published so that customers know the rules.", entry)
        code, report, _ = self.check(changed, "jira-tasks.md", "--snapshot", snap)
        self.assertEqual(code, 0, report)
        self.assertIn("reopen-by-changelog", self.checks(report, "advisory"))

    def test_a_changelog_entry_with_a_body_edit_still_blocks(self):
        snap = self.snapshot(JIRA)
        entry = ("As the client, I want the terms published.\n\nh2. Changelog\n\nh3. 2026-12-01 — cash\nAsked.")
        changed = JIRA.replace("As the client, I want the terms published so that customers know the rules.", entry)
        code, report, _ = self.check(changed, "jira-tasks.md", "--snapshot", snap)
        self.assertEqual((code, self.checks(report, "blocking")), (1, ["protected-task-changed"]))

    def test_a_cancelled_task_takes_no_changelog(self):
        cancelled = JIRA.replace("**Status**: Done", "**Status**: Cancelled")
        snap = self.write(".jira-snapshot.json", json.dumps({"schema": 1, "issues": [{"key": "ACME-12", "status": "Cancelled"}]}))
        self.write("jira-tasks.md", cancelled)
        self.run_script("snapshot", self.dir / "jira-tasks.md", snap)
        changed = cancelled.replace("As the client, I want the terms published so that customers know the rules.",
                                    "As the client, I want the terms published so that customers know the rules.\n\nh2. Changelog\n\nh3. 2026-12-01 — revive\nAsked.")
        code, report, _ = self.check(changed, "jira-tasks.md", "--snapshot", snap)
        self.assertEqual((code, self.checks(report, "blocking")), (1, ["protected-task-changed"]))

    def test_an_unprotected_task_may_change(self):
        snap = self.snapshot(JIRA)
        changed = JIRA.replace("within 5 minutes", "within 2 minutes")
        code, report, _ = self.check(changed, "jira-tasks.md", "--snapshot", snap)
        self.assertEqual(code, 0, report)

    # --- advisory ------------------------------------------------------------------

    def test_wording_heuristics_are_advisory(self):
        text = EXTRACTED.replace("THEN the balance is deducted",
                                 "THEN the balance is deducted quickly and the receipt is stored").replace(
            "- [ ] GIVEN an expired card WHEN it is applied THEN it is rejected with the reason\n", "")
        code, report, _ = self.check(text)
        self.assertEqual(code, 0, report)
        found = self.checks(report, "advisory")
        for name in ("vague-word", "two-behaviours", "no-error-path"):
            self.assertIn(name, found)

    def test_a_declined_payment_is_an_error_path(self):
        text = EXTRACTED.replace("GIVEN a failed payment WHEN the customer pays THEN no card is sent and the error is shown",
                                 "GIVEN a declined card WHEN the customer pays THEN the order stays unpaid")
        code, report, _ = self.check(text)
        self.assertNotIn("no-error-path", [f["check"] for f in report["advisory"] if f["where"] == "Story 1.1"])

    def test_open_markers_and_closed_questions_are_advisory(self):
        register = self.write("questions.md", REGISTER)
        text = EXTRACTED.replace("**Source**: workshop 2026-11-20\n", "**Source**: workshop 2026-11-20, values per Q-001\n", 1)
        text = text.replace("**Priority**: Medium", "**Priority**: Medium") + "\nGuest purchase: TBD.\n"
        code, report, _ = self.check(text, "extracted-tasks.md", "--questions", register)
        self.assertEqual(code, 0, report)
        found = self.checks(report, "advisory")
        self.assertIn("closed-question-cited", found)
        self.assertIn("open-marker-without-question", found)

    def test_an_open_card_resolves(self):
        register = self.write("questions.md", REGISTER)
        text = EXTRACTED + "\nGuest purchase waits on Q-002.\n"
        code, report, _ = self.check(text, "extracted-tasks.md", "--questions", register)
        self.assertEqual(code, 0, report)

    # --- skipped, never passing ------------------------------------------------------

    def test_question_ids_without_a_register_are_skipped(self):
        code, report, _ = self.check(EXTRACTED + "\nWaits on Q-002.\n")
        self.assertEqual(code, 0)
        self.assertIn("unknown-question", [s["check"] for s in report["skipped"]])

    def test_criteria_not_in_english_skip_the_wording_heuristics(self):
        text = EXTRACTED.replace(
            "GIVEN the shop WHEN the customer picks 25, 50 or 100 EUR and pays THEN the card is e-mailed within 5 minutes",
            "ZAKŁADAJĄC sklep, GDY klient płaci szybko, WTEDY karta idzie mailem").replace(
            "GIVEN a failed payment WHEN the customer pays THEN no card is sent and the error is shown",
            "ZAKŁADAJĄC błąd płatności, GDY klient płaci, WTEDY karta nie idzie").replace(
            "GIVEN a valid card WHEN it is applied at checkout THEN the balance is deducted",
            "ZAKŁADAJĄC ważną kartę, GDY użyta przy kasie, WTEDY saldo spada").replace(
            "GIVEN an expired card WHEN it is applied THEN it is rejected with the reason",
            "ZAKŁADAJĄC kartę po terminie, GDY użyta, WTEDY odmowa z powodem")
        code, report, _ = self.check(text)
        self.assertEqual(code, 0, report)
        self.assertIn("wording-heuristics", [s["check"] for s in report["skipped"]])
        self.assertEqual(report["advisory"], [])

    # --- the script itself failing ---------------------------------------------------

    def test_bad_input_exits_2(self):
        self.assertEqual(self.run_script("check")[0], 2)
        self.assertEqual(self.run_script("check", self.dir / "missing.md")[0], 2)
        self.assertEqual(self.check(EXTRACTED, "extracted-tasks.md", "--colour")[0], 2)
        broken = JIRA.replace("(/) A customer can buy a gift card\n```", "(/) A customer can buy a gift card\n")
        self.assertEqual(self.check(broken, "jira-tasks.md")[0], 2, "an unclosed fence")


if __name__ == "__main__":
    unittest.main()
