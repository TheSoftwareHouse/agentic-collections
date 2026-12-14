import json
import shutil
import subprocess
import sys
import unittest
from unittest import mock

from helpers import SCRIPTS, FixtureRepo, load_script, run_main

gate = load_script("run-routing-evals.py")
HOOK = SCRIPTS.parent / ".claude" / "hooks" / "require-change-review.py"

FAKE_CLAUDE = """#!{python}
import json, sys, pathlib
args = sys.argv[1:]
log = pathlib.Path({log!r})
fail = set(json.loads(pathlib.Path({control!r}).read_text())["fail"])
if "--version" in args:
    print("{version} (Claude Code)"); sys.exit(0)
if "--tag" in args:
    cases = [p.parent.name for p in sorted(pathlib.Path("evals/routing").glob("*/case.yaml"))
             if "tags: [routing" in p.read_text()]
    log.open("a").write("suite " + " ".join(cases) + "\\n")
    out = args[args.index("--json") + 1]
    pathlib.Path(out).write_text(json.dumps({{"cases": [
        {{"name": c, "arms": {{"with": [{{"passed": c not in fail}}]}}}} for c in cases]}}))
    sys.exit(1 if fail & set(cases) else 0)
case = args[args.index("--case") + 1]
log.open("a").write("case " + case + "\\n")
sys.exit(1 if case in fail else 0)
"""


def sh(cwd, *args):
    subprocess.run(args, cwd=cwd, check=True, capture_output=True)


def case_yaml(name, must_fire, must_not, tag="routing"):
    return (f"name: {name}\ntags: [{tag}]\nplugins: [\"../../../plugins/p\"]\nruns: 1\n"
            f"execution:\n  prompt: |\n    Do the thing.\n  max_turns: 1\n  allowed_tools: [Skill]\n"
            f"graders:\n  - name: fired\n    type: tool_used\n    tool: Skill\n"
            f"    input_match: '\"skill\"\\s*:\\s*\"(?:[\\w-]+:)?{must_fire}\"'\n"
            f"  - name: sibling-not-fired\n    type: tool_used\n    tool: Skill\n"
            f"    input_match: '\"skill\"\\s*:\\s*\"(?:[\\w-]+:)?{must_not}\"'\n    min: 0\n    max: 0\n")


class RoutingEvalsTest(unittest.TestCase):
    def setUp(self):
        self.repo = FixtureRepo()
        self.root = self.repo.root
        sh(self.root, "git", "init", "-q", "-b", "main")
        self.repo.skill("p", "alpha", "Does alpha things.")
        self.repo.skill("p", "beta", "Does beta things.")
        self.repo.agent("p", "helper", "Helps.")
        self.repo.write("evals/routing/alpha-not-beta/case.yaml", case_yaml("alpha-not-beta", "alpha", "beta"))
        self.repo.write("evals/routing/beta-not-alpha/case.yaml", case_yaml("beta-not-alpha", "beta", "alpha"))
        self.repo.write("evals/routing/quarantined/case.yaml",
                        case_yaml("quarantined", "alpha", "beta", tag="known-failure"))
        self.commit("init")
        sh(self.root, "git", "update-ref", "refs/remotes/origin/main", "main")
        sh(self.root, "git", "checkout", "-q", "-b", "feat/x")
        self.log = self.root.parent / (self.root.name + "-calls.log")
        self.control = self.root.parent / (self.root.name + "-control.json")
        self.fake = self.root.parent / (self.root.name + "-claude")
        self.addCleanup(lambda: [p.unlink(missing_ok=True) for p in (self.log, self.control, self.fake)])
        self.claude(version="2.1.326")

    def tearDown(self):
        self.repo.cleanup()

    def commit(self, msg):
        sh(self.root, "git", "add", "-A")
        sh(self.root, "git", "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "-m", msg)

    def claude(self, fail=(), version="2.1.326"):
        self.control.write_text(json.dumps({"fail": list(fail)}), encoding="utf-8")
        self.fake.write_text(FAKE_CLAUDE.format(python=sys.executable, log=str(self.log),
                                                control=str(self.control), version=version), encoding="utf-8")
        self.fake.chmod(0o755)

    def calls(self):
        return self.log.read_text().splitlines() if self.log.exists() else []

    def gate(self, *argv):
        return run_main(gate, ["--root", str(self.root), "--claude", str(self.fake), *argv])

    def test_no_routing_change_needs_no_run(self):
        self.repo.write("plugins/p/README.md", "docs\n")
        self.repo.write("plugins/p/skills/alpha/SKILL.md",
                        "---\nname: alpha\ndescription: Does alpha things.\n---\n\n# alpha\n\nA new body.\n")
        self.assertEqual(self.gate("--check")[0], 0)
        self.assertIn("no run is required", self.gate()[1])

    def test_run_works_without_a_routing_change(self):
        code, out, _ = self.gate("--run")
        self.assertEqual(code, 0, out)
        self.assertEqual(self.calls(), ["suite alpha-not-beta beta-not-alpha"])

    def test_frontmatter_change_requires_the_full_suite(self):
        self.repo.skill("p", "alpha", "Does alpha things differently.")
        code, _, err = self.gate("--check")
        self.assertEqual(code, 1)
        self.assertIn("plugins/p/skills/alpha/SKILL.md", err)

    def test_agent_and_case_changes_require_it_too(self):
        self.repo.agent("p", "helper", "Helps differently.")
        self.assertEqual(self.gate("--check")[0], 1)
        sh(self.root, "git", "checkout", "-q", "--", ".")
        self.repo.write("evals/routing/new-case/case.yaml", case_yaml("new-case", "beta", "alpha"))
        self.assertEqual(self.gate("--check")[0], 1)

    def test_run_covers_every_routing_case_but_the_quarantined_one(self):
        self.repo.skill("p", "alpha", "Does alpha things differently.")
        self.commit("alpha")
        code, out, _ = self.gate("--run")
        self.assertEqual(code, 0, out)
        self.assertEqual(self.calls(), ["suite alpha-not-beta beta-not-alpha"])
        self.assertEqual(self.gate("--check")[0], 0)

    def test_a_second_run_retries_only_the_failures(self):
        self.repo.skill("p", "alpha", "Does alpha things differently.")
        self.commit("alpha")
        self.claude(fail=["beta-not-alpha"])
        self.assertEqual(self.gate("--run")[0], 1)
        self.assertEqual(self.gate("--check")[0], 1)
        self.claude()
        self.assertEqual(self.gate("--run")[0], 0)
        self.assertEqual(self.calls()[-1], "case beta-not-alpha")
        self.assertEqual(len(self.calls()), 2)
        self.assertEqual(self.gate("--check")[0], 0)

    def test_fresh_runs_the_whole_suite_again(self):
        self.repo.skill("p", "alpha", "Does alpha things differently.")
        self.claude(fail=["beta-not-alpha"])
        self.gate("--run")
        self.claude()
        self.assertEqual(self.gate("--run", "--fresh")[0], 0)
        self.assertTrue(self.calls()[-1].startswith("suite "))

    def test_any_frontmatter_change_after_the_pass_voids_it(self):
        self.repo.skill("p", "alpha", "Does alpha things differently.")
        self.gate("--run")
        self.commit("alpha")
        self.assertEqual(self.gate("--check")[0], 0, "committing the same text keeps the pass")
        self.repo.write("plugins/p/skills/beta/SKILL.md",
                        "---\nname: beta\ndescription: Does beta things.\n---\n\n# beta\n\nBody only.\n")
        self.assertEqual(self.gate("--check")[0], 0, "a body change keeps the pass")
        self.repo.skill("p", "beta", "Does beta things, reworded.")
        self.assertEqual(self.gate("--check")[0], 1, "another skill's description change voids it")

    def test_waive_records_without_running(self):
        self.repo.skill("p", "alpha", "Does alpha things differently.")
        self.commit("alpha")
        self.assertEqual(self.gate("--waive")[0], 0)
        self.assertEqual(self.gate("--check")[0], 0)
        self.assertEqual(self.calls(), [])
        record = json.loads(gate.marker_path(self.root).read_text())
        self.assertEqual(record["how"], "waived")

    def test_check_refuses_uncommitted_routing_changes(self):
        self.repo.skill("p", "alpha", "Does alpha things differently.")
        self.gate("--run")
        code, _, err = self.gate("--check")
        self.assertEqual(code, 1)
        self.assertIn("Uncommitted routing changes", err)
        self.commit("alpha")
        self.assertEqual(self.gate("--check")[0], 0)

    def test_a_fix_to_a_description_reruns_the_whole_suite(self):
        self.repo.skill("p", "alpha", "Does alpha things differently.")
        self.claude(fail=["beta-not-alpha"])
        self.gate("--run")
        self.claude()
        self.repo.skill("p", "beta", "Does beta things, fixed.")
        self.assertEqual(self.gate("--run")[0], 0)
        self.assertTrue(self.calls()[-1].startswith("suite "))

    def test_nothing_left_to_run(self):
        self.repo.skill("p", "alpha", "Does alpha things differently.")
        self.gate("--run")
        code, out, _ = self.gate("--run")
        self.assertEqual(code, 0)
        self.assertIn("nothing to run", out)
        self.assertEqual(len(self.calls()), 1)

    def test_missing_base_fails(self):
        sh(self.root, "git", "update-ref", "-d", "refs/remotes/origin/main")
        code, _, err = self.gate("--check")
        self.assertEqual(code, 1)
        self.assertIn("git fetch origin", err)

    def test_refuses_during_a_merge(self):
        (self.root / ".git" / "MERGE_HEAD").write_text("0" * 40 + "\n")
        code, _, err = self.gate()
        self.assertEqual(code, 1)
        self.assertIn("in progress", err)

    def test_warns_when_local_claude_differs_from_the_ci_pin(self):
        self.repo.write(".github/workflows/plugin-evals.yml",
                        "      - run: curl -fsSL https://claude.ai/install.sh | bash -s 2.1.326\n")
        self.assertIsNone(gate.version_warning(self.root, str(self.fake)))
        self.claude(version="2.1.400")
        self.assertIn("2.1.400", gate.version_warning(self.root, str(self.fake)))

    def test_hook_blocks_pr_until_the_suite_passes(self):
        for name in ("run-routing-evals.py", "check-eval-cases.py"):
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
        self.commit("alpha")
        blocked = hook()
        self.assertEqual(blocked.returncode, 2)
        self.assertIn("run-routing-evals.py --run", blocked.stderr)
        self.assertNotIn("change-reviewer", blocked.stderr)
        self.assertEqual(self.gate("--waive")[0], 0)
        self.assertEqual(hook().returncode, 0)


class SelectTest(unittest.TestCase):
    """--select: CI runs only the cases a change can affect."""

    def setUp(self):
        self.repo = FixtureRepo()
        self.root = self.repo.root
        sh(self.root, "git", "init", "-q", "-b", "main")
        for plugin in ("p", "q"):
            self.repo.write(f"plugins/{plugin}/.claude-plugin/plugin.json",
                            json.dumps({"name": plugin, "version": "0.1.0"}) + "\n")
            self.repo.skill(plugin, f"{plugin}-skill", f"Does {plugin} things.")
            self.repo.write(f"plugins/{plugin}/skills/{plugin}-skill/references/detail.md", "Detail.\n")
            self.repo.write(f"plugins/{plugin}/README.md", "Readme.\n")
        self.case("on-p", ["p"])
        self.case("on-q", ["q"])
        self.case("on-both", ["p", "q"])
        self.case("quarantined", ["p"], tag="known-failure")
        self.repo.write(".github/workflows/plugin-evals.yml", "name: Plugin evals\n")
        sh(self.root, "git", "add", "-A")
        sh(self.root, "git", "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "-m", "init")

    def tearDown(self):
        self.repo.cleanup()

    def case(self, name, plugins, tag="routing"):
        text = case_yaml(name, "p-skill", "q-skill", tag=tag).replace(
            'plugins: ["../../../plugins/p"]', "plugins: [" + ", ".join(f'"../../../plugins/{p}"' for p in plugins) + "]")
        self.repo.write(f"evals/routing/{name}/case.yaml", text)

    def select(self):
        return gate.select_cases(self.root, "HEAD")[0]

    def test_nothing_changed_selects_nothing(self):
        self.assertEqual(self.select(), [])

    def test_a_description_change_selects_the_cases_loading_that_plugin(self):
        self.repo.skill("p", "p-skill", "Does p things, differently.")
        self.assertEqual(sorted(self.select()), ["on-both", "on-p"])

    def test_body_references_readme_and_a_version_bump_select_nothing(self):
        path = self.root / "plugins/p/skills/p-skill/SKILL.md"
        path.write_text(path.read_text() + "More body.\n")
        self.repo.write("plugins/p/skills/p-skill/references/detail.md", "Changed.\n")
        self.repo.write("plugins/p/README.md", "Changed.\n")
        self.repo.write("plugins/p/CHANGELOG.md", "## 0.1.1\n")
        self.repo.write("plugins/p/.claude-plugin/plugin.json", json.dumps({"name": "p", "version": "0.1.1"}) + "\n")
        self.assertEqual(self.select(), [])

    def test_hooks_or_a_manifest_change_select_the_plugin(self):
        self.repo.write("plugins/q/hooks/hooks.json", "{}\n")
        self.assertEqual(sorted(self.select()), ["on-both", "on-q"])

    def test_a_new_agent_selects_the_plugin(self):
        self.repo.agent("q", "helper", "Helps.")
        self.assertEqual(sorted(self.select()), ["on-both", "on-q"])

    def test_a_changed_or_new_case_selects_itself_and_quarantined_cases_never_run(self):
        self.case("on-q", ["q", "q"])
        self.case("new-case", ["q"])
        self.case("quarantined", ["q"], tag="known-failure")
        self.assertEqual(sorted(self.select()), ["new-case", "on-q"])

    def test_the_workflow_or_the_scripts_select_every_case(self):
        self.repo.write(".github/workflows/plugin-evals.yml", "name: Plugin evals\n# pin\n")
        self.assertEqual(sorted(self.select()), ["on-both", "on-p", "on-q"])

    def test_an_unreadable_base_selects_every_case(self):
        self.assertEqual(len(gate.select_cases(self.root, "no-such-rev")[0]), 3)

    def test_main_prints_and_stages_the_selection(self):
        self.repo.skill("q", "q-skill", "Does q things, differently.")
        code, out, err = run_main(gate, ["--root", str(self.root), "--select", "--base", "HEAD", "--into", "staged"])
        self.assertEqual(code, 0)
        self.assertEqual(sorted(out.split()), ["on-both", "on-q"])
        self.assertIn("2 of 3 cases selected", err)
        staged = sorted(p.parent.name for p in (self.root / "staged/routing").glob("*/case.yaml"))
        self.assertEqual(staged, ["on-both", "on-q"])
        self.assertIn('"../../../plugins/q"', (self.root / "staged/routing/on-q/case.yaml").read_text())

    def commit(self, msg):
        sh(self.root, "git", "add", "-A")
        sh(self.root, "git", "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "-m", msg)

    def test_a_skill_moved_between_plugins_selects_both(self):
        sh(self.root, "git", "mv", "plugins/p/skills/p-skill", "plugins/q/skills/p-skill")
        self.commit("move")
        self.assertEqual(sorted(gate.select_cases(self.root, "HEAD~1")[0]), ["on-both", "on-p", "on-q"])

    def test_the_budget_script_selects_every_case(self):
        self.repo.write("scripts/routing-eval-budget.py", "# changed\n")
        self.assertEqual(len(self.select()), 3)

    def test_a_hook_before_routing_makes_any_file_in_the_plugin_count(self):
        self.repo.write("plugins/q/hooks/hooks.json",
                        json.dumps({"hooks": {"SessionStart": [{"hooks": [{"type": "command", "command": "x"}]}]}}))
        self.commit("hook")
        self.repo.write("plugins/q/shared/context.md", "Injected at session start.\n")
        self.assertEqual(sorted(self.select()), ["on-both", "on-q"])

    def test_a_late_or_unrelated_tool_hook_keeps_the_exemptions(self):
        self.repo.write("plugins/q/hooks/hooks.json", json.dumps({"hooks": {
            "PreToolUse": [{"matcher": "Edit|Write", "hooks": []}], "PostToolUse": [{"hooks": []}]}}))
        self.commit("hook")
        self.repo.write("plugins/q/shared/context.md", "Read later.\n")
        self.assertEqual(self.select(), [])

    def test_a_manifest_with_component_paths_makes_any_file_count(self):
        self.repo.write("plugins/q/.claude-plugin/plugin.json",
                        json.dumps({"name": "q", "version": "0.1.0", "skills": "./shared/skills"}))
        self.commit("paths")
        self.repo.write("plugins/q/shared/skills/x/SKILL.md", "---\nname: x\ndescription: X.\n---\n")
        self.assertEqual(sorted(self.select()), ["on-both", "on-q"])

    def test_a_nested_case_is_selected_and_staged_at_its_depth(self):
        self.repo.write("evals/routing/group/nested/case.yaml",
                        case_yaml("nested", "q-skill", "p-skill").replace("../../../plugins/p", "../../../../plugins/q"))
        self.assertEqual(self.select(), ["nested"])
        run_main(gate, ["--root", str(self.root), "--select", "--base", "HEAD", "--into", "staged"])
        self.assertTrue((self.root / "staged/routing/group/nested/case.yaml").is_file())

    def test_staging_refuses_a_directory_with_files(self):
        self.repo.write("staged/routing/old/case.yaml", "stale\n")
        with self.assertRaises(SystemExit):
            run_main(gate, ["--root", str(self.root), "--select", "--all", "--into", "staged"])

    def test_a_file_beside_case_yaml_selects_the_case(self):
        self.repo.write("evals/routing/on-q/mocks/server/tools.json", "{}\n")
        self.assertEqual(self.select(), ["on-q"])

    def test_a_non_ascii_file_name_still_counts(self):
        self.repo.write("plugins/q/commands/przegląd.md", "Review.\n")
        self.assertEqual(sorted(self.select()), ["on-both", "on-q"])

    def test_a_manifest_change_beyond_the_version_selects_the_plugin(self):
        self.repo.write("plugins/q/.claude-plugin/plugin.json",
                        json.dumps({"name": "q", "version": "0.1.0", "description": "New."}) + "\n")
        self.assertEqual(sorted(self.select()), ["on-both", "on-q"])

    def test_a_command_or_an_mcp_server_selects_the_plugin(self):
        for rel in ("plugins/q/commands/go.md", "plugins/q/.mcp.json"):
            self.repo.write(rel, "{}\n")
            self.assertEqual(sorted(self.select()), ["on-both", "on-q"], rel)
            (self.root / rel).unlink()

    def test_a_tool_hook_that_can_fire_on_skill_runs_before_routing(self):
        for group in ({"hooks": []}, {"matcher": "*", "hooks": []}, {"matcher": "Skill|Task", "hooks": []},
                      {"matcher": "(", "hooks": []}):
            self.repo.write("plugins/q/hooks/hooks.json", json.dumps({"hooks": {"PreToolUse": [group]}}))
            self.assertTrue(gate.runs_code_before_routing(self.root, "q"), group)

    def test_every_component_path_key_in_a_manifest_runs_before_routing(self):
        for key in ("skills", "agents", "commands", "hooks", "mcpServers", "outputStyles", "lspServers"):
            self.repo.write("plugins/q/.claude-plugin/plugin.json", json.dumps({"name": "q", key: "./x"}))
            self.assertTrue(gate.runs_code_before_routing(self.root, "q"), key)

    def test_an_unreadable_diff_selects_every_case(self):
        real = gate.git
        with mock.patch.object(gate, "git", lambda root, *args: None if args[0] == "diff" else real(root, *args)):
            cases, reason = gate.select_cases(self.root, "HEAD")
        self.assertEqual(len(cases), 3)
        self.assertIn("cannot read the changes", reason)

    def test_all_selects_every_case(self):
        code, out, _ = run_main(gate, ["--root", str(self.root), "--select", "--all"])
        self.assertEqual(sorted(out.split()), ["on-both", "on-p", "on-q"])


if __name__ == "__main__":
    unittest.main()
