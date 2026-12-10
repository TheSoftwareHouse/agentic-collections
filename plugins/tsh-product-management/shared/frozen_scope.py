#!/usr/bin/env python3
"""Copy the agreed scope out of a knowledge base, as it stood at its tag, into a new
folder outside the knowledge base, so a reader compares against the frozen version and
never against documents that changed since.

    frozen_scope.py export <KB> <tag> [<path> ...]

<KB> is a checkout of a context repository: the person's clone or a write worktree.
<tag> is the tag `docs/baseline/README.md` names for the agreed scope; each <path> is
a file or folder that README lists, relative to the repository root. With no path, the
whole tree at the tag is copied.

Read-only on the repository: it runs `rev-parse`, `ls-tree` and `cat-file`, nothing
that changes a ref, the index or the working tree, and nothing that reaches the
network. A tag missing from the clone is not fetched here; the sync fetches tags with
the default branch. Only regular files are copied; links and submodules are skipped.

Prints, on success:

    DIR=/abs/path       a new folder in the system's temporary directory
    TAG=<tag>
    COMMIT=<sha>        the commit the tag points to
    FILES=<n>

Exit 0 on success; 1 when the tag is not in this clone; 2 on bad input: not a context
repository, an unusable tag or path, or a path the tag does not hold.
"""

import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path, PurePosixPath

TAG_RE = re.compile(r"[A-Za-z0-9][A-Za-z0-9._/-]{0,100}")


def git(cwd, *args):
    r = subprocess.run(["git", "-C", str(cwd), *args], capture_output=True)
    return r.returncode, r.stdout, r.stderr.decode("utf-8", "replace").strip()


def fail(code, msg):
    print(msg, file=sys.stderr)
    return code


def is_context_checkout(path):
    code, top, _ = git(path, "rev-parse", "--show-toplevel")
    if code != 0 or Path(top.decode().strip()).resolve() != path:
        return False
    try:
        name = json.loads((path / ".claude-plugin" / "marketplace.json").read_text(encoding="utf-8")).get("name")
    except (OSError, ValueError):
        return False
    return isinstance(name, str) and name.endswith("-context")


def clean_path(raw):
    """A repository-relative path that cannot leave the repository, or None."""
    p = PurePosixPath(raw.strip().rstrip("/"))
    if not raw.strip() or p.is_absolute() or ".." in p.parts or str(p) in ("", "."):
        return None
    return str(p)


def export(kb, tag, raw_paths):
    kb = Path(kb).resolve()
    if not is_context_checkout(kb):
        return fail(2, f"{kb} is not a checkout of a context repository. Nothing copied.")
    if not TAG_RE.fullmatch(tag) or ".." in tag:
        return fail(2, f"'{tag}' is not a usable tag name. Nothing copied.")
    paths = []
    for raw in raw_paths:
        p = clean_path(raw)
        if p is None:
            return fail(2, f"'{raw}' is not a path inside the repository. Nothing copied.")
        paths.append(p)

    code, out, _ = git(kb, "rev-parse", "--verify", "--quiet", f"refs/tags/{tag}^{{commit}}")
    if code != 0:
        return fail(1, f"The tag {tag} is not in this clone. Sync it first; if it is still missing,"
                       " the tag was never pushed: ask the repository owner. Nothing copied.")
    commit = out.decode().strip()

    code, out, err = git(kb, "ls-tree", "-r", "-z", commit, "--", *paths)
    if code != 0:
        return fail(2, f"Could not list {tag}: {err}")
    entries = []
    for item in out.decode("utf-8", "surrogateescape").split("\0"):
        if not item:
            continue
        meta, _, name = item.partition("\t")
        mode, kind, sha = meta.split()
        if kind == "blob" and mode in ("100644", "100755"):
            entries.append((name, sha))
    for p in paths:
        if not any(name == p or name.startswith(p + "/") for name, _ in entries):
            return fail(2, f"{tag} holds no file at {p}. Check the paths docs/baseline/README.md lists."
                           " Nothing copied.")

    dest = Path(tempfile.mkdtemp(prefix=f"{kb.name}-scope-")).resolve()
    for name, sha in entries:
        target = (dest / name).resolve()
        if dest not in target.parents:
            return fail(2, f"Refused to copy {name}: it would land outside {dest}.")
        code, data, err = git(kb, "cat-file", "blob", sha)
        if code != 0:
            return fail(2, f"Could not read {name} at {tag}: {err}")
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
    print(f"DIR={dest}\nTAG={tag}\nCOMMIT={commit}\nFILES={len(entries)}")
    return 0


def main():
    args = sys.argv[1:]
    if len(args) < 3 or args[0] != "export":
        return fail(2, __doc__.split("\n\n")[1])
    return export(args[1], args[2], args[3:])


if __name__ == "__main__":
    sys.exit(main())
