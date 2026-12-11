#!/usr/bin/env python3
"""Turn a quality eval run into findings a person can act on.

`claude plugin eval --ablation with-without --json <file>` records every run of every
case, with and without the plugin. The numbers alone say little: a "with plugin" run
in which the skill never loaded is Claude without the skill, a grader that fails in
both arms usually means the case is broken, and a tie means the skill adds nothing.
This script reads one or more of those files and reports, per skill:

  🔴 BROKEN   something does not work — the result cannot be trusted or the skill hurts
  🟡 CHECK    something may be wrong — worth a closer look
  🟢 OK       the skill measurably improves the result

Each finding says why and what to look at next. A run counts as "with the skill" only
when the case's with-only Skill grader passed in it; the other "with plugin" runs are
left out of the comparison and reported.

Usage:
  python3 scripts/quality-report.py <result.json> [<result.json> ...]
  python3 scripts/quality-report.py --markdown <result.json>   # tables to paste into a PR or Slack
  python3 scripts/quality-report.py --brief findings.md <result.json>
      # also write the findings that need action, with paths, evidence and a verify command,
      # as a hand-off to Claude: "fix the findings in findings.md"

Standard library only. Exits 0 with a report, 2 when an input cannot be read.
"""

import json
import re
import shutil
import sys
import textwrap
import unicodedata
from pathlib import Path

EFFECT = 0.1          # a mean difference below this is "no measurable effect"
HARM = 0.15           # the skill arm this much below the baseline is "worse"
LOAD_OK = 0.8         # the skill loading in fewer runs than this is worth a look
UNSTABLE = 0.5        # a spread this wide inside one arm makes a mean unreliable
COST_RATIO = 1.3      # "same result, this much more expensive"

RED, YELLOW, GREEN = "🔴 BROKEN", "🟡 CHECK ", "🟢 OK    "
ORDER = {RED: 0, YELLOW: 1, GREEN: 2}


def skill_of(case):
    """The skill a case measures: the one its with-only Skill grader names."""
    for grader in case.get("graders", []):
        config = grader.get("config", {})
        if config.get("tool") == "Skill" and config.get("arm") == "with-only":
            match = re.search(r"([\w-]+)\"?\s*$", config.get("input_match", ""))
            if match:
                return match.group(1), grader["name"]
    return None, None


def mean(values):
    return sum(values) / len(values) if values else 0.0


def transcripts(runs, limit=2):
    paths = [r.get("tracePath") for r in runs if r.get("tracePath")]
    kept = [p for p in paths if Path(p).exists()]
    if kept:
        return "Transcripts: " + ", ".join(kept[:limit])
    return "Re-run with --keep-temp to keep the transcripts."


def scored(run):
    return {g["name"]: g.get("passed") for g in run.get("graders", []) if g.get("scored", True)}


def analyse(case):
    """Return (skill, verdict, findings, stats) for one case; verdict feeds the skill summary."""
    name = case["name"]
    skill, indicator = skill_of(case)
    arms = case.get("arms", {})
    with_runs, without_runs = arms.get("with", []), arms.get("without", [])
    findings = []

    def add(level, text, hint="", kind="decide"):
        findings.append((level, text, hint, kind))

    stats = {"case": name, "loaded": 0, "with_runs": len(with_runs), "with": None, "without": None, "decided_by": []}

    errored = [r for r in with_runs + without_runs if r.get("error")]
    if errored:
        add(RED, f"{len(errored)} run(s) ended with an error, so the results are incomplete.",
            f"First error: {str(errored[0]['error'])[:160]}", "fix-case")

    if not without_runs:
        add(RED, "there is no run without the plugin, so there is nothing to compare against.",
            "Run it with --ablation with-without.", "rerun")
        return skill, "unmeasured", findings, stats
    if not with_runs:
        add(RED, "there is no run with the plugin, so there is nothing to compare.",
            "The run probably stopped early (cost cap or error); re-run this case.", "rerun")
        return skill, "unmeasured", findings, stats

    if indicator:
        loaded = [r for r in with_runs
                  if any(g["name"] == indicator and g.get("passed") for g in r.get("graders", []))]
    else:
        loaded = list(with_runs)
        add(YELLOW, "the case has no with-only Skill grader, so it cannot tell whether the skill loaded; "
                    "every 'with plugin' run is counted as a skill run.", "", "fix-case")

    if with_runs and not loaded:
        add(RED, f"the skill never loaded (0 of {len(with_runs)} runs): every 'with plugin' result is "
                 "Claude without the skill, so the case says nothing about the skill.",
            f"Name the skill in the prompt: \"… with the {skill or '<skill>'} skill if you have it.\"", "fix-case")
        return skill, "unmeasured", findings, stats
    if with_runs and len(loaded) / len(with_runs) < LOAD_OK:
        add(YELLOW, f"the skill loaded in only {len(loaded)} of {len(with_runs)} runs; only those are compared.",
            "Read the result with care: it rests on few runs.", "rerun")

    w = [r["score"] for r in loaded]
    wo = [r["score"] for r in without_runs]
    mw, mwo = mean(w), mean(wo)
    delta = mw - mwo
    stats.update(loaded=len(loaded), **{"with": mw, "without": mwo})

    if max(w + wo) == 0:
        add(RED, "every run in both arms scored 0. The case itself is probably broken: its fixture, "
                 "prompt or graders.", transcripts(loaded + without_runs), "fix-case")
        return skill, "unmeasured", findings, stats

    # Per-grader pass counts: which checks separate the arms, and which fail everywhere.
    graders = sorted({g for r in loaded + without_runs for g in scored(r)})
    def passes(runs, g):
        return sum(1 for r in runs if scored(r).get(g))

    if delta <= -HARM:
        worse = [g for g in graders if passes(loaded, g) / len(loaded) < passes(without_runs, g) / len(without_runs)]
        stats["decided_by"] = worse
        add(RED, f"worse with the skill: {mw:.2f} vs {mwo:.2f} without. Fails more often: {', '.join(worse) or '—'}.",
            transcripts(loaded), "fix-skill")
        verdict = "worse"
    elif delta >= EFFECT:
        stats["decided_by"] = [g for g in graders
                               if passes(loaded, g) / len(loaded) > passes(without_runs, g) / len(without_runs)]
        verdict = "helps"
    else:
        add(YELLOW, f"no measurable effect: {mw:.2f} with the skill vs {mwo:.2f} without. "
                    "Claude does this as well without the skill.")
        verdict = "no effect"

    for g in graders:
        skill_fails = passes(loaded, g) == 0
        base_fails = passes(without_runs, g) == 0
        if skill_fails and base_fails and verdict != "helps":
            add(YELLOW, f"'{g}' fails in every run of both arms. That points at the case — its fixture, "
                        "grader or judge criteria — rather than at the skill.",
                "Read expected.md and one transcript. " + transcripts(loaded, 1), "fix-case")
        elif skill_fails:
            add(YELLOW, f"the skill fails '{g}' in every run it loaded ({len(loaded)} of {len(loaded)}): "
                        "a consistent gap in what the skill produces.",
                "Compare the skill's instructions with what this grader expects. " + transcripts(loaded, 1), "fix-skill")

    for label, scores in (("with the skill", w), ("without the plugin", wo)):
        if len(scores) > 1 and max(scores) - min(scores) >= UNSTABLE:
            add(YELLOW, f"unstable {label}: scores {', '.join(f'{s:.2f}' for s in scores)}.",
                "Re-run with more --runs before trusting the mean.", "rerun")

    cw = mean([r.get("costUsd", 0) for r in loaded])
    cwo = mean([r.get("costUsd", 0) for r in without_runs])
    if verdict == "no effect" and cwo and cw / cwo >= COST_RATIO:
        add(YELLOW, f"same result, {round((cw / cwo - 1) * 100)}% more expensive with the plugin "
                    f"(${cw:.2f} vs ${cwo:.2f} a run).")

    return skill, verdict, findings, stats


def load(paths):
    """Merge result files; return (cases, cost, runs, partial files).

    Cost is summed over the runs that end up in the report, judge included, so a case
    a later file replaces is not paid for twice."""
    cases, partial = {}, []
    for path in paths:
        data = json.loads(Path(path).read_text(encoding="utf-8"))
        if data.get("partial"):
            partial.append(str(path))
        suite = data.get("suite", {})
        for case in data.get("cases", []):
            case["_suite"] = suite
            cases[case["name"]] = case  # a later file replaces an earlier run of the same case
    all_runs = [r for case in cases.values() for v in case.get("arms", {}).values() for r in v]
    cost = sum((r.get("costUsd") or 0) + (r.get("judgeCostUsd") or 0) for r in all_runs)
    return list(cases.values()), cost, len(all_runs), partial


VERDICT = {"helps": "🟢 helps", "no effect": "🟡 no effect", "worse": "🔴 worse", "unmeasured": "🔴 not measured"}


def width(text):
    """Columns a string takes in a terminal: the status emoji take two."""
    return sum(2 if unicodedata.east_asian_width(ch) in "WF" else 1 for ch in text)


def pad(text, cols):
    return text + " " * (cols - width(text))


def box(headers, rows, widths):
    """A table with box-drawing borders; long cells wrap inside their column, and a
    newline in a cell starts a new line."""
    def line(left, mid, right):
        return left + mid.join("─" * (w + 2) for w in widths) + right

    def wrap(cell, w):
        lines = []
        for para in str(cell).split("\n"):
            lines += textwrap.wrap(para, w, break_on_hyphens=False, subsequent_indent="  " if para.startswith("• ") else "") or [""]
        return lines

    out = [line("┌", "┬", "┐"), "│" + "│".join(f" {pad(h, w)} " for h, w in zip(headers, widths)) + "│",
           line("├", "┼", "┤")]
    for i, row in enumerate(rows):
        cells = [wrap(c, w) for c, w in zip(row, widths)]
        for k in range(max(len(c) for c in cells)):
            out.append("│" + "│".join(f" {pad(c[k] if k < len(c) else '', w)} " for c, w in zip(cells, widths)) + "│")
        if i < len(rows) - 1:
            out.append(line("├", "┼", "┤"))
    out.append(line("└", "┴", "┘"))
    return out


def markdown(headers, rows):
    esc = lambda c: str(c).replace("|", "\\|")
    return ["| " + " | ".join(headers) + " |", "|" + "|".join(" :-- " for _ in headers) + "|"] + [
        "| " + " | ".join(esc(c) for c in row) + " |" for row in rows]


def sentence(text):
    return text[:1].upper() + text[1:]


def score(value):
    return "—" if value is None else f"{value:.2f}"


def change(stats):
    if stats["with"] is None or stats["without"] is None:
        return "—"
    return f"{stats['with'] - stats['without']:+.2f}"


def link(path):
    """The absolute path, as a clickable OSC 8 hyperlink when printing to a terminal."""
    absolute = str(Path(path).resolve())
    if sys.stdout.isatty():
        return f"\033]8;;file://{absolute}\033\\{absolute}\033]8;;\033\\"
    return absolute


def actionable_count(cases):
    return sum(1 for case in cases if any(f[0] != GREEN for f in analyse(case)[2]))


def report(cases, cost, runs, md=False, cols=None, brief_path=None):
    by_skill = {}
    for case in cases:
        skill, verdict, findings, stats = analyse(case)
        entry = by_skill.setdefault(skill or "(skill unknown)", {"cases": [], "findings": {}, "load": [0, 0]})
        entry["cases"].append((verdict, stats))
        if findings:
            entry["findings"][case["name"]] = sorted(findings, key=lambda f: ORDER[f[0]])
        _, indicator = skill_of(case)
        for r in case.get("arms", {}).get("with", []):
            entry["load"][1] += 1
            if not indicator or any(g["name"] == indicator and g.get("passed") for g in r.get("graders", [])):
                entry["load"][0] += 1

    cols = cols or shutil.get_terminal_size((150, 40)).columns
    out = ["# Quality report" if md else "QUALITY REPORT", "", f"{len(cases)} cases · {runs} runs · ${cost:.2f}", ""]
    for skill, entry in sorted(by_skill.items()):
        verdicts = [v for v, _ in entry["cases"]]
        counts = {k: verdicts.count(k) for k in VERDICT}
        loaded, total = entry["load"]
        out.append(f"## {skill}" if md else f"━━ {skill} " + "━" * max(0, min(cols, 120) - len(skill) - 4))
        out += ["", f"Skill loaded in {loaded} of {total} runs · helps {counts['helps']} · "
                    f"no effect {counts['no effect']} · worse {counts['worse']} · "
                    f"not measured {counts['unmeasured']}", ""]

        overall = []
        if counts["worse"]:
            overall.append(f"🔴 The skill makes the result worse in {counts['worse']} case(s): read those transcripts first.")
        measured = len(verdicts) - counts["unmeasured"]
        if measured and counts["no effect"] * 2 > measured:
            overall.append(f"🟡 No measurable effect in {counts['no effect']} of {measured} measured cases: the skill may "
                           "repeat what Claude already knows. Slim it down to what is specific to TSH.")
        if total and loaded / total < LOAD_OK:
            overall.append(f"🟡 The skill loaded in only {loaded} of {total} runs: check its description and routing "
                           "cases. Installed, it would often not run.")
        if overall:
            out += [("- " if md else "  ") + o for o in overall] + [""]

        order = list(VERDICT)
        ranked = sorted(entry["cases"], key=lambda e: (-order.index(e[0]), e[1]["case"]))
        headers = ["Case", "Skill loaded", "With skill", "Without", "Change", "Verdict", "Decided by"]
        rows = [[s["case"], f"{s['loaded']}/{s['with_runs']}", score(s["with"]), score(s["without"]), change(s),
                 VERDICT[v], ", ".join(s["decided_by"]) or "—"] for v, s in ranked]
        case_w = max(width(r[0]) for r in rows + [headers])
        fixed = case_w + 12 + 10 + 7 + 6 + 16 + 7 * 3 + 1
        out += markdown(headers, rows) if md else box(headers, rows, [case_w, 12, 10, 7, 6, 16, max(24, min(cols, 160) - fixed)])
        out.append("")

        if entry["findings"]:
            headers = ["", "Case", "What the run shows", "What to do"]
            rows = []
            for v, s in ranked:
                found = entry["findings"].get(s["case"])
                if not found:
                    continue
                bullet = (lambda t: "• " + t) if len(found) > 1 else (lambda t: t)
                rows.append([found[0][0].strip(), s["case"],
                             "\n".join(bullet(sentence(f[1])) for f in found),
                             "\n".join(bullet(f[2]) for f in found if f[2]) or "—"])
            if md:
                out += markdown(headers, rows)
            else:
                rest = max(60, min(cols, 160) - 9 - case_w - 13)
                out += box(headers, rows, [9, case_w, rest * 11 // 20, rest - rest * 11 // 20])
            out.append("")
    if brief_path:
        n = actionable_count(cases)
        out += [f"📄 Findings for Claude ({n} to act on): {link(brief_path)}" if n else
                f"📄 Findings for Claude: nothing to act on. {link(brief_path)}"]
        if n:
            out.append(f'   Hand it over with: "Fix the findings in {Path(brief_path).resolve()}"')
        out.append("")
    out.append("🔴 BROKEN: does not work or cannot be trusted · 🟡 CHECK: may be wrong, look closer · "
               "🟢 helps: the skill measurably improves the result")
    return "\n".join(out)



KIND = {
    "fix-skill": "Fix the skill",
    "fix-case": "Fix the case",
    "rerun": "Re-run to confirm",
    "decide": "Needs a person's decision",
}
KIND_ORDER = list(KIND)


def repo_paths(case, skill):
    """Repository-relative paths of the case directory and the skill's SKILL.md."""
    suite = case.get("_suite", {})
    root = Path(suite.get("root", "."))
    repo = next((p for p in [root, *root.parents] if (p / "plugins").is_dir() and (p / ".claude-plugin").is_dir()), root)
    case_dir = root / case.get("dir", case["name"])
    skill_md = next((p for p in (root / "skills" / (skill or "")).glob("SKILL.md")), None) if skill else None

    def rel(p):
        try:
            return str(Path(p).resolve().relative_to(repo.resolve()))
        except ValueError:
            return str(p)
    plugin = rel(root)
    return rel(case_dir), rel(skill_md) if skill_md else None, plugin


def last_answer(run):
    """The final answer of a run: the judge's evidence, or the kept transcript's last text."""
    for g in run.get("graders", []):
        if g.get("evidence"):
            return g["evidence"]
    path = run.get("tracePath")
    if path and Path(path).exists():
        last = ""
        for line in Path(path).read_text(encoding="utf-8").splitlines():
            try:
                event = json.loads(line)
            except ValueError:
                continue
            if event.get("type") == "assistant":
                for part in event.get("message", {}).get("content", []):
                    if part.get("type") == "text":
                        last = part["text"]
        return last
    return ""


def evidence(case, indicator):
    """Failed checks per arm, and the answer of the first run that failed a check."""
    lines, sample = [], None
    for arm, runs in (("with the plugin", case.get("arms", {}).get("with", [])),
                      ("without the plugin", case.get("arms", {}).get("without", []))):
        failed = {}
        for r in runs:
            for g in r.get("graders", []):
                if g.get("scored", True) and not g.get("passed"):
                    failed.setdefault(g["name"], []).append(g.get("explanation", ""))
            if indicator and any(g["name"] == indicator and not g.get("passed") for g in r.get("graders", [])):
                failed.setdefault("(skill did not load)", []).append("")
            if sample is None and r.get("score", 1) < 1:
                sample = (arm, r)
        if failed:
            lines.append(f"- Failed {arm}: " + "; ".join(
                f"`{g}` in {len(e)} of {len(runs)} runs" + (f" ({e[0]})" if e[0] else "") for g, e in failed.items()))
    if sample:
        answer = last_answer(sample[1]).strip()
        if answer:
            excerpt = answer if len(answer) <= 1200 else answer[:1200] + " …"
            lines.append(f"- Final answer of a run {sample[0]} that failed a check:")
            lines += ["", *("  > " + l for l in excerpt.splitlines()), ""]
        if sample[1].get("tracePath") and Path(sample[1]["tracePath"]).exists():
            lines.append(f"- Full transcript of that run: `{sample[1]['tracePath']}`")
    return lines


def brief(cases):
    """A Markdown hand-off: every finding that needs action, with what Claude needs to act on it."""
    items = []
    for case in cases:
        skill, verdict, findings, stats = analyse(case)
        _, indicator = skill_of(case)
        actionable = [f for f in findings if f[0] != GREEN]
        if not actionable:
            continue
        case_dir, skill_md, plugin = repo_paths(case, skill)
        kind = min((f[3] for f in actionable), key=KIND_ORDER.index)
        level = min((f[0] for f in actionable), key=lambda l: ORDER[l])
        items.append((ORDER[level], KIND_ORDER.index(kind), case["name"], level, kind, skill, skill_md, case_dir,
                      plugin, actionable, evidence(case, indicator)))
    items.sort()

    out = ["# Quality eval findings", "",
           "Work through the findings below, most severe first. For each one:", "",
           "1. Read the case's `expected.md` and the evidence, then decide whether the **skill** or the **case** is "
           "wrong. The label is a first guess, not a verdict.",
           "2. **Fix the skill** when it misses what `expected.md` asks for. Follow the repository's rules for "
           "changing a skill, and release it with `/releasing-a-plugin-change`.",
           "3. **Fix the case** only when its fixture, prompt or graders are wrong. Never loosen a grader or "
           "`expected.md` just to make a run pass; say in the change why the case was wrong.",
           "4. **Needs a person's decision**: propose a change and stop; do not slim or remove a skill unasked.",
           "5. Re-run the case with the command given and include the new report in your answer.", ""]
    if not items:
        out.append("No findings need action.")
    for n, (_, _, name, level, kind, skill, skill_md, case_dir, plugin, found, ev) in enumerate(items, 1):
        out += [f"## {n}. {level.strip()} · {KIND[kind]} · `{name}`", "",
                f"- Skill: `{skill or 'unknown'}`" + (f", `{skill_md}`" if skill_md else ""),
                f"- Case: `{case_dir}/` (the right answer is in `{case_dir}/expected.md`, the test data in "
                f"`{case_dir}/repo/`)", "", "**What the run shows**", ""]
        out += [f"- {sentence(f[1])}" for f in found]
        hints = [f[2] for f in found if f[2]]
        if hints:
            out += ["", "**Suggested next step**", ""] + [f"- {h}" for h in hints]
        if ev:
            out += ["", "**Evidence**", ""] + ev
        plugin_name = Path(plugin).name
        out += ["", "**Verify**", "", "```shell",
                f"scripts/run-quality-evals.sh {plugin_name} --case {name}", "```", ""]
    return "\n".join(out)


def main(argv=None):
    args = sys.argv[1:] if argv is None else argv
    if not args or any(a in ("-h", "--help") for a in args):
        print(__doc__.strip())
        return 0 if args else 2
    md = "--markdown" in args
    brief_path = None
    if "--brief" in args:
        i = args.index("--brief")
        if i + 1 >= len(args):
            print("--brief needs a file path", file=sys.stderr)
            return 2
        brief_path = args[i + 1]
        args = args[:i] + args[i + 2:]
    paths = [a for a in args if a != "--markdown"]
    try:
        cases, cost, runs, partial = load(paths)
    except (OSError, ValueError, KeyError) as exc:
        print(f"cannot read the results: {exc}", file=sys.stderr)
        return 2
    if brief_path:
        Path(brief_path).write_text(brief(cases) + "\n", encoding="utf-8")
    for path in partial:
        print(f"⚠ {path} is a partial result: the eval stopped early (cost cap or error), "
              "so some cases or runs are missing.", file=sys.stderr)
    print(report(cases, cost, runs, md=md, brief_path=brief_path))
    return 0


if __name__ == "__main__":
    sys.exit(main())
