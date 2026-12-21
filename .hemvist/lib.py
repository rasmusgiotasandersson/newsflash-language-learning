"""Shared by update.py, contribute.py, bootstrap.py and new_project.py. Standard library only.

A project's copy of Hemvist core is its .hemvist/ folder. Where it came from is recorded inside it, in .hemvist/upstream (git-config format):
    [upstream] url = <address of the upstream>   commit = <upstream commit .hemvist/ was last synced to>
The upstream is the repository the core is taken from and improvements are sent back to. A repo without the file is
an upstream itself: its .hemvist/ is the source.
"""
import re
import subprocess
import sys
from pathlib import Path

CORE = ".hemvist"
SOURCE_FILE = f"{CORE}/upstream"
REMOTE = "upstream"


def die(*message):
    print(*message, file=sys.stderr)
    sys.exit(1)


def git(*args, cwd=None, check=True, input=None):
    """Run git; return its stdout as text. check=False returns the CompletedProcess's stdout even on failure."""
    r = subprocess.run(["git", *args], cwd=cwd, input=input, capture_output=True)
    if check and r.returncode:
        die(r.stderr.decode(errors="replace").strip() or f"git {' '.join(args)} failed")
    return r.stdout.decode(errors="replace")


def git_ok(*args, cwd=None):
    return subprocess.run(["git", *args], cwd=cwd, capture_output=True).returncode == 0


def project_root():
    return Path(git("rev-parse", "--show-toplevel").strip())


def source_get(key, root):
    return git("config", "-f", str(root / SOURCE_FILE), f"upstream.{key}", cwd=root, check=False).strip()


def source_set(key, value, root):
    git("config", "-f", str(root / SOURCE_FILE), f"upstream.{key}", value, cwd=root)


def require_project():
    root = project_root()
    if not (root / SOURCE_FILE).exists():
        die(f"This repo has no upstream (no {SOURCE_FILE}): its {CORE}/ is the source, so there is nothing to update from or send to.")
    return root


def ensure_remote(root):
    """The upstream is a fetch-only remote named `upstream`. Its branches arrive as upstream/*, its tags under
    refs/upstream-tags/ (outside refs/tags/, so `git push --tags` never sends them), and nothing of it is pushed to the
    project's own origin. A remote of that name the person set up themself, for something else, is left alone."""
    url = source_get("url", root)
    if git_ok("remote", "get-url", REMOTE, cwd=root):
        ours = git("config", f"remote.{REMOTE}.pushurl", cwd=root, check=False).strip() == "DISABLED"
        if not ours:
            die(f"This repo already has a remote named '{REMOTE}' for something else. Rename it (git remote rename {REMOTE} <name>), then run this again.")
        git("remote", "set-url", REMOTE, url, cwd=root)
    else:
        git("remote", "add", REMOTE, url, cwd=root)
        git("config", f"remote.{REMOTE}.pushurl", "DISABLED", cwd=root)
        git("config", f"remote.{REMOTE}.tagopt", "--no-tags", cwd=root)
        git("config", "--replace-all", f"remote.{REMOTE}.fetch", f"+refs/heads/*:refs/remotes/{REMOTE}/*", cwd=root)
        git("config", "--add", f"remote.{REMOTE}.fetch", f"+refs/tags/*:refs/{REMOTE}-tags/*", cwd=root)
    git("fetch", "-q", REMOTE, cwd=root)


def default_branch(root, url=None):
    """The branch the upstream's host (or the given address's) serves by default (main, master or anything else), or None when it cannot be asked."""
    r = subprocess.run(["git", "ls-remote", "--symref", url or source_get("url", root), "HEAD"], cwd=root, capture_output=True, text=True)
    m = re.search(r"ref: refs/heads/(\S+)\s+HEAD", r.stdout) if r.returncode == 0 else None
    return m.group(1) if m else None


def resolve(ref, root):
    """A tag, branch or commit in the upstream's history -> commit id, or None."""
    for candidate in (f"refs/{REMOTE}-tags/{ref}", f"refs/remotes/{REMOTE}/{ref}", ref):
        r = subprocess.run(["git", "rev-parse", "-q", "--verify", f"{candidate}^{{commit}}"], cwd=root, capture_output=True, text=True)
        if r.returncode == 0:
            return r.stdout.strip()
    return None


def core_diff(old, new, root):
    """The changes to the core between two upstream commits, as a patch. The upstream's own record of where its core
    came from (when the upstream is itself a project) is not part of it."""
    return subprocess.run(["git", "diff", "--binary", old, new, "--", CORE, f":(exclude){SOURCE_FILE}"], cwd=root, capture_output=True)


def need_uv():
    import shutil
    if not shutil.which("uv"):
        die("uv is missing. It runs the core's Python scripts on every operating system and brings the Python version it needs.\n"
            "Install it by following https://docs.astral.sh/uv/getting-started/installation/ (it lists each OS), then run this again.")
