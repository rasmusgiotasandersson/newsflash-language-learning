#!/usr/bin/env python3
"""Take a newer version of the kit from the upstream into this project. Run from the project:
    uv run .hemvist/update.py            (the upstream's latest master)
    uv run .hemvist/update.py v1.2       (a specific tag, branch or commit of the upstream)

The changes between your version and the new one are applied to .hemvist/ as a three-way patch, so edits
you made there are kept. Conflicts are left for you to resolve.
"""
import os
import subprocess
import sys

from lib import KIT, SOURCE_FILE, die, ensure_remote, git, kit_diff, require_project, resolve, source_get, source_set


def main():
    root = require_project()
    if git("status", "--porcelain", "--", KIT, cwd=root).strip():
        die("Commit your changes to .hemvist/ first.")
    if git("diff", "--cached", "--name-only", cwd=root).strip():
        die("Commit or unstage what is staged first.")
    ensure_remote(root)

    old = source_get("commit", root)
    wanted = sys.argv[1] if len(sys.argv) > 1 else os.environ.get("UPSTREAM_REF", "master")
    new = resolve(wanted, root)
    if not new:
        die(f"No such version in the upstream: {wanted}")
    short = lambda c: git("rev-parse", "--short", c, cwd=root).strip()
    if old == new:
        print(f"Already at {short(new)}.")
        return

    r = kit_diff(old, new, root)
    if r.returncode:
        die(f"Cannot compare with {short(old)}: it is missing from the upstream's history.")
    source_set("commit", new, root)
    git("add", SOURCE_FILE, cwd=root)
    if r.stdout.strip():
        a = subprocess.run(["git", "apply", "--3way", "--index"], cwd=root, input=r.stdout)
        if a.returncode:
            die("\nSome changes conflict with your edits to .hemvist/. Fix the files listed above, git add them,\n"
                "then commit. To give up instead: git reset --hard HEAD")
    git("commit", "-q", "--no-verify", "-m", f"Update {KIT} to {short(new)} (from {short(old)})", cwd=root)
    print(f"Updated .hemvist/ to {short(new)}.")


if __name__ == "__main__":
    main()
