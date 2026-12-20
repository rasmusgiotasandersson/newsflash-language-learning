#!/usr/bin/env python3
"""Optional modules, each a repository of its own, taken into a project at a pinned commit. Run from the project:
    uv run .hemvist/scripts/module.py list
    uv run .hemvist/scripts/module.py add NAME URL [--ref REF]       review what would be installed; changes nothing
    uv run .hemvist/scripts/module.py add NAME URL --apply COMMIT    install exactly the commit that was reviewed
    uv run .hemvist/scripts/module.py update NAME [--ref REF]        review the changes since the pinned commit; changes nothing
    uv run .hemvist/scripts/module.py update NAME --apply COMMIT     take exactly the commit that was reviewed
    uv run .hemvist/scripts/module.py remove NAME
    uv run .hemvist/scripts/module.py status                         is any module behind, or revoked

A module lives in the project at modules/<name>/ and its pin (url and commit) in modules.toml at the project root, in git-config
format, so a module is the project's own files: a commit of the project's, never a change to .hemvist/. A module repository holds
one module at its root, or several, thematically grouped, each in a folder named after its module: NAME/module.toml (name,
description, requires_contract, capabilities) and the module's files. Installing one takes only its folder, and an update is
offered only when its folder changed. Nothing is installed or updated without a
review first: the answer lists what the module declares and contains (and, for an update, what changed) and the person says yes by
applying that commit. Nothing updates on its own. A module is refused when its files go beyond the capabilities it declares, it
contains a link or submodule, or .hemvist/modules-revoked.toml revokes it. Answers are one JSON object on the last line. Standard
library only.
"""
import argparse
import io
import json
import re
import subprocess
import sys
import tarfile
import tempfile
import tomllib
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from lib import die, git, git_ok   # noqa: E402

PIN_FILE = "modules.toml"
REVOKED_FILE = ".hemvist/modules-revoked.toml"
CAPABILITIES = {"instructions", "scripts", "checks", "commands", "briefs"}   # what a module may declare
CODE = (".py", ".sh", ".js", ".mjs", ".ts", ".bash", ".zsh", ".rb", ".pl")
MAX_DIFF = 200_000
NAME = re.compile(r"^[a-z][a-z0-9-]{0,40}$")


def out(obj):
    print(json.dumps(obj, ensure_ascii=False))


def norm(url):
    return re.sub(r"(\.git)?/*$", "", url.strip()).lower()


def pins(root):
    r = git("config", "-f", str(root / PIN_FILE), "--list", cwd=root, check=False)
    found = {}
    for line in r.splitlines():
        m = re.match(r"module\.(.+)\.(url|commit)=(.*)$", line)
        if m:
            found.setdefault(m.group(1), {})[m.group(2)] = m.group(3)
    return found


def revoked(root, url, commit):
    """The reason a module (this repository, at this commit) is revoked, or None."""
    p = root / REVOKED_FILE
    if not p.is_file():
        return None
    for e in tomllib.loads(p.read_text(encoding="utf-8")).get("revoked", []):
        if norm(e.get("url", "")) == norm(url) and (not e.get("commit") or commit.startswith(e["commit"])):
            return e.get("reason") or "revoked"
    return None


def contract_number(root):
    try:
        return int((root / ".hemvist" / "contract").read_text().strip())
    except (OSError, ValueError):
        return 0


class Fetched:
    """The module's history in a throwaway bare repository, so nothing of it touches the project until it is applied."""

    def __init__(self, url, ref=None):
        self.tmp = tempfile.TemporaryDirectory()
        self.dir = self.tmp.name
        git("init", "-q", "--bare", self.dir)
        r = subprocess.run(["git", "-C", self.dir, "fetch", "-q", "--no-tags", url, "+refs/heads/*:refs/heads/*", "+refs/tags/*:refs/tags/*"], capture_output=True, text=True)
        if r.returncode:
            die(f"Could not fetch {url}: {r.stderr.strip()}")
        self.ref = ref or git("-C", self.dir, "symbolic-ref", "--short", "HEAD", check=False).strip() or "HEAD"

    def commit(self, ref=None):
        ref = ref or self.ref
        r = subprocess.run(["git", "-C", self.dir, "rev-parse", "-q", "--verify", f"{ref}^{{commit}}"], capture_output=True, text=True)
        if r.returncode:
            heads = git("-C", self.dir, "for-each-ref", "--format=%(refname:short)", "refs/heads", check=False).split()
            if heads and ref in ("HEAD", self.ref):
                r = subprocess.run(["git", "-C", self.dir, "rev-parse", "-q", "--verify", f"{heads[0]}^{{commit}}"], capture_output=True, text=True)
            if r.returncode:
                die(f"No such version in the module: {ref}")
        return r.stdout.strip()

    def prefix(self, commit, name):
        """Where the module is in the repository: its own folder when the repository groups several, else the root."""
        ok = subprocess.run(["git", "-C", self.dir, "cat-file", "-e", f"{commit}:{name}/module.toml"], capture_output=True).returncode == 0
        return f"{name}/" if ok else ""

    def tree(self, commit, prefix):
        return git("-C", self.dir, "rev-parse", f"{commit}:{prefix}" if prefix else f"{commit}^{{tree}}", check=False).strip()

    def files(self, commit, prefix=""):
        """[(mode, kind, path, size)] of every file of the module at the commit, paths relative to the module."""
        raw = git("-C", self.dir, "ls-tree", "-r", "-z", "--long", commit, *([prefix] if prefix else []))
        res = []
        for e in raw.split("\0"):
            if not e:
                continue
            meta, path = e.split("\t", 1)
            mode, kind, _sha, size = meta.split()
            res.append((mode, kind, path[len(prefix):], 0 if size == "-" else int(size)))
        return res

    def show(self, commit, path):
        r = subprocess.run(["git", "-C", self.dir, "show", f"{commit}:{path}"], capture_output=True)
        return r.stdout.decode("utf-8", errors="replace") if r.returncode == 0 else None

    def extract(self, commit, dest, prefix=""):
        data = subprocess.run(["git", "-C", self.dir, "archive", "--format=tar", f"{commit}:{prefix.rstrip('/')}" if prefix else commit], capture_output=True, check=True).stdout
        dest.mkdir(parents=True)
        with tarfile.open(fileobj=io.BytesIO(data)) as t:
            for m in t.getmembers():
                if m.issym() or m.islnk() or m.name.startswith(("/", "..")) or ".." in Path(m.name).parts:
                    die(f"Refusing a module with an unsafe entry: {m.name}")
            t.extractall(dest, filter="data")


def examine(f, commit, name, root, url):
    """What the module at this commit declares and contains, and what is wrong with it."""
    problems = []
    meta = {}
    prefix = f.prefix(commit, name)
    text = f.show(commit, prefix + "module.toml")
    if text is None:
        problems.append("it has no module.toml at its root")
    else:
        try:
            meta = tomllib.loads(text)
        except tomllib.TOMLDecodeError as e:
            problems.append(f"module.toml does not parse: {e}")
    if meta.get("name") != name:
        problems.append(f"module.toml names it {meta.get('name')!r}, not {name!r}")
    caps = meta.get("capabilities", [])
    if not isinstance(caps, list) or not set(caps) <= CAPABILITIES:
        problems.append(f"capabilities must be a list drawn from {sorted(CAPABILITIES)}")
        caps = []
    need = meta.get("requires_contract", 1)
    if not isinstance(need, int) or need > contract_number(root):
        problems.append(f"it needs contract {need}, and this project's core is at {contract_number(root)}: update the core first")
    files = f.files(commit, prefix)
    for mode, kind, path, _size in files:
        if mode == "120000" or kind == "commit":
            problems.append(f"{path} is a link or submodule")
        if path.endswith(CODE) and not ({"scripts", "checks"} & set(caps)):
            problems.append(f"{path} is code, and the module declares neither scripts nor checks")
    why = revoked(root, url, commit)
    if why:
        problems.append(f"revoked: {why}")
    return {"folder": prefix.rstrip("/") or None, "description": meta.get("description", ""), "capabilities": caps, "requires_contract": need,
            "files": [p for _m, _k, p, _s in files], "problems": problems}


def short(c):
    return c[:7]


def install(root, name, url, commit, f, message, prefix=""):
    dest = root / "modules" / name
    if dest.exists():
        git("rm", "-r", "-q", "--", f"modules/{name}", cwd=root, check=False)
        if dest.exists():
            import shutil
            shutil.rmtree(dest)
    f.extract(commit, dest, prefix)
    git("config", "-f", str(root / PIN_FILE), f"module.{name}.url", url, cwd=root)
    git("config", "-f", str(root / PIN_FILE), f"module.{name}.commit", commit, cwd=root)
    git("add", "-A", "--", f"modules/{name}", PIN_FILE, cwd=root)
    git("commit", "-q", "-m", message, "--", f"modules/{name}", PIN_FILE, cwd=root)


def clean(root):
    if git("status", "--porcelain", "--", "modules", PIN_FILE, cwd=root).strip():
        die("Commit or discard the changes to modules/ and modules.toml first.")
    if git("diff", "--cached", "--name-only", cwd=root).strip():
        die("Commit or unstage what is staged first.")


def cmd_add(a, root):
    if not NAME.match(a.name):
        die("A module's name is lowercase letters, digits and hyphens.")
    if a.name in pins(root) and not a.update:
        die(f"{a.name} is already installed; use update.")
    url = a.url
    f = Fetched(url, a.ref)
    commit = f.commit()
    info = examine(f, commit, a.name, root, url)
    if not a.apply:
        out({"state": "review", "name": a.name, "url": url, "commit": commit, **info})
        return
    if a.apply != commit and not commit.startswith(a.apply):
        die(f"The module is at {short(commit)} now, not {a.apply}: review it again.")
    if info["problems"]:
        die("Not installed: " + "; ".join(info["problems"]))
    clean(root)
    install(root, a.name, url, commit, f, prefix=f.prefix(commit, a.name), message=f"Add module {a.name} at {short(commit)}\n\nFrom {url}.")
    out({"state": "installed", "name": a.name, "commit": commit})


def cmd_update(a, root):
    p = pins(root).get(a.name)
    if not p:
        die(f"{a.name} is not installed.")
    f = Fetched(p["url"], a.ref)
    commit = f.commit()
    info = examine(f, commit, a.name, root, p["url"])
    prefix = f.prefix(commit, a.name)
    if commit == p["commit"] or f.tree(commit, prefix) == f.tree(p["commit"], f.prefix(p["commit"], a.name)):
        out({"state": "current", "name": a.name, "commit": commit})
        return
    if not a.apply:
        rel = [f"--relative={prefix.rstrip('/')}"] if prefix else []
        diff = subprocess.run(["git", "-C", f.dir, "diff", "--binary", *rel, p["commit"], commit, "--", prefix or "."], capture_output=True).stdout.decode("utf-8", errors="replace")
        log = git("-C", f.dir, "log", "--format=%H%x09%s", f"{p['commit']}..{commit}", "--", prefix or ".", check=False).strip().splitlines()
        out({"state": "review", "name": a.name, "url": p["url"], "from": p["commit"], "commit": commit,
             "commits": [{"sha": x.split("\t")[0], "subject": x.split("\t", 1)[1]} for x in log],
             "diff": diff[:MAX_DIFF], "truncated": len(diff) > MAX_DIFF, **info})
        return
    if a.apply != commit and not commit.startswith(a.apply):
        die(f"The module is at {short(commit)} now, not {a.apply}: review it again.")
    if info["problems"]:
        die("Not updated: " + "; ".join(info["problems"]))
    clean(root)
    install(root, a.name, p["url"], commit, f, f"Update module {a.name} to {short(commit)} (from {short(p['commit'])})", prefix)
    out({"state": "updated", "name": a.name, "commit": commit})


def cmd_remove(a, root):
    if a.name not in pins(root):
        die(f"{a.name} is not installed.")
    clean(root)
    git("rm", "-r", "-q", "--ignore-unmatch", "--", f"modules/{a.name}", cwd=root)
    git("config", "-f", str(root / PIN_FILE), "--remove-section", f"module.{a.name}", cwd=root)
    git("add", "-A", "--", PIN_FILE, cwd=root)
    git("commit", "-q", "-m", f"Remove module {a.name}", cwd=root)
    out({"state": "removed", "name": a.name})


def cmd_list(a, root):
    out({"modules": [{"name": n, "url": p.get("url"), "commit": p.get("commit"), "installed": (root / "modules" / n).is_dir(),
                      "revoked": revoked(root, p.get("url", ""), p.get("commit", ""))} for n, p in sorted(pins(root).items())]})


def cmd_status(a, root):
    res = []
    for n, p in sorted(pins(root).items()):
        try:
            f = Fetched(p["url"])
            latest = f.commit()
            same = f.tree(latest, f.prefix(latest, n)) == f.tree(p["commit"], f.prefix(p["commit"], n))
            state = "current" if same else "behind"
        except SystemExit:
            latest, state = None, "unknown"
        res.append({"name": n, "url": p["url"], "commit": p["commit"], "latest": latest, "state": state, "revoked": revoked(root, p["url"], p["commit"])})
    out({"modules": res})


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--root")
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("add"); s.add_argument("name"); s.add_argument("url"); s.add_argument("--ref"); s.add_argument("--apply"); s.set_defaults(fn=cmd_add, update=False)
    s = sub.add_parser("update"); s.add_argument("name"); s.add_argument("--ref"); s.add_argument("--apply"); s.set_defaults(fn=cmd_update)
    s = sub.add_parser("remove"); s.add_argument("name"); s.set_defaults(fn=cmd_remove)
    sub.add_parser("list").set_defaults(fn=cmd_list)
    sub.add_parser("status").set_defaults(fn=cmd_status)
    a = ap.parse_args()
    root = Path(a.root).resolve() if a.root else Path(git("rev-parse", "--show-toplevel").strip())
    a.fn(a, root)


if __name__ == "__main__":
    main()
