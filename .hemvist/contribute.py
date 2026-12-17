#!/usr/bin/env python3
"""Send improvements you committed to .hemvist/ back to the upstream. Run from the project:
    uv run .hemvist/contribute.py

Your commits that touched .hemvist/ are applied, with their messages, to a new branch cut from the upstream's
latest master and pushed. A github.com upstream gets a fork and a pull request, or, when it is your own, the branch
and a pull request without a fork (needs the GitHub CLI, signed in with `gh auth login`; the push uses that sign-in).
Any other address gets the branch to review and merge.
"""
import os
import re
import shutil
import subprocess
import tempfile
import time

from lib import CORE, REMOTE, SOURCE_FILE, die, ensure_remote, git, require_project, resolve, source_get


def gh(*args):
    r = subprocess.run(["gh", *args], capture_output=True, text=True)
    if r.returncode:
        die(f"gh {' '.join(args)} failed: {r.stderr.strip()}")
    return r.stdout.strip()


def push_as_gh(address, branch, cwd):
    """Push with the GitHub CLI's sign-in. Git's own stored password may belong to another account, and git deletes it
    when a push is refused. A fork that was just made can take a few seconds to accept a push."""
    command = ["git", "-c", "credential.helper=", "-c", "credential.helper=!gh auth git-credential", "push", "-q", address, branch]
    for wait in (2, 5, 10, None):
        r = subprocess.run(command, cwd=cwd, capture_output=True, text=True)
        if not r.returncode:
            return
        if wait is None:
            die(r.stderr.strip())
        time.sleep(wait)


def describe(tip, cwd):
    """The pull request's title and text, from the commits being sent. (`gh pr create --fill` reads them from the project's
    own history, which shares none with the upstream, and titles several commits after the branch.)"""
    log = git("log", "--reverse", "--format=%s%x00%b%x00", f"{tip}..HEAD", cwd=cwd).split("\0")
    commits = [(s.strip(), b.strip()) for s, b in zip(log[::2], log[1::2])]
    if len(commits) == 1:
        return commits[0]
    title = f"{commits[0][0]} (and {len(commits) - 1} more)"
    return title, "\n\n".join(f"## {s}\n\n{b}".strip() for s, b in commits)


def main():
    root = require_project()
    if git("status", "--porcelain", "--", CORE, cwd=root).strip():
        die("Commit your changes to .hemvist/ first.")
    ensure_remote(root)
    url = source_get("url", root)
    base = os.environ.get("UPSTREAM_REF", "master")
    tip = resolve(base, root)
    if not tip:
        die(f"The upstream has no '{base}' branch.")

    # What to send: commits that changed .hemvist/ (not updates), after the last contribution.
    r = subprocess.run(["git", "rev-parse", "-q", "--verify", f"refs/{REMOTE}/contributed"], cwd=root, capture_output=True, text=True)
    since = r.stdout.strip()
    log = ["log", "--reverse", "--no-merges", "--format=%H", f"{since}..HEAD" if since else "HEAD", "--", CORE]
    commits = []
    for c in git(*log, cwd=root).split():
        files = git("diff-tree", "--root", "--no-commit-id", "--name-only", "-r", c, cwd=root).split("\n")
        files = [f for f in files if f]
        if SOURCE_FILE in files:
            continue
        if any(not f.startswith(".hemvist/") for f in files):
            die(f"Commit {git('log', '-1', '--format=%h %s', c, cwd=root).strip()} changes .hemvist/ and other files. "
                f"Split it so the {CORE}/ part stands alone.")
        commits.append(c)
    if not commits:
        print("No new commits to .hemvist/ to send.")
        return

    from datetime import datetime
    branch = "contrib/" + datetime.now().strftime("%Y%m%d-%H%M%S")
    wt = os.path.join(tempfile.mkdtemp(), "wt")
    git("worktree", "add", "-q", "-b", branch, wt, tip, cwd=root)
    try:
        sent = 0
        for c in commits:
            patch = subprocess.run(["git", "diff", "--binary", f"{c}^", c, "--", CORE, f":(exclude){SOURCE_FILE}"], cwd=root, capture_output=True).stdout
            if subprocess.run(["git", "apply", "--3way", "--index"], cwd=wt, input=patch).returncode:
                die(f"Commit {git('log', '-1', '--format=%h %s', c, cwd=root).strip()} does not apply to the upstream's latest version. "
                    "If it builds on an earlier contribution that is not merged yet, wait for that; otherwise run .hemvist/update.py, then try again.")
            if subprocess.run(["git", "diff", "--cached", "--quiet"], cwd=wt).returncode == 0:
                continue   # already in the upstream
            git("commit", "-q", "--no-verify", "-C", c, cwd=wt)
            sent += 1
        if not sent:
            git("update-ref", f"refs/{REMOTE}/contributed", "HEAD", cwd=root)
            print("Everything is already in the upstream.")
            return
        if "github.com" in url:
            if not shutil.which("gh"):
                die("The GitHub CLI is needed: https://cli.github.com, then run: gh auth login")
            repo = re.sub(r"\.git$", "", re.sub(r"^.*github\.com[:/]", "", url))
            login = gh("api", "user", "-q", ".login")
            if repo.split("/")[0].lower() == login.lower():
                full = repo   # your own upstream cannot be forked: the branch goes into it
            else:
                full = gh("api", "-X", "POST", f"repos/{repo}/forks", "-q", ".full_name")   # the fork you already have, or a new one
            fork = os.environ.get("FORK_URL", f"https://github.com/{full}")
            push_as_gh(fork, branch, wt)
            title, body = describe(tip, wt)
            if subprocess.run(["gh", "pr", "create", "--repo", repo, "--head", f"{login}:{branch}", "--base", base, "--title", title, "--body", body], cwd=root).returncode:
                die(f"The branch is pushed to {fork}, but the pull request could not be opened. Nothing is recorded as sent: run this again once that is fixed.")
        else:
            git("push", "-q", url, branch, cwd=wt)
            print(f"Pushed {sent} commit(s) as branch {branch} to {url}. Review it there and merge it into {base}.")
        git("update-ref", f"refs/{REMOTE}/contributed", "HEAD", cwd=root)
    finally:
        subprocess.run(["git", "worktree", "remove", "--force", wt], cwd=root, capture_output=True)
        subprocess.run(["git", "branch", "-qD", branch], cwd=root, capture_output=True)


if __name__ == "__main__":
    main()
