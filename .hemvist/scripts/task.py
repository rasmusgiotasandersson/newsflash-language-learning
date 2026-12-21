#!/usr/bin/env python3
"""Give a piece of work its own working copy, and bring it back to the main branch when it is done.

    uv run .hemvist/scripts/task.py start NAME     make a working copy on branch task/NAME, cut from the main branch
    uv run .hemvist/scripts/task.py finish         run inside a working copy: rebase onto the main branch and run the tests
    uv run .hemvist/scripts/task.py finish --merge ... and then move the main branch forward to the finished work
    uv run .hemvist/scripts/task.py list           the working copies of this project
    uv run .hemvist/scripts/task.py drop NAME      remove a working copy and its branch (refuses unmerged work unless --force)

Why: agents working at the same time in one folder get in each other's way. A working copy (git calls it a worktree)
is a second folder of the same project, with its own branch. The routine steps are here; the agent steps in only when
the rebase conflicts or the tests fail. The main branch only ever moves forward (a fast-forward), so its history stays
a straight line. Moving it forward is a separate step (--merge) because the person decides what reaches it.

Who may do the last step is the project's choice, written in the "Working together" section of its root AGENTS.md
(read from the main branch): open and no approval needed means anyone, as before; named maintainers or an approval by
someone other than the author mean only those people may --merge, and anyone else's finish pushes the branch to
origin and says who has to say yes. The core cannot stop a person with write access to the repo, so this guards
against a mistake by an agent, not against bypassing: real enforcement is the host's (protected branches).

Claim the plan item on the main branch first (the core's rule), then start the working copy from that commit.
Standard library only.
"""
import argparse
import os
import re
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from lib import die, git, git_ok  # noqa: E402

PREFIX = "task/"
FOLDER = ".worktrees"


def main_checkout():
    """The folder of the project's main working copy, whichever working copy this runs in."""
    common = Path(git("rev-parse", "--git-common-dir").strip()).resolve()
    return common.parent


def main_branch(root):
    for name in ("main", "master"):
        if git_ok("rev-parse", "-q", "--verify", f"refs/heads/{name}", cwd=root):
            return name
    return git("symbolic-ref", "--short", "HEAD", cwd=root).strip()


def quick_tests(root):
    """The core's quick tests, the same ones the commit hook runs, plus any the person adds with --test."""
    found = sorted((root / ".hemvist" / "scripts").glob("test_*.py")) + sorted((root / "modules").glob("*/test_*.py"))
    return [str(p.relative_to(root)) for p in found if p.name != "test_flow.py"]


def start(args):
    root = main_checkout()
    base = main_branch(root)
    name = args.name.strip()
    if not name or any(c in name for c in " /\\:"):
        die("Name the piece of work with one word or a hyphenated phrase, e.g. parallel-agents.")
    branch, folder = PREFIX + name, root / FOLDER / name
    if folder.exists() or git_ok("rev-parse", "-q", "--verify", f"refs/heads/{branch}", cwd=root):
        die(f"There is already a working copy or branch for '{name}': {folder}")
    exclude = root / ".git" / "info" / "exclude"
    text = exclude.read_text() if exclude.exists() else ""
    if f"/{FOLDER}/" not in text.split():
        exclude.parent.mkdir(parents=True, exist_ok=True)
        exclude.write_text(text + ("" if text.endswith("\n") or not text else "\n") + f"/{FOLDER}/\n")
    git("worktree", "add", "-b", branch, str(folder), base, cwd=root)
    print(f"Working copy: {folder}\nBranch: {branch} (cut from {base})\nWork and commit there; when done: uv run .hemvist/scripts/task.py finish")


def current_task():
    root = Path(git("rev-parse", "--show-toplevel").strip())
    branch = git("symbolic-ref", "-q", "--short", "HEAD", check=False).strip()
    if not branch.startswith(PREFIX):
        die(f"Run this inside a working copy made by `task.py start` (on a branch named {PREFIX}NAME); this one is on '{branch or 'no branch'}'.")
    return root, branch


def settle_plan(here):
    """Resolve a rebase conflict that is only PLAN.md's lists, which every finished item changes at the same spot.

    A finished item removes its own line from the plan, so two items finishing one after the other touch neighbouring
    lines and git calls it a conflict. Each conflicted hunk is resolved by keeping the main branch's lines, minus the
    lines this commit deleted, plus the lines it added. Returns False, touching nothing, for any other conflict."""
    if git("diff", "--name-only", "--diff-filter=U", cwd=here).split() != ["PLAN.md"]:
        return False
    def lines_of(rev):
        r = subprocess.run(["git", "show", f"{rev}:PLAN.md"], cwd=here, capture_output=True, text=True)
        return r.stdout.splitlines() if r.returncode == 0 else []
    mine = lines_of("REBASE_HEAD")
    base = lines_of("REBASE_HEAD~1")
    deleted, kept = set(base) - set(mine), set(base)
    out, side, ours, theirs = [], None, [], []
    for line in (here / "PLAN.md").read_text().splitlines():
        if line.startswith("<<<<<<< "):
            side, ours, theirs = "ours", [], []
        elif line.startswith("=======") and side == "ours":
            side = "theirs"
        elif line.startswith(">>>>>>> ") and side == "theirs":
            out += [l for l in ours if l not in deleted] + [l for l in theirs if l not in ours and l not in kept]
            side = None
        elif side == "ours":
            ours.append(line)
        elif side == "theirs":
            theirs.append(line)
        else:
            out.append(line)
    if side:
        return False
    (here / "PLAN.md").write_text("\n".join(out) + "\n")
    git("add", "PLAN.md", cwd=here)
    return True


def rebase(here, base):
    """Rebase onto the main branch, settling plan-only conflicts on the way. Returns the last git result."""
    env = {**os.environ, "GIT_EDITOR": "true"}
    r = subprocess.run(["git", "rebase", base], cwd=here, capture_output=True, text=True, env=env)
    while r.returncode and settle_plan(here):
        r = subprocess.run(["git", "rebase", "--continue"], cwd=here, capture_output=True, text=True, env=env)
    return r


def working_together(root, base):
    """The project's chosen way of adding work, from the Working together section of AGENTS.md on the main branch.
    A line not filled in (a template with options still separated by '|') or no section at all means open."""
    r = subprocess.run(["git", "show", f"{base}:AGENTS.md"], cwd=root, capture_output=True, text=True)
    values = {}
    for line in (r.stdout if r.returncode == 0 else "").splitlines():
        m = re.match(r"^[-*]\s+`(Decides|Approval):`\s*(.*)$", line.strip())
        if m:
            values.setdefault(m.group(1), m.group(2).strip())

    def names(text):
        text = re.split(r"[.;(]|\s{2,}", text.split(":", 1)[1] if ":" in text else "")[0]
        return [n.strip() for n in text.split(",") if n.strip()]

    decides, approval = values.get("Decides", ""), values.get("Approval", "")
    low = decides.lower()
    maintainers = names(decides) if (low.startswith("maintainer") and " | " not in decides) else []
    low = approval.lower()
    named, other = [], False
    if " | " not in approval:
        if low.startswith("someone other than the author"):
            other = True
        elif low.startswith("named:"):
            named = names(approval)
    return {"maintainers": maintainers, "named": named, "other": other}


def same_person(listed, user):
    listed, user = listed.strip().lower(), user.strip().lower()
    return bool(listed) and (listed == user or listed == user.split()[0])


def may_merge(rules, user, authors):
    """(allowed, who has to say yes). Maintainers and named approvers may merge; where approval must come from someone
    other than the author, nobody may merge work only they wrote."""
    approvers = rules["maintainers"] + rules["named"]
    if approvers and not any(same_person(a, user) for a in approvers):
        return False, " or ".join(approvers)
    if rules["other"] and authors and all(same_person(user, a) for a in authors):
        return False, "someone other than the author, " + user
    return True, ""


def finish(args):
    for d in ("rebase-merge", "rebase-apply"):
        if (Path(git("rev-parse", "--git-path", d).strip())).exists():
            die("A rebase is still under way here. Finish it (`git rebase --continue`) or give it up (`git rebase --abort`), then run finish again.")
    here, branch = current_task()
    root = main_checkout()
    base = main_branch(root)
    if git("status", "--porcelain", cwd=here).strip():
        die("This working copy has uncommitted changes. Commit them (only your own files) and run finish again.")
    # Rebase rather than merge: a merge commit mixing .hemvist/ with project files is refused by the commit hook,
    # and a rebase keeps the main branch a straight line.
    r = rebase(here, base)
    if r.returncode:
        conflicts = git("diff", "--name-only", "--diff-filter=U", cwd=here).split()
        print(r.stdout + r.stderr)
        print("The rebase stopped on a conflict" + (" in:\n  " + "\n  ".join(conflicts) if conflicts else "."))
        print("Resolve it (keep both sides' intent), `git add` the files, `git rebase --continue`, then run finish again.")
        return 2
    tests = quick_tests(here)
    for test in tests + args.test:
        cmd = ["uv", "run", test] if test in tests else test
        r = subprocess.run(cmd, cwd=here, shell=isinstance(cmd, str), capture_output=True, text=True)
        if r.returncode:
            print(r.stdout + r.stderr + f"\nTest failed: {test}\nFix it in this working copy, commit, and run finish again.")
            return 3
    ahead = git("rev-list", "--count", f"{base}..HEAD", cwd=here).strip()
    print(f"{branch} is rebased onto {base} ({ahead} commit(s) ahead) and its tests pass.")
    rules = working_together(root, base)
    user = git("config", "user.name", cwd=here).strip()
    authors = {a for a in git("log", "--format=%an", f"{base}..HEAD", cwd=here).splitlines() if a}
    allowed, who = may_merge(rules, user, authors)
    if not allowed:
        pushed = subprocess.run(["git", "push", "-u", "origin", branch], cwd=here, capture_output=True, text=True)
        print(f"{branch} is ready for {who} to say yes, and "
              + ("pushed to origin." if pushed.returncode == 0 else "not pushed (no origin to push to, or it refused): hand the branch over another way."))
        if args.merge:
            print(f"Not merged: this project's Working together section says it needs {who}. They run: uv run .hemvist/scripts/task.py finish --merge")
            return 4
        return 0
    if not args.merge:
        print("Not merged: the person decides what reaches the main branch. To merge: uv run .hemvist/scripts/task.py finish --merge")
        return 0
    if git("symbolic-ref", "--short", "HEAD", cwd=root).strip() != base:
        die(f"The main folder {root} is not on {base}; it has to be, so the branch can move forward.")
    # transcripts/ is written into the main folder all the time, by whoever saves conversations there, and never by a
    # working copy. Other uncommitted edits there are no obstacle either unless they touch what this branch changes:
    # git itself refuses a fast-forward only in that case.
    if not git_ok("merge-base", "--is-ancestor", base, branch, cwd=root):
        die(f"{base} moved on since the rebase. Run finish again.")
    r = subprocess.run(["git", "merge", "--ff-only", branch], cwd=root, capture_output=True, text=True)
    if r.returncode:
        die(f"{base} could not move forward: the main folder {root} has uncommitted changes to files this branch changes. "
            f"Commit or set those aside, then run finish --merge again.\n{r.stderr.strip()}")
    print(f"{base} now includes {branch}. Remove the working copy with: uv run .hemvist/scripts/task.py drop {branch[len(PREFIX):]}")
    return 0


def find(root, name):
    return root / FOLDER / name, PREFIX + name


def drop(args):
    root = main_checkout()
    base = main_branch(root)
    folder, branch = find(root, args.name)
    if not git_ok("rev-parse", "-q", "--verify", f"refs/heads/{branch}", cwd=root):
        die(f"No branch {branch}.")
    if not args.force and not git_ok("merge-base", "--is-ancestor", branch, base, cwd=root):
        die(f"{branch} has commits that are not in {base}. Merge it first, or drop it with --force to throw them away.")
    if folder.exists():
        git("worktree", "remove", *(["--force"] if args.force else []), str(folder), cwd=root)
    git("branch", "-D" if args.force else "-d", branch, cwd=root)
    print(f"Removed {folder} and {branch}.")


def list_(args):
    root = main_checkout()
    base = main_branch(root)
    found = False
    for line in git("worktree", "list", "--porcelain", cwd=root).split("\n\n"):
        fields = dict(l.split(" ", 1) for l in line.splitlines() if " " in l)
        b = fields.get("branch", "").removeprefix("refs/heads/")
        if b.startswith(PREFIX):
            found = True
            ahead = git("rev-list", "--count", f"{base}..{b}", cwd=root).strip()
            print(f"{b[len(PREFIX):]}: {fields['worktree']} ({ahead} commit(s) not in {base})")
    if not found:
        print("No working copies.")


def main():
    p = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    sub = p.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("start"); s.add_argument("name"); s.set_defaults(fn=start)
    f = sub.add_parser("finish"); f.add_argument("--merge", action="store_true"); f.add_argument("--test", action="append", default=[], help="an extra test command to run in the working copy"); f.set_defaults(fn=finish)
    d = sub.add_parser("drop"); d.add_argument("name"); d.add_argument("--force", action="store_true"); d.set_defaults(fn=drop)
    l = sub.add_parser("list"); l.set_defaults(fn=list_)
    args = p.parse_args()
    sys.exit(args.fn(args) or 0)


if __name__ == "__main__":
    main()
