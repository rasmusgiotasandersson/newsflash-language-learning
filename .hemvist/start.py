#!/usr/bin/env python3
"""Finish turning a folder that holds a copy of an upstream's core into a new project, as one commit. Run inside the folder, a
git repository that has .hemvist/ in it (the upstream's core at one commit) and nothing else:

    uv run .hemvist/start.py --upstream ADDRESS --commit SHA [--label NAME]

It pins the core to the upstream (.hemvist/upstream: the address and the commit; an upstream that is itself a project keeps
its own record of where its core came from, which does not travel), adds the starter files from .hemvist/skeleton/, fetches
the upstream's history as a fetch-only remote that never appears in the project's log, and commits everything with the
message "Start project from NAME SHORT". The desktop app's New project and new_project.py both end here, so a project made
either way is the same. Standard library only.
"""
import argparse
import os
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from lib import CORE, SOURCE_FILE, die, ensure_remote, git, source_set  # noqa: E402


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--upstream", required=True)
    ap.add_argument("--commit", required=True)
    ap.add_argument("--label", help="how the commit message names the upstream (default: the last part of its address)")
    a = ap.parse_args()
    root = Path.cwd()
    if not (root / CORE / "AGENTS.md").is_file():
        die(f"There is no {CORE}/ core in {root} to start a project from.")
    label = a.label or Path(a.upstream.rstrip("/").removesuffix(".git")).name
    short = a.commit[:7]
    git("rm", "-q", "--cached", "--ignore-unmatch", SOURCE_FILE, cwd=root)
    (root / SOURCE_FILE).unlink(missing_ok=True)
    source_set("url", a.upstream, root)
    source_set("commit", a.commit, root)
    # The environment of whoever runs this must not leak into the new project's own.
    env = {k: v for k, v in os.environ.items() if k != "VIRTUAL_ENV"}
    r = subprocess.run([sys.executable, str(root / CORE / "bootstrap.py")], cwd=root, capture_output=True, text=True, env=env)
    if r.returncode:
        die("Could not add the starter files: " + (r.stderr or r.stdout).strip().split("\n")[-1])
    ensure_remote(root)    # fetches the upstream's history as upstream/*, kept out of the project's log
    git("add", "-A", cwd=root)
    msg = f"Start project from {label} {short}"
    c = subprocess.run(["git", "commit", "-q", "--no-verify", "-m", msg], cwd=root, capture_output=True, text=True)
    if c.returncode:
        die("Could not commit (is your git name and email set?): " + (c.stderr or c.stdout).strip().split("\n")[-1])
    print(msg)


if __name__ == "__main__":
    main()
