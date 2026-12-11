import json
import tempfile
import unittest
from pathlib import Path

from helpers import load_script, run_main

qr = load_script("quality-report.py")

SKILL_GRADER = {
    "name": "skill-fired",
    "type": "tool_used",
    "config": {"tool": "Skill", "input_match": '"skill"\\s*:\\s*"(?:[\\w-]+:)?reviewing-code"', "arm": "with-only"},
}


def run(score, loaded=True, passes=None, cost=0.1, error=None, judge=0):
    graders = [{"name": "skill-fired", "passed": loaded, "scored": False}]
    for name, ok in (passes or {}).items():
        graders.append({"name": name, "passed": ok, "scored": True})
    return {"score": score, "costUsd": cost, "judgeCostUsd": judge, "error": error, "graders": graders}


def case(with_runs, without_runs, name="c"):
    arms = {"with": with_runs}
    if without_runs is not None:
        arms["without"] = without_runs
    return {"name": name, "graders": [SKILL_GRADER], "arms": arms}


class AnalyseTest(unittest.TestCase):
    def test_skill_name_comes_from_the_with_only_grader(self):
        self.assertEqual(qr.skill_of(case([], []))[0], "reviewing-code")

    def test_never_loaded_is_broken_and_unmeasured(self):
        skill, verdict, findings, _ = qr.analyse(case([run(1, loaded=False)] * 3, [run(1)] * 3))
        self.assertEqual(verdict, "unmeasured")
        self.assertIn(qr.RED, [f[0] for f in findings])
        self.assertIn("never loaded", findings[0][1])

    def test_runs_without_the_skill_are_left_out_of_the_comparison(self):
        c = case([run(1, passes={"a": True}), run(0, loaded=False, passes={"a": False})],
                 [run(0, passes={"a": False})] * 2)
        _, verdict, findings, _ = qr.analyse(c)
        self.assertEqual(verdict, "helps")
        self.assertTrue(any("loaded in only 1 of 2" in f[1] for f in findings))

    def test_a_clear_gain_helps_and_names_the_deciding_grader(self):
        c = case([run(1, passes={"a": True, "b": True})] * 3, [run(0.5, passes={"a": False, "b": True})] * 3)
        _, verdict, findings, stats = qr.analyse(c)
        self.assertEqual(verdict, "helps")
        self.assertEqual(stats["decided_by"], ["a"])
        self.assertEqual(findings, [])

    def test_a_tie_is_no_effect_and_flags_extra_cost(self):
        _, verdict, findings, _ = qr.analyse(case([run(1, cost=0.2)] * 3, [run(1, cost=0.1)] * 3))
        self.assertEqual(verdict, "no effect")
        self.assertTrue(any("more expensive" in f[1] for f in findings))

    def test_a_loss_is_broken(self):
        _, verdict, findings, _ = qr.analyse(case([run(0.5, passes={"a": False})] * 3, [run(1, passes={"a": True})] * 3))
        self.assertEqual(verdict, "worse")
        self.assertIn(qr.RED, [f[0] for f in findings])

    def test_a_grader_failing_in_both_arms_points_at_the_case(self):
        c = case([run(0.5, passes={"a": True, "judge": False})] * 3, [run(0.5, passes={"a": True, "judge": False})] * 3)
        self.assertTrue(any("'judge' fails in every run of both arms" in f[1] for f in qr.analyse(c)[2]))

    def test_a_grader_only_the_skill_fails_is_a_gap_in_the_skill(self):
        c = case([run(0.8, passes={"a": True, "short": False})] * 3, [run(0, passes={"a": False, "short": False})] * 3)
        findings = qr.analyse(c)[2]
        self.assertTrue(any("the skill fails 'short' in every run" in f[1] for f in findings))
        self.assertFalse(any("both arms" in f[1] for f in findings))

    def test_all_zero_is_a_broken_case(self):
        _, verdict, findings, _ = qr.analyse(case([run(0)] * 2, [run(0)] * 2))
        self.assertEqual(verdict, "unmeasured")
        self.assertIn("probably broken", findings[0][1])

    def test_no_baseline_arm_is_broken(self):
        _, verdict, findings, _ = qr.analyse(case([run(1)] * 2, None))
        self.assertEqual(verdict, "unmeasured")
        self.assertIn("--ablation with-without", findings[0][2])

    def test_no_run_with_the_plugin_is_unmeasured(self):
        _, verdict, findings, _ = qr.analyse(case([], [run(0.5, passes={"a": True})] * 3))
        self.assertEqual(verdict, "unmeasured")
        self.assertIn("no run with the plugin", findings[0][1])

    def test_a_wide_spread_is_unstable(self):
        c = case([run(1), run(0.2), run(1)], [run(0.5)] * 3)
        self.assertTrue(any("unstable with the skill" in f[1] for f in qr.analyse(c)[2]))


class MainTest(unittest.TestCase):
    def test_brief_lists_what_to_act_on(self):
        with tempfile.TemporaryDirectory() as tmp:
            result, brief = Path(tmp, "r.json"), Path(tmp, "findings.md")
            result.write_text(json.dumps({"cases": [case([run(1, loaded=False)] * 2, [run(1)] * 2, name="y")]}))
            code, out, _ = run_main(qr, ["--brief", str(brief), str(result)])
            text = brief.read_text()
        self.assertEqual(code, 0)
        self.assertIn("# Quality eval findings", text)
        self.assertIn("never loaded", text)
        self.assertIn("--case y", text)
        self.assertIn("Findings for Claude (1 to act on)", out)

    def test_markdown_renders_pipe_tables(self):
        with tempfile.TemporaryDirectory() as tmp:
            result = Path(tmp, "r.json")
            result.write_text(json.dumps({"cases": [case([run(1)], [run(1)], name="z")]}))
            code, out, _ = run_main(qr, ["--markdown", str(result)])
        self.assertEqual(code, 0)
        self.assertIn("# Quality report", out)
        self.assertIn("| z |", out)


    def test_report_groups_by_skill_and_a_later_file_replaces_a_case(self):
        with tempfile.TemporaryDirectory() as tmp:
            first, second = Path(tmp, "a.json"), Path(tmp, "b.json")
            first.write_text(json.dumps({"cases": [case([run(0, cost=5)], [run(1, cost=5)], name="x")]}))
            second.write_text(json.dumps({"partial": True, "cases": [
                case([run(1, passes={"a": True}, cost=1, judge=0.5)], [run(0, passes={"a": False}, cost=1)], name="x")]}))
            code, out, err = run_main(qr, [str(first), str(second)])
        self.assertEqual(code, 0)
        self.assertIn("━━ reviewing-code", out)
        self.assertIn("helps 1 · no effect 0", out)
        self.assertIn("│ x    │ 1/1", out)
        self.assertIn("$2.50", out)  # only the runs in the report, judge included
        self.assertIn("partial result", err)

    def test_unreadable_input_exits_2(self):
        code, _, err = run_main(qr, ["/nonexistent.json"])
        self.assertEqual(code, 2)
        self.assertIn("cannot read", err)


if __name__ == "__main__":
    unittest.main()
