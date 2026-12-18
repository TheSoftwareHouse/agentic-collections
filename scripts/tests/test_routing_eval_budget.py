import io
import json
import os
import tempfile
import unittest
import urllib.error
from pathlib import Path
from unittest import mock

from helpers import load_script, run_main

budget = load_script("routing-eval-budget.py")

# Run errors as Claude Code 2.1.326 reports them in `claude plugin eval --json`.
CREDIT = "exit 1: Credit balance is too low"
# The usage tier's monthly spend cap: a 429 Claude Code retries for minutes.
SPEND_CAP = ("exit 1: API Error: Request rejected (429) · You have reached your API usage "
             "limits. You will regain access on 2027-01-01 at 00:00 UTC.")
# A spend limit the organization set on a workspace: a 400 that fails at once.
WORKSPACE_LIMIT = ("exit 1: API Error: 400 You have reached your specified workspace API usage "
                   "limits. You will regain access on 2027-01-01 at 00:00 UTC.")
BAD_KEY = "exit 1: Invalid API key · Fix external API key"
TURN_CAP = "exit 1: Reached maximum number of turns (1)"


def graded(passed):
    return {"passed": passed, "error": TURN_CAP, "graders": [{"name": "g", "passed": passed}]}


def ungraded(error):
    return {"passed": error == "interrupted", "error": error, "graders": []}


# A run `timeout` stopped can come back graded on an empty trace, and failed.
INTERRUPTED_GRADED = {"passed": False, "error": "interrupted", "graders": [{"name": "g", "passed": False}]}


def result(*runs):
    return {"cases": [{"name": f"case-{i}", "arms": {"with": [run]}} for i, run in enumerate(runs)]}


def http_error(status, body):
    return urllib.error.HTTPError(budget.API_URL, status, "error", {}, io.BytesIO(json.dumps(body).encode()))


class BudgetProblemTest(unittest.TestCase):
    def test_no_credit_400(self):
        body = {"error": {"type": "invalid_request_error",
                          "message": "Your credit balance is too low to access the Anthropic API."}}
        self.assertIn("credit balance", budget.budget_problem(400, json.dumps(body)))

    def test_billing_error_402(self):
        body = {"error": {"type": "billing_error", "message": "Billing problem"}}
        self.assertEqual(budget.budget_problem(402, json.dumps(body)), "Billing problem")

    def test_spend_cap_429(self):
        body = {"error": {"type": "rate_limit_error", "message": "Limit reached",
                          "details": {"error_code": "enforced_spend_limit_reached"}}}
        self.assertEqual(budget.budget_problem(429, json.dumps(body)), "Limit reached")

    def test_spend_limit_set_by_the_organization_400(self):
        body = {"error": {"type": "invalid_request_error",
                          "message": "You have reached your specified workspace API usage limits."}}
        self.assertTrue(budget.budget_problem(400, json.dumps(body)))

    def test_malformed_bodies_are_not_budget(self):
        for body in ['{"error": "oops"}', "[]", "", "not json"]:
            self.assertIsNone(budget.budget_problem(500, body))

    def test_other_errors_are_not_budget(self):
        for status, body in [(401, {"error": {"type": "authentication_error", "message": "invalid x-api-key"}}),
                             (429, {"error": {"type": "rate_limit_error", "message": "Too many requests"}}),
                             (529, {"error": {"type": "overloaded_error", "message": "Overloaded"}})]:
            self.assertIsNone(budget.budget_problem(status, json.dumps(body)))
        self.assertIsNone(budget.budget_problem(502, "<html>Bad gateway</html>"))


class PreflightTest(unittest.TestCase):
    def raising(self, exc):
        def opener(request, timeout):
            raise exc
        return opener

    def test_unreadable_error_body_runs_the_suite(self):
        exc = http_error(400, {})
        exc.read = mock.Mock(side_effect=ConnectionResetError())
        self.assertIsNone(budget.preflight("m", "k", opener=self.raising(exc)))

    def test_success_runs_the_suite(self):
        self.assertIsNone(budget.preflight("m", "k", opener=lambda request, timeout: io.BytesIO(b"{}")))

    def test_no_credit_skips_the_suite(self):
        exc = http_error(400, {"error": {"type": "invalid_request_error",
                                         "message": "Your credit balance is too low to access the Anthropic API."}})
        self.assertTrue(budget.preflight("m", "k", opener=self.raising(exc)))

    def test_other_failures_run_the_suite(self):
        for exc in [http_error(401, {"error": {"type": "authentication_error", "message": "invalid x-api-key"}}),
                    urllib.error.URLError("unreachable"), TimeoutError(), ValueError("incomplete read")]:
            self.assertIsNone(budget.preflight("m", "k", opener=self.raising(exc)))

    def test_main_writes_the_step_output_and_never_fails(self):
        with tempfile.TemporaryDirectory() as tmp:
            out, summary = Path(tmp, "out"), Path(tmp, "summary")
            env = {"GITHUB_OUTPUT": str(out), "GITHUB_STEP_SUMMARY": str(summary)}
            with mock.patch.dict(os.environ, env), mock.patch.object(budget, "preflight", return_value="Too low."):
                code, stdout, _ = run_main(budget, ["preflight", "--model", "m"])
            self.assertEqual(code, 0)
            self.assertEqual(out.read_text(), "has_budget=false\n")
            self.assertIn("::warning title=Routing evals not run::", stdout)
            self.assertIn("Too low.", summary.read_text())


class VerdictTest(unittest.TestCase):
    def test_success_stays_green(self):
        self.assertEqual(budget.verdict(result(graded(True)), 0), (0, None))

    def test_budget_running_out_is_green_with_a_warning(self):
        code, warning = budget.verdict(result(graded(True), ungraded(SPEND_CAP), ungraded("interrupted")), 124)
        self.assertEqual(code, 0)
        self.assertIn("no budget left: API Error: Request rejected (429)", warning)
        self.assertIn("1 case run(s) passed", warning)
        self.assertEqual(budget.verdict(result(ungraded(SPEND_CAP), INTERRUPTED_GRADED), 124)[0], 0)

    def test_no_credit_or_a_workspace_limit_from_the_start_is_green(self):
        self.assertEqual(budget.verdict(result(ungraded(CREDIT), ungraded(CREDIT)), 1)[0], 0)
        self.assertEqual(budget.verdict(result(ungraded(WORKSPACE_LIMIT)), 1)[0], 0)

    def test_a_failure_only_the_log_shows_stays_red(self):
        runs = result(ungraded(CREDIT))
        for log in ["Couldn't load 1 case file", "1 run could not be started by the harness"]:
            self.assertEqual(budget.verdict(runs, 1, log), (1, None))

    def test_a_routing_failure_stays_red_even_when_budget_ran_out(self):
        self.assertEqual(budget.verdict(result(graded(False), ungraded(CREDIT)), 1), (1, None))

    def test_another_api_error_stays_red(self):
        self.assertEqual(budget.verdict(result(ungraded(BAD_KEY)), 2), (2, None))
        self.assertEqual(budget.verdict(result(ungraded(BAD_KEY), ungraded(CREDIT)), 1), (1, None))

    def test_cost_cap_or_timeout_without_a_budget_error_stays_red(self):
        self.assertEqual(budget.verdict(result(graded(True), ungraded("interrupted")), 2), (2, None))
        self.assertEqual(budget.verdict(result(graded(True)), 124), (124, None))

    def test_a_killed_suite_or_a_json_that_is_not_a_result_stays_red(self):
        self.assertEqual(budget.verdict(result(graded(True)), 137), (137, None))
        self.assertEqual(budget.verdict([], 137), (137, None))

    def test_missing_json_keeps_the_exit_code(self):
        code, _, _ = run_main(budget, ["verdict", "--json", "/nonexistent/routing.json", "--exit-code", "1"])
        self.assertEqual(code, 1)

    def test_main_reads_the_log(self):
        with tempfile.TemporaryDirectory() as tmp:
            path, log = Path(tmp, "routing.json"), Path(tmp, "routing.log")
            path.write_text(json.dumps(result(ungraded(CREDIT))))
            with mock.patch.dict(os.environ, {"GITHUB_STEP_SUMMARY": ""}):
                self.assertEqual(run_main(budget, ["verdict", "--json", str(path), "--exit-code", "1"])[0], 0)
                log.write_text("Couldn't load 1 case file\n")
                self.assertEqual(run_main(budget, ["verdict", "--json", str(path), "--log", str(log),
                                                   "--exit-code", "1"])[0], 1)


class RetryCandidatesTest(unittest.TestCase):
    def test_graded_failures_are_retried(self):
        self.assertEqual(budget.retry_candidates(result(graded(True), graded(False)), 1), ["case-1"])

    def test_a_green_suite_retries_nothing(self):
        self.assertEqual(budget.retry_candidates(result(graded(True)), 0), [])

    def test_more_than_max_retry_failures_are_not_chance(self):
        many = result(*[graded(False)] * (budget.MAX_RETRY + 1))
        self.assertEqual(budget.retry_candidates(many, 1), [])
        enough = result(*[graded(False)] * budget.MAX_RETRY)
        self.assertEqual(len(budget.retry_candidates(enough, 1)), budget.MAX_RETRY)

    def test_api_errors_and_stopped_runs_are_not_retried(self):
        for other in [ungraded(CREDIT), ungraded(BAD_KEY), ungraded("interrupted"), INTERRUPTED_GRADED]:
            self.assertEqual(budget.retry_candidates(result(graded(False), other), 1), [])

    def test_a_graded_run_that_ended_on_an_api_error_is_not_retried(self):
        # Claude Code can grade a run that ended on an API error (seen on 2.1.287).
        for error in [BAD_KEY, CREDIT, "exit 1: API Error: 529 Overloaded"]:
            run = {"passed": False, "error": error, "graders": [{"name": "g", "passed": False}]}
            self.assertEqual(budget.retry_candidates(result(run), 1), [])

    def test_a_graded_failure_with_no_error_is_retried(self):
        run = {"passed": False, "error": None, "graders": [{"name": "g", "passed": False}]}
        self.assertEqual(budget.retry_candidates(result(run), 1), ["case-0"])

    def test_a_suite_that_did_not_finish_is_not_retried(self):
        self.assertEqual(budget.retry_candidates(result(graded(False)), 2), [])
        self.assertEqual(budget.retry_candidates(result(graded(False)), 124), [])
        partial = dict(result(graded(False)), partial=True)
        self.assertEqual(budget.retry_candidates(partial, 1), [])

    def test_a_failure_only_the_log_shows_is_not_retried(self):
        self.assertEqual(budget.retry_candidates(result(graded(False)), 1, "Couldn't load 1 case file"), [])

    def test_a_json_that_is_not_a_result_is_not_retried(self):
        self.assertEqual(budget.retry_candidates(None, 1), [])
        self.assertEqual(budget.retry_candidates([], 1), [])


class RetryVerdictTest(unittest.TestCase):
    FIRST = result(graded(True), graded(False))  # case-1 failed

    def retried(self, *runs):
        return {"cases": [{"name": "case-1", "arms": {"with": list(runs)}}]}

    def test_passing_the_second_run_is_green_with_a_warning(self):
        code, warning, error = budget.retry_verdict(self.FIRST, 1, "", self.retried(graded(True)), 0)
        self.assertEqual((code, error), (0, None))
        self.assertIn("case-1 failed the first run and passed the second", warning)

    def test_the_weekly_run_fails_a_case_that_passed_only_the_second_time(self):
        code, warning, error = budget.retry_verdict(self.FIRST, 1, "", self.retried(graded(True)), 0, strict=True)
        self.assertEqual((code, warning), (1, None))
        self.assertIn("case-1 failed the first run and passed the second", error)
        self.assertEqual(budget.retry_verdict(self.FIRST, 1, "", self.retried(ungraded(CREDIT)), 1,
                                              strict=True)[0], 0)  # running out of budget stays green

    def test_failing_twice_is_red(self):
        code, warning, error = budget.retry_verdict(self.FIRST, 1, "", self.retried(graded(False)), 1)
        self.assertEqual((code, warning), (1, None))
        self.assertIn("case-1 failed twice", error)

    def test_a_case_missing_from_the_second_run_is_red(self):
        self.assertEqual(budget.retry_verdict(self.FIRST, 1, "", {"cases": []}, 0)[0], 1)
        self.assertEqual(budget.retry_verdict(self.FIRST, 1, "", None, 0)[0], 1)
        self.assertEqual(budget.retry_verdict(self.FIRST, 1, "", None, 137)[0], 137)

    def test_a_second_run_that_did_not_finish_is_red_without_blaming_the_case(self):
        stopped = {"passed": False, "error": "interrupted", "graders": [{"name": "g", "passed": False}]}
        for retry, code in [(None, 2), (None, 124), ({"cases": []}, 1),
                            (dict(self.retried(stopped), partial=True), 124),
                            (dict(self.retried(graded(False)), partial=True), 2)]:
            exit_code, warning, error = budget.retry_verdict(self.FIRST, 1, "", retry, code)
            self.assertEqual((exit_code, warning), (code, None))
            self.assertNotIn("failed twice", error)
            self.assertIn("did not settle case-1", error)

    def test_budget_running_out_on_the_second_run_is_green_with_a_warning(self):
        code, warning, error = budget.retry_verdict(self.FIRST, 1, "", self.retried(ungraded(CREDIT)), 1)
        self.assertEqual((code, error), (0, None))
        self.assertIn("no budget left", warning)
        self.assertIn("re-running case-1", warning)

    def test_another_error_on_the_second_run_is_red(self):
        self.assertEqual(budget.retry_verdict(self.FIRST, 1, "", self.retried(ungraded(BAD_KEY)), 2)[0], 2)

    def test_a_second_run_that_exits_non_zero_after_passing_is_red_without_blaming_the_case(self):
        code, _, error = budget.retry_verdict(self.FIRST, 1, "",
                                              self.retried(graded(True)), 1, "Couldn't load 1 case file")
        self.assertEqual(code, 1)
        self.assertNotIn("failed twice", error)

    def test_a_first_pass_that_could_not_be_retried_keeps_its_own_verdict(self):
        first = result(graded(False), ungraded(BAD_KEY))
        self.assertEqual(budget.retry_verdict(first, 1, "", self.retried(graded(True)), 0), (1, None, None))


class RetryMainTest(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.tmp = Path(self._tmp.name)
        self.addCleanup(self._tmp.cleanup)
        for name in ["case-0", "case-1"]:
            case = self.tmp / "evals-ci" / "routing" / name
            case.mkdir(parents=True)
            (case / "case.yaml").write_text(f"name: {name}\n")
            (case / "mocks").mkdir()
            (case / "mocks" / "m.json").write_text("{}")

    def run_retry(self, first, code=1):
        path = self.tmp / "routing.json"
        path.write_text(json.dumps(first))
        listing = self.tmp / "retried.txt"
        exit_code, stdout, _ = run_main(budget, [
            "retry", "--json", str(path), "--exit-code", str(code), "--from", str(self.tmp / "evals-ci"),
            "--into", str(self.tmp / "evals-retry"), "--list", str(listing)])
        self.assertEqual(exit_code, 0)
        return listing.read_text(), stdout

    def test_stages_the_failed_case_at_the_same_depth_with_its_files(self):
        listing, stdout = self.run_retry(result(graded(True), graded(False)))
        self.assertEqual(listing, "case-1\n")
        self.assertTrue((self.tmp / "evals-retry" / "routing" / "case-1" / "mocks" / "m.json").exists())
        self.assertFalse((self.tmp / "evals-retry" / "routing" / "case-0").exists())
        self.assertIn("case-1", stdout)

    def test_nothing_to_retry_writes_an_empty_list(self):
        listing, _ = self.run_retry(result(graded(True)), code=0)
        self.assertEqual(listing, "")
        self.assertFalse((self.tmp / "evals-retry").exists())

    def test_a_case_that_cannot_be_found_retries_nothing_and_says_so(self):
        first = {"cases": [{"name": "case-9", "arms": {"with": [graded(False)]}}]}
        listing, stdout = self.run_retry(first)
        self.assertEqual(listing, "")
        self.assertIn("::notice title=No second run::Cannot find case-9", stdout)

    def test_a_case_whose_name_differs_from_its_directory_is_found_by_name(self):
        (self.tmp / "evals-ci" / "routing" / "case-1" / "case.yaml").write_text('name: "renamed"\n')
        first = {"cases": [{"name": "renamed", "arms": {"with": [graded(False)]}}]}
        listing, _ = self.run_retry(first)
        self.assertEqual(listing, "renamed\n")
        self.assertTrue((self.tmp / "evals-retry" / "routing" / "case-1" / "case.yaml").exists())

    def test_verdict_reads_the_second_run(self):
        first, second = self.tmp / "routing.json", self.tmp / "retry.json"
        first.write_text(json.dumps(result(graded(True), graded(False))))
        args = ["verdict", "--json", str(first), "--exit-code", "1", "--retry-json", str(second)]
        with mock.patch.dict(os.environ, {"GITHUB_STEP_SUMMARY": ""}):
            second.write_text(json.dumps({"cases": [{"name": "case-1", "arms": {"with": [graded(True)]}}]}))
            code, stdout, _ = run_main(budget, args + ["--retry-exit-code", "0"])
            self.assertEqual(code, 0)
            self.assertIn("::warning title=Routing cases passed on a second run::", stdout)
            second.write_text(json.dumps({"cases": [{"name": "case-1", "arms": {"with": [graded(False)]}}]}))
            code, stdout, _ = run_main(budget, args + ["--retry-exit-code", "1"])
            self.assertEqual(code, 1)
            self.assertIn("::error title=Routing cases still failing after a second run::", stdout)
            second.write_text(json.dumps({"cases": [{"name": "case-1", "arms": {"with": [graded(True)]}}]}))
            code, stdout, _ = run_main(budget, args + ["--retry-exit-code", "0", "--strict"])
            self.assertEqual(code, 1)
            self.assertIn("::error title=Routing cases passed only on a second run::", stdout)

    def test_retry_json_needs_its_exit_code(self):
        with self.assertRaises(SystemExit):
            run_main(budget, ["verdict", "--json", "x", "--exit-code", "1", "--retry-json", "y"])


if __name__ == "__main__":
    unittest.main()
