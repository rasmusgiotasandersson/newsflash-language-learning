#!/usr/bin/env python3
"""Send improvements you committed to .hemvist/ back to the upstream. Run from the project:
    uv run .hemvist/contribute.py

    uv run .hemvist/contribute.py --patch DIR     the same, written as patch files in DIR instead of pushed
    uv run .hemvist/contribute.py --project       send the project's own commits (everything but .hemvist/) to the project's
                                                  origin, the maintainer's copy, instead of the core's to the upstream

Your commits that touched .hemvist/ are applied, with their messages, to a new branch cut from the upstream's
latest default branch. No particular host is needed. By default the branch is pushed:
  - a github.com upstream gets a fork and a pull request, or, when it is your own, the branch and a pull request
    without a fork (needs the GitHub CLI, signed in with `gh auth login`; the push uses that sign-in);
  - a GitLab upstream gets the branch and, with the GitLab CLI (`glab`) installed, a merge request;
  - a Codeberg, Gitea or Forgejo upstream gets the branch and, with `tea` installed, a pull request;
  - any other address, a folder on this computer included, gets the branch, to review and merge there.
With --project the target is the project's origin (where its maintainer merges), its default branch is asked of it, and what
is sent is every commit of yours not yet in that branch that leaves .hemvist/ alone; a commit mixing the two is refused.
A host the address does not give away is named with HEMVIST_HOST=github|gitlab|forgejo|git.
With --patch, nothing is pushed: DIR gets one patch file per commit (apply them with `git am`) and DESCRIPTION.md, the title
and text for a pull request, an email or a chat message, so a contribution needs no account anywhere.
"""
import os
import re
import shutil
import subprocess
import tempfile
import sys
import time

from lib import CORE, REMOTE, SOURCE_FILE, default_branch, die, ensure_remote, git, git_ok, project_root, require_project, resolve, source_get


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


def host_kind(url):
    """Which kind of host an upstream address is on: github, gitlab, forgejo (Codeberg, Gitea, Forgejo) or git (anything else)."""
    named = os.environ.get("HEMVIST_HOST", "").lower()
    if named in ("github", "gitlab", "forgejo", "git"):
        return named
    host = re.sub(r"^(?:[a-z+]+://)?(?:[^@/]*@)?([^/:]+).*$", r"\1", url.lower())
    if host == "github.com":
        return "github"
    if "gitlab" in host:
        return "gitlab"
    if host == "codeberg.org" or "gitea" in host or "forgejo" in host:
        return "forgejo"
    return "git"


def repo_path(url):
    return re.sub(r"\.git$", "", re.sub(r"^(?:[a-z+]+://)?(?:[^@/]*@)?[^/:]+[:/]", "", url.strip().rstrip("/")))


def write_patches(directory, tip, branch, title, body, cwd):
    out = os.path.abspath(directory)
    os.makedirs(out, exist_ok=True)
    git("format-patch", "-q", "-o", out, f"{tip}..{branch}", cwd=cwd)
    with open(os.path.join(out, "DESCRIPTION.md"), "w", encoding="utf-8") as f:
        f.write(f"# {title}\n\n{body}\n\n---\nApply with `git am *.patch` in a clone of the upstream, or attach the patches to a pull request or an email.\n")
    return out


def open_review(kind, url, branch, base, title, body, cwd):
    """After the branch is pushed: a merge or pull request through the host's own command-line tool when it is installed,
    else the text to paste. The branch is already sent, so nothing here fails the contribution."""
    repo = repo_path(url)
    if kind == "gitlab" and shutil.which("glab"):
        cmd = ["glab", "mr", "create", "--repo", repo, "--source-branch", branch, "--target-branch", base, "--title", title, "--description", body, "--yes"]
    elif kind == "forgejo" and shutil.which("tea"):
        cmd = ["tea", "pulls", "create", "--repo", repo, "--head", branch, "--base", base, "--title", title, "--description", body]
    else:
        print(f"Open a merge or pull request from {branch} into {base} on the upstream's site, with this title and text:\n\n{title}\n\n{body}")
        return
    if subprocess.run(cmd, cwd=cwd).returncode:
        print(f"The branch is pushed, but the request could not be opened. Open it from {branch} into {base} with this title and text:\n\n{title}\n\n{body}")


def main():
    patch_dir = None
    project = False
    args = sys.argv[1:]
    while args:
        if args[0] == "--project":
            project = True
            args = args[1:]
        elif args[0] == "--patch" and len(args) >= 2:
            patch_dir = args[1]
            args = args[2:]
        else:
            die("Usage: contribute.py [--project] [--patch DIR]")
    if project:
        root = project_root()
        if not git_ok("remote", "get-url", "origin", cwd=root):
            die("This project has no origin (the maintainer's copy) to send to. Use --patch DIR to write the changes as files instead.")
        url = git("remote", "get-url", "origin", cwd=root).strip()
        base = os.environ.get("PROJECT_REF") or default_branch(root, url) or "main"
        if subprocess.run(["git", "fetch", "-q", "origin", base], cwd=root, capture_output=True).returncode:
            die(f"Could not fetch '{base}' from {url}.")
        tip = git("rev-parse", f"origin/{base}", cwd=root).strip()
        scope = [".", f":(exclude){CORE}"]
    else:
        root = require_project()
        if git("status", "--porcelain", "--", CORE, cwd=root).strip():
            die("Commit your changes to .hemvist/ first.")
        ensure_remote(root)
        url = source_get("url", root)
        base = os.environ.get("UPSTREAM_REF") or default_branch(root) or "master"
        tip = resolve(base, root)
        if not tip:
            die(f"The upstream has no '{base}' branch.")
        scope = [CORE, f":(exclude){SOURCE_FILE}"]

    # What to send. Core mode: commits that changed .hemvist/ (not updates), after the last contribution. Project mode:
    # commits not yet in the maintainer's branch that leave .hemvist/ alone; a commit that is only .hemvist/ travels by
    # the core's own route.
    if project:
        log = ["log", "--reverse", "--no-merges", "--format=%H", f"{tip}..HEAD"]
    else:
        r = subprocess.run(["git", "rev-parse", "-q", "--verify", f"refs/{REMOTE}/contributed"], cwd=root, capture_output=True, text=True)
        since = r.stdout.strip()
        log = ["log", "--reverse", "--no-merges", "--format=%H", f"{since}..HEAD" if since else "HEAD", "--", CORE]
    commits = []
    for c in git(*log, cwd=root).split():
        files = git("diff-tree", "--root", "--no-commit-id", "--name-only", "-r", c, cwd=root).split("\n")
        files = [f for f in files if f]
        inside = [f.startswith(".hemvist/") for f in files]
        if project:
            if all(inside):
                continue
            if any(inside):
                die(f"Commit {git('log', '-1', '--format=%h %s', c, cwd=root).strip()} changes .hemvist/ and other files. "
                    f"Split it so the project's files stand alone.")
        else:
            if SOURCE_FILE in files:
                continue
            if not all(inside):
                die(f"Commit {git('log', '-1', '--format=%h %s', c, cwd=root).strip()} changes .hemvist/ and other files. "
                    f"Split it so the {CORE}/ part stands alone.")
        commits.append(c)
    if not commits:
        print("No new commits to the project's files to send." if project else "No new commits to .hemvist/ to send.")
        return

    from datetime import datetime
    branch = "contrib/" + datetime.now().strftime("%Y%m%d-%H%M%S")
    wt = os.path.join(tempfile.mkdtemp(), "wt")
    git("worktree", "add", "-q", "-b", branch, wt, tip, cwd=root)
    try:
        sent = 0
        for c in commits:
            patch = subprocess.run(["git", "diff", "--binary", f"{c}^", c, "--", *scope], cwd=root, capture_output=True).stdout
            if subprocess.run(["git", "apply", "--3way", "--index"], cwd=wt, input=patch).returncode:
                die(f"Commit {git('log', '-1', '--format=%h %s', c, cwd=root).strip()} does not apply to the upstream's latest version. "
                    "If it builds on an earlier contribution that is not merged yet, wait for that; otherwise run .hemvist/update.py, then try again.")
            if subprocess.run(["git", "diff", "--cached", "--quiet"], cwd=wt).returncode == 0:
                continue   # already in the upstream
            git("commit", "-q", "--no-verify", "-C", c, cwd=wt)
            sent += 1
        if not sent:
            if not project:
                git("update-ref", f"refs/{REMOTE}/contributed", "HEAD", cwd=root)
            print("Everything is already in the maintainer's branch." if project else "Everything is already in the upstream.")
            return
        kind = host_kind(url)
        if patch_dir:
            title, body = describe(tip, wt)
            out = write_patches(patch_dir, tip, branch, title, body, wt)
            print(f"Wrote {sent} patch file(s) and DESCRIPTION.md to {out}. Send them to the upstream's maintainers: apply with `git am *.patch`, or attach them to a pull request or an email.")
        elif kind == "github":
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
            r = subprocess.run(["git", "push", "-q", url, branch], cwd=wt, capture_output=True, text=True)
            if r.returncode:
                die(f"Could not push to {url}: {r.stderr.strip()}\nNothing is recorded as sent. Without write access there, run this again as: uv run .hemvist/contribute.py --patch DIR, "
                    "and send what it writes (patch files and a description) to the upstream's maintainers.")
            print(f"Pushed {sent} commit(s) as branch {branch} to {url}. Review it there and merge it into {base}.")
            if kind in ("gitlab", "forgejo"):
                title, body = describe(tip, wt)
                open_review(kind, url, branch, base, title, body, root)
        if not project:
            git("update-ref", f"refs/{REMOTE}/contributed", "HEAD", cwd=root)
    finally:
        subprocess.run(["git", "worktree", "remove", "--force", wt], cwd=root, capture_output=True)
        subprocess.run(["git", "branch", "-qD", branch], cwd=root, capture_output=True)


if __name__ == "__main__":
    main()
