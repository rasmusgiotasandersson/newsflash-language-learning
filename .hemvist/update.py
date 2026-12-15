#!/usr/bin/env python3
"""Take a newer version of the kit from the upstream into this project. Run from the project:
    uv run .hemvist/update.py            (the upstream's latest master)
    uv run .hemvist/update.py v1.2       (a specific tag, branch or commit of the upstream)

The changes between your version and the new one are applied to .hemvist/ as a three-way patch, so edits
you made there are kept. Conflicts are left for you to resolve. Then, in a commit of its own, starter files the
new version adds to .hemvist/skeleton/ (such as PLAN.md) are copied into the project when it has none (files it
already has, or once deleted, are left alone), and the copy of .hemvist/AGENTS.md preloaded in the root AGENTS.md
is brought up to date unless AGENTS.md has changes of your own not yet committed.

    uv run .hemvist/update.py --finish OLD NEW
does only that second step, for the versions between OLD and NEW: what to run after an update made by an older
update.py, which didn't.
"""
import os
import re
import shutil
import subprocess
import sys

from lib import KIT, SOURCE_FILE, die, ensure_remote, git, kit_diff, require_project, resolve, source_get, source_set


def main():
    root = require_project()
    if sys.argv[1:2] == ["--finish"]:
        if len(sys.argv) != 4:
            die("Usage: update.py --finish OLD NEW")
        old, new = (resolve(r, root) for r in sys.argv[2:4])
        if not old or not new:
            die("No such version in the upstream.")
        finish(old, new, root)
        return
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
    finish(old, new, root)


def finish(old, new, root):
    """What a kit update changes outside .hemvist/, as one commit: the starter files new in the kit's skeleton between
    two upstream commits that the project lacks (only new ones: a starter file the project once had and deleted stays
    deleted), and the root AGENTS.md's preloaded copy of the kit's rules."""
    skeleton = f"{KIT}/skeleton/"
    added = git("diff", "--name-only", "--diff-filter=A", old, new, "--", skeleton, cwd=root).split()
    copied = []
    for f in added:
        rel = f[len(skeleton):]
        src, dst = root / f, root / rel
        if src.is_file() and not dst.exists():
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src, dst)
            if rel == "PLAN.md":
                drop_first_task(root, dst)
            copied.append(rel)
    agents, sync = root / "AGENTS.md", root / KIT / "scripts" / "sync_agent_context.py"
    synced = False
    if agents.is_file() and sync.is_file() and not git("status", "--porcelain", "--", "AGENTS.md", cwd=root).strip():
        before = agents.read_bytes()
        subprocess.run([sys.executable, str(sync)], cwd=root, capture_output=True)
        synced = agents.read_bytes() != before
    if not copied and not synced:
        return
    git("add", "--", *copied, *(["AGENTS.md"] if synced else []), cwd=root)
    parts = ([f"add the kit's new starter files ({', '.join(copied)})"] if copied else []) + (["bring AGENTS.md's preload up to date"] if synced else [])
    message = " and ".join(parts)
    git("commit", "-q", "--no-verify", "-m", message[0].upper() + message[1:], cwd=root)
    print(message[0].upper() + message[1:] + ".")


def drop_first_task(root, plan):
    """The starter plan's items point to PROJECT.md's first task (the interview). A project that has done it, and so
    deleted that section, gets the plan without them."""
    project = root / "PROJECT.md"
    if project.is_file() and "## First task" in project.read_text(encoding="utf-8"):
        return
    lines = plan.read_text(encoding="utf-8").splitlines(keepends=True)
    kept = "".join(l for l in lines if not (l.startswith("- ") and "(PROJECT.md)" in l))
    plan.write_text(re.sub(r"\n{3,}", "\n\n", kept), encoding="utf-8")


if __name__ == "__main__":
    main()
