#!/usr/bin/env python3
"""Smoke test for initializing-project-context: the edge cases a first run in an
empty folder never meets, each found once by running the scaffold by hand.

    python3 tests/smoke_test.py                 # files only, ~5 s
    python3 tests/smoke_test.py --with-claude   # also `claude plugin validate`

Everything happens in a temporary directory that is deleted afterwards. The
fixtures `git init` throwaway folders there to stand in for code repositories —
the scaffold itself never runs git. Nothing is registered with Claude Code:
wire_repos.py runs without --register and with its own TSH_CONTEXT_HOME, so the
settings merge is tested and the user's plugin state and registry are left alone —
neither is even read.

Exit 0 when every check passes, 1 otherwise.
"""

import importlib.util
import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

SKILL = Path(__file__).resolve().parents[1]
SCRIPTS = SKILL / "scripts"

results = []


def check(name, ok, detail=""):
    results.append(ok)
    print(f"  {'✔' if ok else '✘'} {name}" + (f" — {detail}" if detail and not ok else ""))


def run(cmd, cwd=None):
    r = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True)
    return r.returncode, r.stdout + r.stderr


def py(script, *args, cwd=None):
    return run([sys.executable, str(script), *map(str, args)], cwd=cwd)


def scaffold(*args, cwd=None):
    return py(SCRIPTS / "scaffold.py", "--name", "Acme Portal", "--owner-tbd", *args, cwd=cwd)


def probe(path):
    code, out = py(SCRIPTS / "probe.py", path)
    return json.loads(out) if code == 0 else {}


def git_repo(path):
    path.mkdir(parents=True, exist_ok=True)
    run(["git", "init", "-q"], cwd=path)
    return path


def gates(context):
    if not (context / "scripts").is_dir():
        missing = (1, f"{context} was not created")
        return missing, missing
    links = py(context / "scripts" / "check_links.py", cwd=context)
    tables = py(context / "scripts" / "check_tables.py", cwd=context)
    return links, tables


def knowledge_plugin():
    spec = importlib.util.spec_from_file_location("wire_repos", SCRIPTS / "wire_repos.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod.KNOWLEDGE_PLUGIN


def generated_leftovers(root):
    bad = []
    for f in root.rglob("*"):
        if "__SLUG__" in f.name or f.suffix == ".tmpl":
            bad.append(f.name)
        elif f.is_file() and f.suffix in {".md", ".json", ".py"} and "{{" in f.read_text(encoding="utf-8"):
            bad.append(f.relative_to(root).as_posix())
    return bad


def main():
    with_claude = "--with-claude" in sys.argv
    tmp = Path(tempfile.mkdtemp(prefix="pctx-smoke-")).resolve()
    # The scaffold refuses a name this machine already uses: give it an empty registry
    # and no Claude Code, so the person's own projects never decide the result.
    os.environ.update(TSH_CONTEXT_HOME=str(tmp / "registry"), TSH_CONTEXT_CLAUDE="")
    try:
        print("1. Empty folder, new catalog")
        code, out = scaffold("--slug", "acme", "--parent", tmp / "empty", cwd=tmp)
        ctx = tmp / "empty" / "acme" / "acme-context"
        check("scaffold exits 0", code == 0, out[-300:])
        check("context repository created", (ctx / "docs" / "README.md").is_file())
        check("no placeholder, __SLUG__ or .tmpl left", not generated_leftovers(ctx.parent),
              ", ".join(generated_leftovers(ctx.parent))[:300])
        claude_md = (ctx / "CLAUDE.md").read_text(encoding="utf-8") if (ctx / "CLAUDE.md").is_file() else ""
        reading = claude_md.partition("## How this knowledge base is read")[2].partition("\n## ")[0]
        check("CLAUDE.md declares how the knowledge base is read, with the defaults",
              "**Context map**" in reading
              and "**Binding decision statuses:** `Accepted`.\n" in reading
              and "**When two sources disagree**" in reading, reading[:300])
        plugin = ctx / "plugins" / "acme-shared"
        check("generated plugin ships no skill", not (plugin / "skills").exists()
              and not (plugin / "shared").exists())
        links, tables = gates(ctx)
        check("check_links.py passes", links[0] == 0, links[1][-300:])
        check("check_tables.py passes", tables[0] == 0, tables[1][-300:])
        todo = (ctx / "todo" / "README.md").read_text(encoding="utf-8") if (ctx / "todo" / "README.md").is_file() else ""
        check("a new knowledge base has todo/README.md with an empty list",
              "| ID | Finding | Evidence | Proposed action | Decides | Status |" in todo, todo[:200])
        questions = (ctx / "questions" / "README.md").read_text(encoding="utf-8") if (ctx / "questions" / "README.md").is_file() else ""
        check("a new knowledge base has questions/README.md with no card and an empty Closed table",
              "**0 open** · 0 business · 0 tech" in questions
              and "| ID | Question | Answer | Where it went | Closed |\n| --- | --- | --- | --- | --- |\n\n" in questions
              and "#### Q-" not in questions.split("## A card")[0], questions[:200])
        claude_md = (ctx / "CLAUDE.md").read_text(encoding="utf-8")
        check("a new knowledge base has the deprecation and citation conventions, linked from CLAUDE.md",
              all((ctx / "conventions" / f).is_file() for f in ("deprecation.md", "citations.md"))
              and "](conventions/deprecation.md)" in claude_md and "](conventions/citations.md)" in claude_md)
        check("the conventions delete by default and cite a question by its register file, never a card heading",
              "## Default: delete" in (ctx / "conventions" / "deprecation.md").read_text(encoding="utf-8")
              and "questions/README.md#" not in (ctx / "conventions" / "citations.md").read_text(encoding="utf-8"))
        baseline = (ctx / "docs" / "baseline" / "README.md").read_text(encoding="utf-8")
        check("a new knowledge base has no frozen scope and no contract rule in force",
              "**Not frozen.**" in baseline and "**Rules in force:** none beyond the defaults." in baseline
              and "> `XS is never a change request`" in baseline, baseline[-400:])
        register = SKILL.parent / "detecting-scope-changes" / "templates" / "change-requests.md.tmpl"
        copied = ctx / "docs" / "baseline" / "change-requests.md"
        shutil.copy(register, copied)
        links, tables = gates(ctx)
        check("the change-request register, copied into a knowledge base, passes the link and table checks",
              links[0] == 0 and tables[0] == 0, (links[1] + tables[1])[-300:])
        copied.unlink()
        for extra in ("check_decisions.py", "check_plugin.py", "check_conflicts.py"):
            r = py(ctx / "scripts" / extra, cwd=ctx)
            check(f"{extra} passes", r[0] == 0, r[1][-300:])
        check("checker scripts are executable",
              all((ctx / "scripts" / s).stat().st_mode & 0o111
                  for s in ("check_links.py", "check_tables.py", "check_decisions.py", "check_plugin.py",
                            "check_conflicts.py", "check_repo.py")))
        hook = ctx / ".githooks" / "pre-push"
        check("pre-push hook shipped and executable", hook.is_file() and bool(hook.stat().st_mode & 0o111))
        marker = ctx / ".tsh-worktree-only"
        check("worktree-only marker shipped, naming the opt-out",
              marker.is_file() and "deletes this file" in marker.read_text())
        r = py(ctx / "scripts" / "check_repo.py", cwd=ctx)
        check("check_repo.py runs every check and passes",
              r[0] == 0 and all(f"== {s}" in r[1] for s in
                                ("check_links.py", "check_tables.py", "check_decisions.py", "check_plugin.py",
                                 "check_conflicts.py")),
              r[1][-300:])
        register = ctx / "questions" / "README.md"
        clean = register.read_text(encoding="utf-8")
        register.write_text(clean.replace("## Open\n", "## Open\n\n<<<<<<< HEAD\nQ-012 from Gate 1\n=======\nQ-012 from Gate 1.5\n>>>>>>> docs/questions-gate-1-5\n", 1), encoding="utf-8")
        c = py(ctx / "scripts" / "check_conflicts.py", cwd=ctx)
        r = py(ctx / "scripts" / "check_repo.py", cwd=ctx)
        check("a register with git's conflict markers fails check_conflicts.py and check_repo.py",
              c[0] == 1 and c[1].count("questions/README.md:") == 3 and r[0] == 1
              and "FAIL: check_conflicts.py" in r[1], c[1][-300:] + r[1][-200:])
        register.write_text(clean.replace("## Open\n", "## Open\n\nA heading\n=======\n\n```text\n<<<<<<< HEAD\n```\n", 1), encoding="utf-8")
        c = py(ctx / "scripts" / "check_conflicts.py", cwd=ctx)
        check("a setext heading and a marker inside a code block pass check_conflicts.py",
              c[0] == 0, c[1][-300:])
        register.write_text(clean, encoding="utf-8")
        check("Bitbucket pipeline shipped", (ctx / "bitbucket-pipelines.yml").is_file())
        ignore = ctx / ".gitignore"
        check(".gitignore keeps a session's specifications/ out of git",
              ignore.is_file() and "specifications/" in ignore.read_text().splitlines())
        code, out = scaffold("--slug", "acme", "--parent", tmp / "empty", cwd=tmp)
        check("second run creates nothing", code == 0 and "Created (0)" in out, out[-200:])
        if with_claude:
            for target in (ctx, plugin):
                code, out = run(["claude", "plugin", "validate", str(target)])
                check(f"claude plugin validate {target.name}", code == 0, out[-300:])

        print("2. Existing folder with code repositories receives the knowledge base")
        cat = tmp / "brownfield"
        git_repo(cat / "api")
        git_repo(cat / "web")
        (cat / "web" / ".claude").mkdir()
        (cat / "web" / ".claude" / "settings.local.json").write_text(json.dumps(
            {"model": "keep-me", "enabledPlugins": {knowledge_plugin(): False}}))
        p = probe(cat)
        check("probe: can_be_catalog", p.get("can_be_catalog") is True)
        check("probe: siblings are the code repositories", p.get("siblings") == ["api", "web"], str(p.get("siblings")))
        code, out = scaffold("--slug", "acme", "--catalog-dir", cat, cwd=cat)
        check("scaffold exits 0", code == 0, out[-300:])
        check("context repository beside the code repositories", (cat / "acme-context" / "docs").is_dir())
        check("no catalog CLAUDE.md is written", not (cat / "CLAUDE.md").exists())
        env = dict(os.environ, TSH_CONTEXT_HOME=str(tmp / "registry"))
        r = subprocess.run([sys.executable, str(SCRIPTS / "wire_repos.py"), "--kb", str(cat / "acme-context"),
                            "--slug", "acme", "--self", "--commit", str(cat / "api"), "--local", str(cat / "web")],
                           capture_output=True, text=True, env=env)
        code, out = r.returncode, r.stdout + r.stderr
        check("wire_repos exits 0", code == 0, out[-300:])
        check("without a URL, commit mode falls back to local", "no URL yet" in out)
        api = json.loads((cat / "api" / ".claude" / "settings.local.json").read_text())
        check("code repository: absolute path source while there is no URL",
              api["extraKnownMarketplaces"]["acme-context"]["source"] == {"source": "directory", "path": str(cat / "acme-context")})
        check("code repository: both plugins enabled",
              api["enabledPlugins"].get("acme-shared@acme-context") is True
              and api["enabledPlugins"].get(knowledge_plugin()) is True)
        check("code repository: read access to the clone",
              api["permissions"]["additionalDirectories"] == [str(cat / "acme-context")])
        check("nothing committed-mode was written", not (cat / "api" / ".claude" / "settings.json").exists()
              and not (cat / "api" / "CLAUDE.md").exists())
        check("pointer block in CLAUDE.local.md", "tsh:project-context START" in (cat / "api" / "CLAUDE.local.md").read_text())
        excl = (cat / "api" / ".git" / "info" / "exclude").read_text()
        check("both local files excluded from git", "/CLAUDE.local.md" in excl and "/.claude/settings.local.json" in excl)
        _, st = run(["git", "status", "--porcelain"], cwd=cat / "api")
        check("git sees nothing new in the code repository", st.strip() == "", st)
        self_ = json.loads((cat / "acme-context" / ".claude" / "settings.json").read_text())
        check("context repository refers to itself with '.'",
              self_["extraKnownMarketplaces"]["acme-context"]["source"]["path"] == ".")
        web = json.loads((cat / "web" / ".claude" / "settings.local.json").read_text())
        check("existing settings key preserved", web.get("model") == "keep-me")
        check("an existing `false` for the knowledge plugin is not flipped",
              web["enabledPlugins"][knowledge_plugin()] is False)
        r = subprocess.run([sys.executable, str(SCRIPTS / "wire_repos.py"), "--kb", str(cat / "acme-context"),
                            "--slug", "acme", "--local", str(cat / "web")], capture_output=True, text=True, env=env)
        check("re-running replaces the block, never duplicates it",
              (cat / "web" / "CLAUDE.local.md").read_text().count("tsh:project-context START") == 1)

        print("3. Started inside a code repository")
        repo = git_repo(tmp / "projects-x" / "service")
        p = probe(repo)
        check("probe: cannot be the catalog", p.get("can_be_catalog") is False)
        check("probe: parent is usable", p.get("parent_is_git_repo") is False and p.get("parent_writable") is True)
        check("probe: parent_siblings include this repository", "service" in (p.get("parent_siblings") or []))

        print("4. Folder name that is not kebab-case")
        odd = tmp / "My_Project"
        odd.mkdir()
        p = probe(odd)
        check("probe: folder_name_is_slug is false", p.get("folder_name_is_slug") is False)
        check("probe: folder_slug is my-project", p.get("folder_slug") == "my-project", str(p.get("folder_slug")))
        code, out = scaffold("--slug", "my-project", "--catalog-dir", odd, cwd=odd)
        check("scaffold exits 0 and the folder keeps its name",
              code == 0 and (odd / "my-project-context" / "docs").is_dir(), out[-300:])
        code, _ = scaffold("--slug", "My Project", "--parent", tmp / "bad-slug", cwd=tmp)
        check("a non-kebab --slug is rejected with exit 2", code == 2)

        print("5. Layers typed in through Other")
        code, out = scaffold("--slug", "lay", "--parent", tmp / "layers",
                             "--layers", "data-pipelines", "qa", "quality", "mobile", cwd=tmp)
        lctx = tmp / "layers" / "lay" / "lay-context"
        amap = (lctx / "docs" / "README.md").read_text() if lctx.exists() else ""
        check("scaffold exits 0", code == 0, out[-300:])
        check("custom layer gets a workspace", (lctx / "docs" / "data-pipelines" / "CLAUDE.md").is_file())
        check("custom layer gets an area-map row", "(data-pipelines/README.md)" in amap)
        check("optional layer from its own template", (lctx / "docs" / "mobile" / "README.md").is_file())
        check("exact name of an always-created workspace: one row, not two",
              amap.count("(quality/README.md)") == 1)
        check("synonym is reported", "'qa' overlaps 'quality'" in out)
        links, tables = gates(lctx)
        check("gates pass with custom layers", links[0] == 0 and tables[0] == 0, (links[1] + tables[1])[-300:])
        code, _ = scaffold("--slug", "lay2", "--parent", tmp / "layers2", "--layers", "Bad_Layer", cwd=tmp)
        check("a non-kebab layer is rejected with exit 2", code == 2)

        print("6. The quality gate on an empty corpus")
        empty = git_repo(tmp / "empty-gate")
        (empty / "scripts").mkdir()
        for s in ("check_links.py", "check_tables.py"):
            shutil.copy(ctx / "scripts" / s, empty / "scripts" / s)
        for s in ("check_links.py", "check_tables.py"):
            code, out = py(empty / "scripts" / s, cwd=empty)
            check(f"{s} fails with nothing to check", code == 1 and "nothing to check" in out, out[-200:])
        fresh = tmp / "fresh-git"
        shutil.copytree(ctx, fresh)
        run(["git", "init", "-q"], cwd=fresh)
        code, out = py(fresh / "scripts" / "check_links.py", cwd=fresh)
        check("after git init with nothing committed: warns, walks the tree, passes",
              code == 0 and "no tracked files yet" in out, out[-300:])
        glossary = fresh / "docs" / "glossary.md"
        glossary.write_text(glossary.read_text(encoding="utf-8")
                            + "\nOpen findings: [todo](../todo/README.md).\n", encoding="utf-8")
        code, out = py(fresh / "scripts" / "check_links.py", cwd=fresh)
        check("check_links.py fails a link from docs/ into todo/",
              code == 1 and "forbidden link -> ../todo/README.md" in out, out[-300:])
        glossary.write_text(glossary.read_text(encoding="utf-8").replace(
            "\nOpen findings: [todo](../todo/README.md).\n", "\n"), encoding="utf-8")

        print("7. Heading links and the pre-push hook")
        code, out = py(fresh / "scripts" / "check_links.py", cwd=fresh)
        check("clean again after removing the todo link", code == 0, out[-300:])
        ok_links = ("\nSee [the reading rules](../CLAUDE.md#how-this-knowledge-base-is-read),"
                    " [Bitbucket's form](../CLAUDE.md#markdown-header-how-this-knowledge-base-is-read).\n")
        glossary.write_text(glossary.read_text(encoding="utf-8") + ok_links, encoding="utf-8")
        code, out = py(fresh / "scripts" / "check_links.py", cwd=fresh)
        check("a heading link resolves, in GitHub's and Bitbucket's form", code == 0, out[-300:])
        before = glossary.read_text(encoding="utf-8")
        glossary.write_text(before + "\nCite a record as `[0004](../decisions/0004-x.md)`, or"
                            " ``[Q-1](`../no-such.md`)`` with backticks inside.\n", encoding="utf-8")
        code, out = py(fresh / "scripts" / "check_links.py", cwd=fresh)
        check("check_links.py skips a link inside inline code", code == 0, out[-300:])
        glossary.write_text(before + "\nSee `code` and then [this](no-such-file.md).\n", encoding="utf-8")
        code, out = py(fresh / "scripts" / "check_links.py", cwd=fresh)
        check("a real link beside inline code is still checked", code == 1 and "no-such-file.md" in out, out[-300:])
        glossary.write_text(before, encoding="utf-8")
        clean = glossary.read_text(encoding="utf-8")
        for bad in ("../CLAUDE.md#no-such-heading", "#no-such-heading"):
            glossary.write_text(clean + f"\n[broken]({bad})\n", encoding="utf-8")
            code, out = py(fresh / "scripts" / "check_links.py", cwd=fresh)
            check(f"check_links.py fails a broken heading link ({bad})",
                  code == 1 and "no such heading" in out, out[-300:])
        code, out = py(fresh / "scripts" / "check_repo.py", cwd=fresh)
        check("check_repo.py fails when one check fails", code == 1 and "FAIL: check_links.py" in out, out[-300:])

        def pre_push(line):
            r = subprocess.run(["sh", ".githooks/pre-push", "origin", "unused"], cwd=fresh, input=line + "\n",
                               capture_output=True, text=True)
            return r.returncode, r.stdout + r.stderr

        zero, sha = "0" * 40, "1" * 40
        code, out = pre_push(f"refs/heads/docs-x {sha} refs/heads/docs-x {zero}")
        check("pre-push refuses a branch while a check fails", code == 1 and "a check failed" in out, out[-300:])
        glossary.write_text(clean, encoding="utf-8")
        code, out = pre_push(f"refs/heads/docs-x {sha} refs/heads/docs-x {zero}")
        check("pre-push lets a clean branch through", code == 0 and "every check passed" in out, out[-300:])
        code, out = pre_push(f"refs/heads/main {sha} refs/heads/main {'2' * 40}")
        check("pre-push refuses a push to the default branch", code == 1 and "pull request" in out, out[-300:])
        code, out = pre_push(f"(delete) {zero} refs/heads/main {'2' * 40}")
        check("pre-push refuses deleting the default branch", code == 1, out[-300:])
        code, out = pre_push(f"refs/heads/main {sha} refs/heads/main {zero}")
        check("pre-push allows creating the default branch on an empty remote", code == 0, out[-300:])
        # A remote whose default branch is master, and a clone that never learnt origin/HEAD:
        # the hook asks the remote, so a direct push to master is refused too.
        legacy = tmp / "legacy.git"
        subprocess.run(["git", "init", "--quiet", "--bare", "--initial-branch=master", str(legacy)], check=True,
                       env=dict(os.environ, GIT_CONFIG_GLOBAL=os.devnull, GIT_CONFIG_NOSYSTEM="1"))
        seed = tmp / "legacy-seed"
        seed.mkdir()
        seed_env = dict(os.environ, GIT_CONFIG_GLOBAL=os.devnull, GIT_CONFIG_NOSYSTEM="1",
                        GIT_AUTHOR_NAME="Test", GIT_AUTHOR_EMAIL="test@example.invalid",
                        GIT_COMMITTER_NAME="Test", GIT_COMMITTER_EMAIL="test@example.invalid")
        for cmd in (["init", "--quiet"], ["commit", "--quiet", "--allow-empty", "-m", "seed"],
                    ["push", "--quiet", "--no-verify", str(legacy), "HEAD:refs/heads/master"]):
            subprocess.run(["git", *cmd], cwd=seed, env=seed_env, check=True, capture_output=True)
        r = subprocess.run(["sh", ".githooks/pre-push", str(legacy), str(legacy)], cwd=fresh,
                           input=f"refs/heads/master {sha} refs/heads/master {'2' * 40}\n",
                           capture_output=True, text=True)
        check("pre-push asks the remote for its default branch when origin/HEAD is unknown",
              r.returncode == 1 and "'master'" in r.stdout, (r.stdout + r.stderr)[-300:])

    finally:
        shutil.rmtree(tmp, ignore_errors=True)

    failed = results.count(False)
    print(f"\n{len(results) - failed}/{len(results)} passed" + (f", {failed} FAILED" if failed else ""))
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
