import json
import shutil
import subprocess
import sys
import unittest
from pathlib import Path

from helpers import SCRIPTS, FixtureRepo, load_script, run_main

gate = load_script("run-affected-evals.py")
HOOK = SCRIPTS.parent / ".claude" / "hooks" / "require-change-review.py"


def sh(cwd, *args):
    subprocess.run(args, cwd=cwd, check=True, capture_output=True)


def case_yaml(name, must_fire, must_not, tag="routing", agent=False):
    fired = (f"    type: regex\n    target: trace\n"
             f"    pattern: '(?:\\\\?\"subagent_type\\\\?\"\\s*:\\s*\\\\?\"(?:[\\w-]+:)?{must_fire}\\\\?\")'\n"
             if agent else
             f"    type: tool_used\n    tool: Skill\n"
             f"    input_match: '\"skill\"\\s*:\\s*\"(?:[\\w-]+:)?{must_fire}\"'\n")
    return (f"name: {name}\ntags: [{tag}]\nplugins: [\"../../../plugins/p\"]\nruns: 1\n"
            f"execution:\n  prompt: |\n    Do the thing.\n  max_turns: 1\n  allowed_tools: [Skill]\n"
            f"graders:\n  - name: fired\n{fired}"
            f"  - name: sibling-not-fired\n    type: tool_used\n    tool: Skill\n"
            f"    input_match: '\"skill\"\\s*:\\s*\"(?:[\\w-]+:)?{must_not}\"'\n    min: 0\n    max: 0\n")


class AffectedEvalsTest(unittest.TestCase):
    def setUp(self):
        self.repo = FixtureRepo()
        self.root = self.repo.root
        sh(self.root, "git", "init", "-q", "-b", "main")
        self.repo.skill("p", "alpha", "Does alpha things.")
        self.repo.skill("p", "beta", "Does beta things.")
        self.repo.skill("p", "gamma", "Does gamma things.")
        self.repo.agent("p", "helper", "Helps.")
        self.repo.write("evals/routing/alpha-not-beta/case.yaml", case_yaml("alpha-not-beta", "alpha", "beta"))
        self.repo.write("evals/routing/gamma-not-beta/case.yaml", case_yaml("gamma-not-beta", "gamma", "beta"))
        self.repo.write("evals/routing/helper-not-gamma/case.yaml",
                        case_yaml("helper-not-gamma", "helper", "gamma", agent=True))
        self.repo.write("evals/routing/quarantined-alpha/case.yaml",
                        case_yaml("quarantined-alpha", "alpha", "gamma", tag="known-failure"))
        self.commit("init")
        sh(self.root, "git", "update-ref", "refs/remotes/origin/main", "main")
        sh(self.root, "git", "checkout", "-q", "-b", "feat/x")

    def tearDown(self):
        self.repo.cleanup()

    def commit(self, msg):
        sh(self.root, "git", "add", "-A")
        sh(self.root, "git", "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "-m", msg)

    def fake_claude(self, failing=()):
        log = self.root.parent / (self.root.name + "-calls.log")
        path = self.root.parent / (self.root.name + "-claude")
        path.write_text(
            f"#!{sys.executable}\nimport sys\ncase = sys.argv[sys.argv.index('--case') + 1]\n"
            f"open({str(log)!r}, 'a').write(case + '\\n')\nsys.exit(1 if case in {list(failing)!r} else 0)\n",
            encoding="utf-8")
        path.chmod(0o755)
        self.addCleanup(lambda: (path.unlink(missing_ok=True), log.unlink(missing_ok=True)))
        return str(path), log

    def gate(self, *argv):
        return run_main(gate, ["--root", str(self.root), *argv])

    def test_nothing_affected_without_frontmatter_change(self):
        self.repo.write("plugins/p/skills/alpha/SKILL.md",
                        "---\nname: alpha\ndescription: Does alpha things.\n---\n\n# alpha\n\nNew body text.\n")
        self.assertEqual(gate.affected(self.root)[0], [])
        self.assertEqual(self.gate("--check")[0], 0)

    def test_description_change_selects_cases_naming_the_skill(self):
        self.repo.skill("p", "beta", "Does beta things, and now some alpha things too.")
        self.assertEqual(gate.affected(self.root)[0], ["alpha-not-beta", "gamma-not-beta"])
        code, _, err = self.gate("--check")
        self.assertEqual(code, 1)
        self.assertIn("alpha-not-beta, gamma-not-beta", err)

    def test_quarantined_case_is_skipped(self):
        self.repo.skill("p", "alpha", "Does alpha things differently.")
        self.assertEqual(gate.affected(self.root)[0], ["alpha-not-beta"])

    def test_agent_change_selects_cases_naming_the_agent(self):
        self.repo.agent("p", "helper", "Helps with something else now.")
        self.assertEqual(gate.affected(self.root)[0], ["helper-not-gamma"])

    def test_changed_case_is_affected_on_its_own(self):
        self.repo.write("evals/routing/alpha-not-beta/case.yaml",
                        case_yaml("alpha-not-beta", "alpha", "gamma"))
        self.commit("retarget")
        self.assertEqual(gate.affected(self.root)[0], ["alpha-not-beta"])

    def test_run_records_a_pass_and_a_later_description_change_voids_it(self):
        self.repo.skill("p", "alpha", "Does alpha things differently.")
        claude, log = self.fake_claude()
        code, out, _ = self.gate("--run", "--claude", claude)
        self.assertEqual(code, 0, out)
        self.assertEqual(log.read_text().split(), ["alpha-not-beta"])
        self.assertEqual(self.gate("--check")[0], 0)
        self.commit("alpha")
        self.assertEqual(self.gate("--check")[0], 0, "committing the same text keeps the pass")
        self.repo.skill("p", "alpha", "Does alpha things differently again.")
        self.assertEqual(self.gate("--check")[0], 1)

    def test_failed_case_records_nothing(self):
        self.repo.skill("p", "beta", "Does beta things, reworded.")
        claude, _ = self.fake_claude(failing=["gamma-not-beta"])
        code, out, _ = self.gate("--run", "--claude", claude)
        self.assertEqual(code, 1)
        self.assertIn("PASS alpha-not-beta", out)
        self.assertIn("FAIL gamma-not-beta", out)
        self.assertEqual(self.gate("--check")[0], 1)

    def test_waive_records_without_running(self):
        self.repo.skill("p", "alpha", "Does alpha things differently.")
        self.assertEqual(self.gate("--waive")[0], 0)
        self.assertEqual(self.gate("--check")[0], 0)
        marker = Path(gate.marker_path(self.root))
        self.assertEqual(marker.name, "feat%2Fx")
        self.assertIn("waived: alpha-not-beta", marker.read_text())

    def test_warns_when_local_claude_differs_from_the_ci_pin(self):
        self.repo.write(".github/workflows/plugin-evals.yml",
                        "      - run: curl -fsSL https://claude.ai/install.sh | bash -s 2.1.280\n")
        fake = self.root.parent / (self.root.name + "-version")
        self.addCleanup(lambda: fake.unlink(missing_ok=True))
        for local, warns in (("2.1.280", False), ("2.1.326", True)):
            fake.write_text(f"#!{sys.executable}\nprint('{local} (Claude Code)')\n", encoding="utf-8")
            fake.chmod(0o755)
            warning = gate.version_warning(self.root, str(fake))
            self.assertEqual(bool(warning), warns, local)

    def test_missing_base_fails_the_check(self):
        sh(self.root, "git", "update-ref", "-d", "refs/remotes/origin/main")
        code, _, err = self.gate("--check")
        self.assertEqual(code, 1)
        self.assertIn("git fetch origin", err)

    def test_hook_blocks_pr_until_the_affected_cases_pass(self):
        for name in ("run-affected-evals.py", "check-eval-cases.py"):
            shutil.copy(SCRIPTS / name, self.repo.write(f"scripts/{name}", ""))
        self.commit("scripts")
        review = self.root / ".git" / "change-review"
        review.mkdir(parents=True)
        (review / "feat%2Fx").write_text("sha\n", encoding="utf-8")
        event = json.dumps({"tool_input": {"command": "gh pr create --fill"}})

        def hook():
            return subprocess.run([sys.executable, str(HOOK)], cwd=self.root, input=event,
                                  capture_output=True, text=True)

        self.assertEqual(hook().returncode, 0)
        self.repo.skill("p", "alpha", "Does alpha things differently.")
        blocked = hook()
        self.assertEqual(blocked.returncode, 2)
        self.assertIn("run-affected-evals.py --run", blocked.stderr)
        self.assertNotIn("change-reviewer", blocked.stderr)
        self.assertEqual(self.gate("--waive")[0], 0)
        self.assertEqual(hook().returncode, 0)


if __name__ == "__main__":
    unittest.main()
