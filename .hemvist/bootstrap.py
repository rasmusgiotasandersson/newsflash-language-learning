#!/usr/bin/env python3
"""Run from a repo that has the core in .hemvist/ (new_project.py does this for a new project; run it again
once in a fresh clone of an existing project to enable its pre-commit hook):
    uv run .hemvist/bootstrap.py

Copies the project-owned skeleton files (never overwriting), links the commands directory, enables the
pre-commit hook and locks the Python environment (uv).
"""
import os
import re
import shutil
import subprocess
import sys

from lib import die, git, need_uv, project_root

JUNK = {".DS_Store", "Thumbs.db", "desktop.ini"}


def main():
    root = project_root()
    os.chdir(root)
    skeleton = root / ".hemvist" / "skeleton"
    if not skeleton.is_dir():
        die("No .hemvist/skeleton: this repo has no core.")

    for src in sorted(skeleton.rglob("*")):          # never overwrite a file the project already owns
        if src.name in JUNK:
            continue
        dst = root / src.relative_to(skeleton)
        if src.is_dir():
            dst.mkdir(exist_ok=True)
        elif not dst.exists():
            shutil.copy2(src, dst)

    link, target = root / ".claude" / "commands", root / ".hemvist" / "commands"
    link.parent.mkdir(exist_ok=True)
    if not (link.exists() or link.is_symlink()):
        try:
            os.symlink(os.path.join("..", ".hemvist", "commands"), link, target_is_directory=True)
        except (OSError, NotImplementedError):
            shutil.copytree(target, link)
            print("Note: a symbolic link could not be created (on Windows that needs Developer Mode), so .claude/commands is a copy.\n"
                  "Run this script again after updating the core to refresh it.")
    elif link.is_dir() and not link.is_symlink():    # the copy made above on an earlier run
        shutil.copytree(target, link, dirs_exist_ok=True)

    git("config", "core.hooksPath", ".hemvist/githooks", cwd=root)
    # The folder name becomes the package name, which may only hold letters, digits, - _ and .
    name = re.sub(r"^[^A-Za-z0-9]+|[^A-Za-z0-9]+$", "", re.sub(r"[^A-Za-z0-9._-]+", "-", root.name)) or "project"
    pyproject = root / "pyproject.toml"
    if pyproject.exists():
        pyproject.write_text(pyproject.read_text(encoding="utf-8").replace("CHANGE-ME", name), encoding="utf-8")
    need_uv()
    subprocess.run(["uv", "run", ".hemvist/scripts/sync_agent_context.py"], cwd=root, check=True)
    subprocess.run(["uv", "lock"], cwd=root, check=True)
    print("Done. Next: start your AI coding agent in this folder. In a new project, say hello and it begins the first conversation.")


if __name__ == "__main__":
    main()
