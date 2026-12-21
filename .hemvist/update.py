#!/usr/bin/env python3
"""Take a newer version of the core from the upstream into this project. Run from the project:
    uv run .hemvist/update.py            (the latest of the upstream's default branch)
    uv run .hemvist/update.py v1.2       (a specific tag, branch or commit of the upstream)
    uv run .hemvist/update.py --auto     (take the latest only when nothing holds it back, and the project has had no commit for
                                          ten minutes; say why when it does not. --busy=WHY holds it back, --quiet=SECONDS sets the ten minutes)
    uv run .hemvist/update.py --status   (whether the core is behind, with the commits and the diff, as JSON; changes nothing)

The changes between your version and the new one are applied to .hemvist/ as a three-way patch, so edits
you made there are kept. Conflicts are left for you to resolve. Then, in a commit of its own, starter files the
new version adds to .hemvist/skeleton/ (such as PLAN.md) are copied into the project when it has none (files it
already has, or once deleted, are left alone), and the copy of .hemvist/AGENTS.md preloaded in the root AGENTS.md
is brought up to date unless AGENTS.md has changes of your own not yet committed.

    uv run .hemvist/update.py --finish OLD NEW
does only that second step, for the versions between OLD and NEW: what to run after an update made by an older
update.py, which didn't.
"""
import json
import os
import shutil
import subprocess
import sys
import time

from lib import CORE, SOURCE_FILE, default_branch, die, ensure_remote, git, git_ok, core_diff, require_project, resolve, source_get, source_set


CHECK_REF = "refs/hemvist/check"
MAX_DIFF = 400_000
QUIET_SECONDS = 10 * 60
TALK = sys.stdout


def hold_back(root, diff):
    """Why an update can't be taken without a person: local changes to the core not yet committed, something staged, no branch
    checked out, a merge or rebase under way, or the upstream's changes not applying cleanly over the core's local edits.
    None when it can."""
    if git("status", "--porcelain", "--", CORE, cwd=root).strip():
        return f"{CORE}/ has changes not yet committed"
    if git("diff", "--cached", "--name-only", cwd=root).strip():
        return "something is staged for a commit"
    if not git_ok("symbolic-ref", "-q", "HEAD", cwd=root):
        return "no branch is checked out"
    for f in ("MERGE_HEAD", "rebase-merge", "rebase-apply", "CHERRY_PICK_HEAD"):
        p = git("rev-parse", "--git-path", f, cwd=root).strip()
        if p and (root / p).exists():
            return "a merge or rebase is under way"
    if subprocess.run(["git", "apply", "--check"], cwd=root, input=diff, capture_output=True, text=True).returncode:
        return f"the upstream's changes overlap edits made to {CORE}/ here"
    return None


def status(root, ref=None):
    """Whether the project's core is behind its upstream, and what an update would change. Fetches the upstream by its
    address into a ref of its own, so the project needs no remote for it, and changes nothing else."""
    url, commit = source_get("url", root), source_get("commit", root)
    if not url or not commit:
        return {"state": "unknown", "reason": f"{SOURCE_FILE} is missing its url or commit"}
    f = subprocess.run(["git", "fetch", "-q", "--no-tags", "--no-write-fetch-head", url, f"+refs/heads/{ref}:{CHECK_REF}" if ref else f"+HEAD:{CHECK_REF}"], cwd=root, capture_output=True, text=True)
    if f.returncode:
        return {"state": "unknown", "reason": f"the upstream could not be reached: {(f.stderr.strip().splitlines() or [''])[0]}", "url": url, "commit": commit}
    nxt = git("rev-parse", CHECK_REF, cwd=root).strip()
    if not git_ok("cat-file", "-e", f"{commit}^{{commit}}", cwd=root):
        return {"state": "unknown", "reason": f"the pinned version {commit[:7]} is not in the upstream's history", "url": url, "commit": commit}
    exclude = f":(exclude){SOURCE_FILE}"
    log = git("log", "--format=%H%x1f%s%x1f%ct", f"{commit}..{nxt}", "--", CORE, exclude, cwd=root)
    commits = []
    for l in log.split("\n"):
        if l:
            sha, subject, t = l.split("\x1f")
            commits.append({"sha": sha, "subject": subject, "t": int(t) * 1000})
    diff = git("diff", commit, nxt, "--", CORE, exclude, cwd=root)
    if not diff.strip():
        return {"state": "current", "url": url, "commit": commit}
    return {"state": "behind", "url": url, "commit": commit, "next": nxt, "commits": commits, "diff": diff[:MAX_DIFF],
            "truncated": len(diff) > MAX_DIFF, "held": hold_back(root, diff)}


def auto(root, busy=None, quiet=QUIET_SECONDS):
    """Takes the upstream's core on its own when that is safe: nothing holds it back (see hold_back), nobody is at work in the
    project (`busy` says why, when the caller knows of someone), and the project has had no commit for ten minutes, which also
    covers agents run elsewhere, since they commit as they go. Prints what it did as JSON."""
    if busy:
        return {"state": "held", "reason": busy}
    last = git("log", "-1", "--format=%ct", cwd=root, check=False).strip()
    if last and time.time() - int(last) < quiet:
        return {"state": "held", "reason": "the project has had a commit in the last ten minutes"}
    s = status(root)
    if s["state"] != "behind":
        return {"state": s["state"], **({"reason": s["reason"]} if "reason" in s else {})}
    if s["held"]:
        return {"state": "held", "reason": s["held"]}
    old = s["commit"]
    apply_update(root, s["next"], old)
    return {"state": "updated", "from": old, "to": s["next"]}


def main():
    if sys.argv[1:2] in (["--status"], ["--auto"]):
        global TALK
        TALK = sys.stderr                              # standard output is the JSON answer alone
        root = require_project()
        if sys.argv[1] == "--status":
            out = status(root)
        else:
            opt = lambda k: next((a.split("=", 1)[1] for a in sys.argv[2:] if a.startswith(f"--{k}=")), None)  # noqa: E731
            out = auto(root, busy=opt("busy"), quiet=int(opt("quiet") or QUIET_SECONDS))
        print(json.dumps(out, ensure_ascii=False))
        return
    root = require_project()
    if sys.argv[1:2] == ["--finish"]:
        if len(sys.argv) != 4:
            die("Usage: update.py --finish OLD NEW")
        old, new = (resolve(r, root) for r in sys.argv[2:4])
        if not old or not new:
            die("No such version in the upstream.")
        finish(old, new, root)
        return
    if git("status", "--porcelain", "--", CORE, cwd=root).strip():
        die("Commit your changes to .hemvist/ first.")
    if git("diff", "--cached", "--name-only", cwd=root).strip():
        die("Commit or unstage what is staged first.")
    ensure_remote(root)

    old = source_get("commit", root)
    wanted = sys.argv[1] if len(sys.argv) > 1 else os.environ.get("UPSTREAM_REF") or default_branch(root) or "master"
    new = resolve(wanted, root)
    if not new:
        die(f"No such version in the upstream: {wanted}")
    short = lambda c: git("rev-parse", "--short", c, cwd=root).strip()
    if old == new:
        print(f"Already at {short(new)}.")
        return

    apply_update(root, new, old)


def apply_update(root, new, old):
    """Applies the changes between two upstream commits to .hemvist/ as one commit, then what the update changes outside it."""
    short = lambda c: git("rev-parse", "--short", c, cwd=root).strip()
    r = core_diff(old, new, root)
    if r.returncode:
        die(f"Cannot compare with {short(old)}: it is missing from the upstream's history.")
    source_set("commit", new, root)
    git("add", SOURCE_FILE, cwd=root)
    if r.stdout.strip():
        a = subprocess.run(["git", "apply", "--3way", "--index"], cwd=root, input=r.stdout)
        if a.returncode:
            die("\nSome changes conflict with your edits to .hemvist/. Fix the files listed above, git add them,\n"
                "then commit. To give up instead: git reset --hard HEAD")
    git("commit", "-q", "--no-verify", "-m", f"Update {CORE} to {short(new)} (from {short(old)})", cwd=root)
    print(f"Updated .hemvist/ to {short(new)}.", file=TALK)
    # The new version's own finish step, so whatever it adds there takes effect now rather than one update later.
    done = subprocess.run([sys.executable, str(root / CORE / "update.py"), "--finish", old, new], cwd=root, stdout=TALK)
    if done.returncode:
        finish(old, new, root)


def finish(old, new, root):
    """What a core update changes outside .hemvist/, as one commit: the starter files new in the core's skeleton between
    two upstream commits that the project lacks (only new ones: a starter file the project once had and deleted stays
    deleted), the root AGENTS.md's preloaded copy of the core's rules, and transcripts/ kept out of the repository."""
    skeleton = f"{CORE}/skeleton/"
    added = git("diff", "--name-only", "--diff-filter=A", old, new, "--", skeleton, cwd=root).split()
    copied = []
    for f in added:
        rel = f[len(skeleton):]
        src, dst = root / f, root / rel
        if src.is_file() and not dst.exists():
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src, dst)
            copied.append(rel)
    agents, sync = root / "AGENTS.md", root / CORE / "scripts" / "sync_agent_context.py"
    synced = False
    if agents.is_file() and sync.is_file() and not git("status", "--porcelain", "--", "AGENTS.md", cwd=root).strip():
        before = agents.read_bytes()
        subprocess.run([sys.executable, str(sync)], cwd=root, capture_output=True)
        synced = agents.read_bytes() != before
    sys.path.insert(0, str(root / CORE / "scripts"))
    try:
        import transcripts
        kept_out = transcripts.keep_out(root, commit=False)     # conversations stay on this computer, out of the repository
    except Exception:  # noqa: BLE001 - an update never fails over this; the next one tries again
        kept_out = False
    if not copied and not synced and not kept_out:
        return
    git("add", "--", *copied, *(["AGENTS.md"] if synced else []), cwd=root)
    parts = ([f"add the core's new starter files ({', '.join(copied)})"] if copied else []) + (["bring AGENTS.md's preload up to date"] if synced else []) \
        + (["keep transcripts/ out of the repository (conversations stay on this computer)"] if kept_out else [])
    message = " and ".join(parts)
    git("commit", "-q", "--no-verify", "-m", message[0].upper() + message[1:], cwd=root)
    print(message[0].upper() + message[1:] + ".", file=TALK)


if __name__ == "__main__":
    main()
