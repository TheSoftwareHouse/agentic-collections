#!/usr/bin/env python3
"""Copy a capture test's exported attachments into the iteration directory under the
names the UI verification gate expects.

    name_capture_attachments.py <attachments-dir> <artifact-dir> [--states default,empty,...]

<attachments-dir> is the output of
`xcrun xcresulttool export attachments --path <bundle> --output-path <dir>`: the
exported files plus a `manifest.json` listing, per test, its attachments with
`exportedFileName` (the UUID-named file on disk) and `suggestedHumanReadableName`
(the attachment's own name as `<name>_<index>_<UUID>.<ext>`).

Each screenshot attachment named `<state>` becomes `actual-<state>.png`, and each
text attachment named `<state>-hierarchy` becomes `hierarchy-<state>.txt`. Every file
written is printed, one per line.

With --states, every named state must end with both files; a missing one is listed
on stderr and the exit code is 1. Without it, the script fails only when it wrote
nothing. Standard library only.
"""

import argparse
import json
import pathlib
import re
import shutil
import sys

SUFFIX = re.compile(r"_\d+_[0-9A-Fa-f-]{36}\.\w+$")


def fail(message):
    print(f"name_capture_attachments: {message}", file=sys.stderr)
    sys.exit(1)


def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("attachments_dir", type=pathlib.Path)
    parser.add_argument("artifact_dir", type=pathlib.Path)
    parser.add_argument("--states", help="comma-separated state names that must all be captured")
    args = parser.parse_args()

    manifest_path = args.attachments_dir / "manifest.json"
    if not manifest_path.is_file():
        fail(f"no manifest.json in {args.attachments_dir} - run xcresulttool export attachments first")
    if not args.artifact_dir.is_dir():
        fail(f"artifact directory {args.artifact_dir} does not exist")
    try:
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as error:
        fail(f"cannot read {manifest_path}: {error}")
    if not isinstance(manifest, list):
        fail(f"{manifest_path} is not a list of tests")

    written = []
    for test in manifest:
        for attachment in test.get("attachments", []) if isinstance(test, dict) else []:
            try:
                exported = attachment["exportedFileName"]
                name = SUFFIX.sub("", attachment["suggestedHumanReadableName"])
            except (KeyError, TypeError):
                fail(f"attachment entry without exportedFileName or suggestedHumanReadableName: {attachment!r}")
            if name.endswith("-hierarchy"):
                out = args.artifact_dir / f"hierarchy-{name[: -len('-hierarchy')]}.txt"
            elif exported.lower().endswith(".png"):
                out = args.artifact_dir / f"actual-{name}.png"
            else:
                continue
            source = args.attachments_dir / exported
            if not source.is_file():
                fail(f"manifest names {exported}, which is not in {args.attachments_dir}")
            shutil.copyfile(source, out)
            written.append(out.name)
            print(out.name)

    if args.states:
        missing = [
            f"{kind}-{state}.{ext}"
            for state in (s.strip() for s in args.states.split(",") if s.strip())
            for kind, ext in (("actual", "png"), ("hierarchy", "txt"))
            if f"{kind}-{state}.{ext}" not in written
        ]
        if missing:
            fail("incomplete capture, missing: " + ", ".join(missing))
    elif not written:
        fail("the manifest lists no screenshot or hierarchy attachment")


if __name__ == "__main__":
    main()
