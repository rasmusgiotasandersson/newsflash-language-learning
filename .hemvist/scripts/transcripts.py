#!/usr/bin/env python3
"""Save conversations as transcripts in the project, commit them, and bring in Claude Code sessions held outside the app.

    uv run .hemvist/scripts/transcripts.py name --title T --created MS [--taken FILE ...]   a free file name for a conversation
    uv run .hemvist/scripts/transcripts.py write --transcript FILE --person P --agent A     markdown from a conversation (JSON on stdin)
    uv run .hemvist/scripts/transcripts.py commit --file FILE --title T [--detached]        back up one conversation, alone
    uv run .hemvist/scripts/transcripts.py backup [--url URL] [--create]                    make transcripts/ a private side repository
    uv run .hemvist/scripts/transcripts.py backup-status                                    whether and where transcripts/ is backed up
    uv run .hemvist/scripts/transcripts.py keep-earlier-local                               leave earlier locally-kept transcripts out of git
    uv run .hemvist/scripts/transcripts.py import [--quiet-ms N]                            bring in Claude Code sessions (JSON on stdin)

Each conversation lives in the project at transcripts/conversations/<date>-<title>.md, plain markdown anyone can read and
search; the .json beside it is the state the desktop app shows and resumes it from. The markdown is written from the state and
never read back. transcripts/ stays out of the project's repository: it is kept on this computer, and when it is a git
repository of its own (the side repository `backup` makes, private, on the project's host) each conversation is committed
there alone when it goes quiet, and pushed. Sessions Claude Code saves under ~/.claude/projects/ for the project's folder or one of its working copies, from the
Claude app or a terminal, become conversations too (id "claudeapp-<session>", so a later import updates it in place); the
sessions the desktop app's own chat started are already conversations and are left alone. The agent's thinking and tool results
are left out: a transcript says who said what and what was done. Every command prints one line of JSON; a failure exits 1 with
{"error": "..."}. The project is the current folder, or --root. Standard library only.
"""
import argparse
import json
import os
import re
import subprocess
import sys
import tempfile
import time
import unicodedata
from datetime import datetime
from pathlib import Path

FOLDER = "transcripts/conversations"
NOTE = '# Hemvist: transcripts stay on this computer (person.md, "Commit transcripts")'
LINE = "/transcripts/"
KEPT = "# Hemvist: transcripts written before they were committed by default stay on this computer"
PLAN_LINK = re.compile(r"\s*(?:·|→)\s*\[plan\]\((plans/[^)\s]+\.md)\)")


def day(ms):
    return datetime.fromtimestamp(ms / 1000).strftime("%Y-%m-%d")


def without_plan_link(item):
    return PLAN_LINK.sub("", item, count=1).strip()


def plan_link(item):
    m = PLAN_LINK.search(item)
    return m.group(1) if m else None


def slug(text):
    """A file-name slug: what the item is, without who holds it, its links or markup."""
    what = re.split(r"\s+→\s+", without_plan_link(text))[0]
    what = re.sub(r"\s*\([^()]*\)\.?$", "", what)
    what = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", what)
    what = re.sub(r"[`*~]", "", what)
    s = unicodedata.normalize("NFKD", what.lower())
    s = "".join(ch for ch in s if not unicodedata.combining(ch))
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")[:50]
    return re.sub(r"-+$", "", s) or "item"


def state_file(transcript):
    return re.sub(r"\.md$", "", transcript) + ".json"


def has_content(c):
    return any(i.get("t") in ("user", "item", "text") for i in c.get("items", []))


def transcript_name(root, title, created, taken=()):
    """The file for a conversation: the date it started and its title, with a number added when another one has the name."""
    base = f"{FOLDER}/{day(created)}-{slug(title)}"
    n = 1
    while True:
        f = f"{base}{'-' + str(n) if n > 1 else ''}.md"
        if f not in taken and not (Path(root) / f).exists() and not (Path(root) / state_file(f)).exists():
            return f
        n += 1


def _quote(text):
    return "\n".join(("> " + l) if l else ">" for l in text.strip().split("\n"))


def transcript_markdown(c, person, agent):
    """The conversation as it reads in the panel: who said what, tool calls one line each, permissions and plans with the
    answer given, commits and notes. The brief that opens an item's conversation is never in it; the header names the item."""
    item = next((i for i in c["items"] if i.get("t") == "item"), None)
    head = [f"# {c['title']}", "", f"- Date: {day(c['created'])}", f"- Taking part: {person or 'the person'}, {agent}"]
    if c.get("source") == "claude-app":
        head.append("- From: the Claude app (Claude Code), brought in from its saved session")
    if item:
        plan = c.get("plan") or plan_link(item["text"])
        what = re.split(r"\s+→\s+", without_plan_link(item["text"]))[0]
        head.append(f"- Plan item: {what}" + (f" ([plan](../../{plan}))" if plan else ""))
    out = ["\n".join(head)]
    who = ""

    def say(w, text):
        nonlocal who
        if who != w:
            out.append(f"**{w}**")
            who = w
        out.append(text)

    for i in c["items"]:
        t = i.get("t")
        if t == "user":
            files = i.get("files")
            say(person or "You", "\n\n".join(x for x in [i["text"].strip(), files and "Attached: " + ", ".join(f"`{f['path']}`" for f in files)] if x))
        elif t == "text":
            if i["text"].strip():
                say(agent, i["text"].strip())
        elif t == "tool":
            say(agent, f"- {i['title']}{' (failed)' if i.get('status') == 'failed' else ''}")
        elif t == "perm":
            detail = f": {i['detail']}" if i.get("detail") else ""
            say(agent, f"Asked to run {i['title']}{detail}. " + (f"Answer: {i['answer']}." if i.get("answer") else "Not answered."))
        elif t == "plan":
            say(agent, f"Plan presented:\n\n{_quote(i['text'])}\n\n" + (f"Answer: {i['answer']}." if i.get("answer") else "Waiting for the go-ahead."))
        elif t == "commit":
            say(agent, f"Commit `{i['sha']}` {i['subject']}")
        elif t == "note":
            out.append(f"_{i['text'].strip()}_")
            who = ""
    # Consecutive tool lines read as one list.
    return re.sub(r"(^- .*)\n\n(?=- )", r"\1\n", "\n\n".join(out), flags=re.M) + "\n"


def write_transcript(root, c, person, agent):
    if not c.get("transcript"):
        return False
    f = Path(root) / c["transcript"]
    text = transcript_markdown(c, person, agent)
    try:
        if f.read_text(encoding="utf-8") == text:
            return False
    except OSError:
        pass
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_text(text, encoding="utf-8")
    return True


def _git(root, *args):
    r = subprocess.run(["git", "-C", str(root), *args], capture_output=True, text=True, encoding="utf-8", errors="replace")
    return r.returncode, r.stdout + r.stderr


def keep_earlier_local(root):
    """Earlier versions of the app kept transcripts/ out of git through the clone's own ignore list; the transcripts already
    there stay out, each listed by name, and only new ones are committed. Returns the paths kept out."""
    code, out = _git(root, "rev-parse", "--git-path", "info/exclude")
    if code:
        return []
    f = (Path(root) / out.strip()).resolve()
    if not f.exists():
        return []
    lines = f.read_text(encoding="utf-8").split("\n")
    if NOTE not in lines:
        return []
    at = lines.index(NOTE)
    if at + 1 >= len(lines) or lines[at + 1] != LINE:
        return []
    del lines[at: at + 2]
    code, out = _git(root, "ls-files", "-z", "--", "transcripts")
    tracked = {p for p in out.split("\0") if p}

    def walk(rel):
        p = Path(root) / rel
        if not p.exists():
            return []
        if p.is_dir():
            return [x for n in sorted(os.listdir(p)) for x in walk(f"{rel}/{n}")]
        return [] if rel in tracked else [rel]

    kept = walk("transcripts")
    if kept:
        lines.append(KEPT)
        lines += ["/" + re.sub(r"([*?\[\]!#\\ ])", r"\\\1", r) for r in kept]
    f.write_text(re.sub(r"\n*$", "\n", "\n".join(lines)), encoding="utf-8")
    return kept


SIDE = "transcripts"


def side_repo(root):
    """The side repository transcripts/ is when it has been backed up, or None: transcripts are never committed to the
    project's own repository."""
    side = Path(root) / SIDE
    return side if (side / ".git").exists() else None


def _push_later(side):
    """Pushes the side repository in the background when it has a remote; a failed push is caught up by the next one."""
    if _git(side, "remote", "get-url", "origin")[0] == 0:
        subprocess.Popen(["git", "push", "-q", "origin", "HEAD"], cwd=side, start_new_session=True,
                         stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def commit_transcript(root, file, title, detached=False):
    """Commits one conversation, its transcript and its state, alone, to the side repository when there is one, and pushes
    it there; without one it stays on this computer, uncommitted. Returns an error message, or None."""
    side = side_repo(root)
    if not side:
        return None
    prefix = SIDE + "/"
    files = [f[len(prefix):] for f in (file, state_file(file)) if f.startswith(prefix) and (Path(root) / f).exists()]
    if not files or not _git(side, "status", "--porcelain", "--", *files)[1].strip():
        return None                                    # nothing new since the last commit
    message = f"{'Add' if _git(side, 'cat-file', '-e', f'HEAD:{files[0]}')[0] else 'Update'} conversation: {title}"
    if detached:
        push = ' && { git remote get-url origin >/dev/null 2>&1 && git push -q origin HEAD || true; }'
        subprocess.Popen(["sh", "-c", 'git add -- "$@" && git commit -q -m "$HEMVIST_MESSAGE" -- "$@"' + push, "sh", *files], cwd=side,
                         start_new_session=True, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                         env={**os.environ, "HEMVIST_MESSAGE": message})
        return None
    _git(side, "add", "--", *files)
    code, out = _git(side, "commit", "-q", "-m", message, "--", *files)
    if code:
        lines = [l for l in out.strip().split("\n") if l]
        return (lines[-1] if lines else "git commit failed")[:200]
    _push_later(side)
    return None


def suggested_url(root):
    """The side repository's address: the project's own origin with -private added to the repository's name, so it sits on
    the same host and account. None when the project has no origin."""
    code, url = _git(root, "remote", "get-url", "origin")
    url = url.strip()
    if code or not url:
        return None
    m = re.match(r"^(.*?)(\.git)?/*$", url)
    return f"{m.group(1)}-private{m.group(2) or ''}"


def _github_name(url):
    m = re.match(r"^(?:https://github\.com/|git@github\.com:|ssh://git@github\.com/)([^/]+)/(.+?)(?:\.git)?/*$", url or "")
    return f"{m.group(1)}/{m.group(2)}" if m else None


def backup_status(root):
    side = side_repo(root)
    url = _git(side, "remote", "get-url", "origin")[1].strip() if side and _git(side, "remote", "get-url", "origin")[0] == 0 else None
    pending = None
    if side and url:
        code, out = _git(side, "rev-list", "--count", "@{u}..HEAD")
        pending = int(out.strip()) if code == 0 and out.strip().isdigit() else None
    suggested = suggested_url(root)
    return {"repo": bool(side), "url": url, "pending": pending, "suggested": suggested, "github": bool(_github_name(url or suggested))}


IGNORE = "/transcripts/"


def keep_out(root, commit=True):
    """Makes the project's repository ignore transcripts/ and stop tracking what it tracked there (the files stay on disk).
    With commit, that is committed alone, whatever else is staged; without, it is staged. The history keeps what was
    committed before. Returns whether anything changed."""
    root = Path(root)
    ignored = _git(root, "check-ignore", "-q", "--no-index", "--", "transcripts/x")[0] == 0
    tracked = bool(_git(root, "ls-files", "--", SIDE)[1].strip())
    if ignored and not tracked:
        return False
    if not ignored:
        gi = root / ".gitignore"
        text = gi.read_text(encoding="utf-8") if gi.exists() else ""
        gi.write_text(text + ("" if not text or text.endswith("\n") else "\n") + IGNORE + "\n", encoding="utf-8")

    def git_with(env):
        def g(*a):
            r = subprocess.run(["git", "-C", str(root), *a], capture_output=True, text=True, env=env)
            return r.returncode, r.stdout + r.stderr
        return g

    def change(g):
        if not ignored:
            g("add", "--", ".gitignore")
        if tracked:
            g("rm", "-r", "-q", "--cached", "--ignore-unmatch", "--", SIDE)

    if commit and _git(root, "rev-parse", "-q", "--verify", "HEAD")[0] == 0:
        with tempfile.TemporaryDirectory() as tmp:          # a separate index, so nothing else staged rides along
            g = git_with({**os.environ, "GIT_INDEX_FILE": str(Path(tmp) / "index")})
            g("read-tree", "HEAD")
            change(g)
            code, out = g("commit", "-q", "--no-verify", "-m", "Keep transcripts/ out of the repository: conversations stay on this computer")
            if code:
                raise ValueError(out.strip().split("\n")[-1][:200])
    change(git_with(None))                                 # the real index agrees with the commit
    return True


def backup(root, url=None, create=False):
    """Makes transcripts/ a git repository of its own, commits what is in it, points it at its private repository (url, or
    the suggested one) and pushes. With create, first makes that repository, private, on GitHub with gh. The project's
    own repository is made to ignore transcripts/ first."""
    root = Path(root)
    keep_out(root)
    side = root / SIDE
    side.mkdir(exist_ok=True)
    url = url or (backup_status(root)["url"]) or suggested_url(root)
    if not url:
        raise ValueError("no address: the project has no origin, so give --url")
    created = False
    if create:
        name = _github_name(url)
        if not name:
            raise ValueError(f"--create makes the repository on GitHub only; create it on its host, then give --url ({url})")
        r = subprocess.run(["gh", "repo", "create", name, "--private", "--description",
                            f"Private material of {name.split('/')[1].removesuffix('-private')}: conversations and other transcripts"],
                           capture_output=True, text=True)
        if r.returncode and "already exists" not in (r.stdout + r.stderr) and "Name already exists" not in (r.stdout + r.stderr):
            raise ValueError((r.stderr or r.stdout).strip().split("\n")[-1][:200] or "gh repo create failed")
        created = r.returncode == 0
    if not (side / ".git").exists():
        code, out = _git(side, "init", "-q", "-b", "main")
        if code:
            raise ValueError(out.strip()[:200])
    if _git(side, "remote", "get-url", "origin")[0] == 0:
        _git(side, "remote", "set-url", "origin", url)
    else:
        _git(side, "remote", "add", "origin", url)
    _git(side, "add", "-A")
    if _git(side, "status", "--porcelain")[1].strip():
        code, out = _git(side, "commit", "-q", "-m", "Back up what is in transcripts/")
        if code:
            raise ValueError(out.strip().split("\n")[-1][:200])
    pushed = False
    if _git(side, "rev-parse", "-q", "--verify", "HEAD")[0] == 0:
        code, out = _git(side, "push", "-q", "-u", "origin", "HEAD")
        if code:
            raise ValueError(f"pushing to {url} failed: " + out.strip().split("\n")[-1][:200])
        pushed = True
    return {"url": url, "created": created, "pushed": pushed}


# ── Claude Code sessions ─────────────────────────────────────────────────────────────────────────────────────────
def claude_folder(root, home=None):
    home = Path(home) if home else Path.home() / ".claude" / "projects"
    return home / re.sub(r"[^A-Za-z0-9]", "-", str(root))


def _clean_user(t):
    t = re.sub(r"<system-reminder>[\s\S]*?</system-reminder>", "", t)
    return re.sub(r"<pasted_content[^>]*>|</pasted_content[^>]*>", "", t).strip()


def _hint(name, inp):
    inp = inp or {}
    v = next((inp[k] for k in ("command", "file_path", "path", "pattern", "query", "description", "url") if inp.get(k)), "")
    return name + (" " + re.sub(r"\s+", " ", str(v))[:100] if v else "")


def _ms(ts):
    try:
        return int(datetime.fromisoformat(ts.replace("Z", "+00:00")).timestamp() * 1000)
    except (AttributeError, ValueError):
        return 0


def session_to_conversation(file):
    """One session file as a conversation, or None when nothing was said in it or it did not come from the Claude app or a
    terminal (the desktop app's own chat runs Claude Code as another entry point)."""
    sid = Path(file).stem
    items, failed = [], set()
    title, first, last, entry = "", 0, 0, ""
    parsed = []
    for l in Path(file).read_text(encoding="utf-8").split("\n"):
        try:
            parsed.append(json.loads(l))
        except ValueError:
            pass                                     # a partial last line while the session is running
    for d in parsed:
        c = (d.get("message") or {}).get("content")
        if d.get("type") == "user" and isinstance(c, list):
            for b in c:
                if isinstance(b, dict) and b.get("type") == "tool_result" and b.get("is_error"):
                    failed.add(b.get("tool_use_id"))
    for d in parsed:
        if d.get("type") == "custom-title" and d.get("customTitle"):
            title = d["customTitle"]
        if d.get("type") not in ("user", "assistant") or d.get("isSidechain") or d.get("isMeta"):
            continue
        entry = entry or d.get("entrypoint") or ""
        t = _ms(d.get("timestamp"))
        if t:
            first = first or t
            last = t
        c = (d.get("message") or {}).get("content")
        blocks = [{"type": "text", "text": c}] if isinstance(c, str) else c if isinstance(c, list) else []
        for b in blocks:
            if not isinstance(b, dict):
                continue
            if d["type"] == "user" and b.get("type") == "text":
                x = _clean_user(b["text"])
                if x:
                    items.append({"t": "user", "text": x, **({"at": t} if t else {})})
            elif d["type"] == "assistant" and b.get("type") == "text" and b["text"].strip():
                items.append({"t": "text", "text": b["text"].strip(), **({"at": t} if t else {})})
            elif d["type"] == "assistant" and b.get("type") == "tool_use":
                items.append({"t": "tool", "id": b.get("id"), "title": _hint(b.get("name", ""), b.get("input")), "status": "failed" if b.get("id") in failed else "done"})
    if entry not in ("claude-desktop", "cli") or not any(i["t"] == "user" for i in items):
        return None                                  # the desktop app's own chat, or nothing said
    first_user = next(i for i in items if i["t"] == "user")
    if first_user["text"].startswith("This conversation is about one item in PLAN.md"):
        return None                                  # the brief the app gives an item's agent
    now = int(time.time() * 1000)
    return {"id": "claudeapp-" + sid, "agent": "claude", "source": "claude-app", "title": title or first_user["text"].split("\n")[0][:70],
            "created": first or now, "updated": last or first or now, "session": sid, "items": items}


def read_state(root):
    folder = Path(root) / FOLDER
    out = []
    if folder.exists():
        for n in sorted(os.listdir(folder)):
            if n.endswith(".json"):
                try:
                    c = json.loads((folder / n).read_text(encoding="utf-8"))
                    if c.get("id") and isinstance(c.get("items"), list):
                        out.append(c)
                except (ValueError, OSError):
                    pass
    return out


def save_state(root, c):
    if not c["items"] or not Path(root).exists():
        return
    if not c.get("transcript"):
        c["transcript"] = transcript_name(root, c["title"], c["created"])
    p = Path(root) / state_file(c["transcript"])
    p.parent.mkdir(parents=True, exist_ok=True)
    tmp = p.with_name(p.name + f".{os.getpid()}.tmp")
    tmp.write_text(json.dumps(c, ensure_ascii=False), encoding="utf-8")
    os.replace(tmp, p)                               # whole or not at all, since another copy of the app may be reading it


def import_sessions(root, seen, home=None, quiet_ms=60000):
    """Brings in every session of the project's folder that is new or has changed since it was last read (`seen` maps each file
    to the modification time read), writes each as a conversation with its transcript, and commits it once it has been quiet
    for quiet_ms. Returns the ids brought in and the updated `seen`."""
    main = claude_folder(root, home)
    allf, slug_ = main.parent, main.name
    if not allf.exists():
        return [], seen
    folders = [n for n in sorted(os.listdir(allf)) if n == slug_ or n.startswith(slug_ + "--worktrees-") or n.startswith(slug_ + "--claude-worktrees-")]
    have = read_state(root)
    own = {c.get("session") for c in have if not c.get("source") and c.get("session")}
    by_id = {c["id"]: c for c in have}
    ids, seen = [], dict(seen)
    for d in folders:
        for n in sorted(os.listdir(allf / d)):
            if not n.endswith(".jsonl"):
                continue
            f = allf / d / n
            sid, m = f.stem, os.stat(f).st_mtime * 1000
            if sid in own or seen.get(str(f)) == m:
                continue
            seen[str(f)] = m
            try:
                c = session_to_conversation(f)
            except (OSError, ValueError):
                continue
            if not c:
                continue
            mine = by_id.get(c["id"])
            if mine and mine.get("transcript"):
                c["transcript"] = mine["transcript"]
            save_state(root, c)
            write_transcript(root, c, "", "Claude")
            if time.time() * 1000 - c["updated"] > quiet_ms:
                commit_transcript(root, c["transcript"], c["title"])
            ids.append(c["id"])
    return ids, seen


# ── Command line ─────────────────────────────────────────────────────────────────────────────────────────────────
def run(a):
    root = Path(a.root).resolve()
    if a.cmd == "name":
        return {"transcript": transcript_name(root, a.title, a.created, set(a.taken))}
    if a.cmd == "write":
        c = json.load(sys.stdin)
        c["transcript"] = a.transcript
        return {"written": write_transcript(root, c, a.person, a.agent)}
    if a.cmd == "commit":
        return {"failed": commit_transcript(root, a.file, a.title, a.detached)}   # null when it went through or there was nothing to commit
    if a.cmd == "backup":
        return backup(root, a.url, a.create)
    if a.cmd == "backup-status":
        return backup_status(root)
    if a.cmd == "keep-earlier-local":
        return {"kept": keep_earlier_local(root)}
    if a.cmd == "import":
        req = json.load(sys.stdin) if not sys.stdin.isatty() else {}
        ids, seen = import_sessions(root, req.get("seen", {}), req.get("home"), a.quiet_ms)
        return {"ids": ids, "seen": seen}
    raise SystemExit(json.dumps({"error": "unknown command"}))


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--root", default=".")
    sub = ap.add_subparsers(dest="cmd", required=True)
    n = sub.add_parser("name")
    n.add_argument("--title", required=True)
    n.add_argument("--created", type=int, required=True)
    n.add_argument("--taken", action="append", default=[])
    w = sub.add_parser("write")
    w.add_argument("--transcript", required=True)
    w.add_argument("--person", default="")
    w.add_argument("--agent", default="")
    c = sub.add_parser("commit")
    c.add_argument("--file", required=True)
    c.add_argument("--title", required=True)
    c.add_argument("--detached", action="store_true")
    b = sub.add_parser("backup")
    b.add_argument("--url")
    b.add_argument("--create", action="store_true")
    sub.add_parser("backup-status")
    sub.add_parser("keep-earlier-local")
    i = sub.add_parser("import")
    i.add_argument("--quiet-ms", type=int, default=60000)
    a = ap.parse_args(argv)
    try:
        print(json.dumps(run(a), ensure_ascii=False))
        return 0
    except Exception as e:  # noqa: BLE001 - reported as JSON for the caller
        print(json.dumps({"error": str(e)}, ensure_ascii=False))
        return 1


if __name__ == "__main__":
    sys.exit(main())
