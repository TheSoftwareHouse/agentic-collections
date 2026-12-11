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
SPEND_CAP = ("exit 1: API Error: Request rejected (429) · You have reached your specified "
             "API usage limits. You will regain access on 2027-01-01 at 00:00 UTC.")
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

    def test_success_runs_the_suite(self):
        self.assertIsNone(budget.preflight("m", "k", opener=lambda request, timeout: io.BytesIO(b"{}")))

    def test_no_credit_skips_the_suite(self):
        exc = http_error(400, {"error": {"type": "invalid_request_error",
                                         "message": "Your credit balance is too low to access the Anthropic API."}})
        self.assertTrue(budget.preflight("m", "k", opener=self.raising(exc)))

    def test_other_failures_run_the_suite(self):
        for exc in [http_error(401, {"error": {"type": "authentication_error", "message": "invalid x-api-key"}}),
                    urllib.error.URLError("unreachable"), TimeoutError()]:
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

    def test_no_credit_from_the_start_is_green(self):
        self.assertEqual(budget.verdict(result(ungraded(CREDIT), ungraded(CREDIT)), 1)[0], 0)

    def test_a_routing_failure_stays_red_even_when_budget_ran_out(self):
        self.assertEqual(budget.verdict(result(graded(False), ungraded(CREDIT)), 1), (1, None))

    def test_another_api_error_stays_red(self):
        self.assertEqual(budget.verdict(result(ungraded(BAD_KEY)), 2), (2, None))
        self.assertEqual(budget.verdict(result(ungraded(BAD_KEY), ungraded(CREDIT)), 1), (1, None))

    def test_cost_cap_or_timeout_without_a_budget_error_stays_red(self):
        self.assertEqual(budget.verdict(result(graded(True), ungraded("interrupted")), 2), (2, None))
        self.assertEqual(budget.verdict(result(graded(True)), 124), (124, None))

    def test_missing_json_keeps_the_exit_code(self):
        code, _, _ = run_main(budget, ["verdict", "--json", "/nonexistent/routing.json", "--exit-code", "1"])
        self.assertEqual(code, 1)


if __name__ == "__main__":
    unittest.main()
