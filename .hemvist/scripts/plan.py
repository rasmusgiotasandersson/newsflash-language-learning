#!/usr/bin/env python3
"""Read and change a project's PLAN.md, the way the core's rules describe, so people, agents and the app share one implementation.

    uv run .hemvist/scripts/plan.py show                                   the plan as JSON: its four sections and their items
    uv run .hemvist/scripts/plan.py parse                                  the same for PLAN.md text given on standard input
    uv run .hemvist/scripts/plan.py add --section Next --what TEXT [--who NAME]
    uv run .hemvist/scripts/plan.py move --item ITEM --to SECTION [--index N]
    uv run .hemvist/scripts/plan.py edit --item ITEM --what TEXT [--who NAME]
    uv run .hemvist/scripts/plan.py claim --item ITEM --file plans/NAME.md   move the item to Now, link its plan file, commit both
    uv run .hemvist/scripts/plan.py link --item ITEM --file plans/NAME.md   add the plan link to the item's line, in the file only
    uv run .hemvist/scripts/plan.py page --file plans/NAME.md [--item ITEM] [--edited]   commit an item's plan page (and its link, with --item)
    uv run .hemvist/scripts/plan.py number                                  give every item without a number the next one and rename its plan file N-name.md (changes files, does not commit)
    uv run .hemvist/scripts/plan.py finish --item ITEM [--how done|dropped]  move the item's line to the top of DONE.md; the JSON lists `mentions`, the files that name the item, to read again
    uv run .hemvist/scripts/plan.py finished [--limit N]                    what left the plan, newest first, as JSON

An item's line starts with its number, "#42", assigned by add (one more than the highest in PLAN.md, DONE.md and plans/, never reused); refer to it as [#42](plans/42-name.md).
An ITEM is the item's text as PLAN.md has it (its plan link may be left out), or its number ("42" or "#42").
add --file plans/42-name.md gives the item the number the page is named after, when nothing else uses it. Every change is committed at once, on its own:
it is applied to the committed files too and committed through an index of its own, so another session's uncommitted
edits to them, and anything staged, stay as they were. The commit hook still runs. Output is one line of JSON;
a failure exits 1 with {"error": "..."}. Add --no-commit to change the files without committing.

A plan has sections Now, Next, Waiting on and Later; each item is one list line (lines indented under it belong to it);
Next is numbered in order and the rest are bullets. An item that is done or dropped goes to the top of DONE.md as
"- **<date>** · Done · <the item's line>". Standard library only.
"""
import argparse
import json
import os
import re
import subprocess
import sys
import tempfile
from datetime import datetime
from pathlib import Path

SECTIONS = ["Now", "Next", "Waiting on", "Later"]
ITEM = re.compile(r"^(?:[-*+]|\d+[.)])\s+(.*)$")
NESTED = re.compile(r"^\s+(?:[-*+]|\d+[.)])\s")
HEADING = re.compile(r"^#{1,2}\s")
PLAN_LINK = re.compile(r"\s*(?:·|→)\s*\[plan\]\((plans/[^)\s]+\.md)\)")
DONE_HEAD = (
    "# DONE.md\n\n"
    "The work that has been finished or given up, newest first: each item's line as it stood in `PLAN.md`, with the date it "
    "left the plan, and its plan file, which keeps how and why. The rules are in `.hemvist/AGENTS.md`.\n"
)
ENTRY = re.compile(r"^[-*+]\s+\*\*(\d{4})-(\d{2})-(\d{2})\*\*\s+·\s+(Done|Dropped)\s+·\s+(.*)$", re.I)


class PlanError(Exception):
    pass


# ── Item identity ────────────────────────────────────────────────────────────────────────────────────────────────
ID = re.compile(r"^#(\d+)\s+")


def item_id(text):
    """An item's number: the "#N" its line starts with, or None."""
    m = ID.match(text.strip())
    return int(m.group(1)) if m else None


def without_id(text):
    return ID.sub("", text.strip(), count=1)


def plan_link(item):
    m = PLAN_LINK.search(item)
    return m.group(1) if m else None


def without_plan_link(item):
    return PLAN_LINK.sub("", item, count=1).strip()


def item_key(text):
    """An item's identity: its text without its plan link, spacing evened out, so a card can be found again."""
    return without_plan_link(re.sub(r"\s+", " ", text).strip())


def _words(text):
    head = re.split(r"\s+→\s+", without_id(without_plan_link(text)))[0].lower()
    return set(re.findall(r"[^\W_]+", head))


def alike(a, b):
    """The same item, reworded a little: the same number, the same text, or mostly the same words in what it is (overlap of 0.6 or more)."""
    if item_key(a) == item_key(b):
        return True
    ia, ib = item_id(a), item_id(b)
    if ia is not None and ib is not None:
        return ia == ib       # two numbered lines are the same item exactly when the number is
    x, y = _words(a), _words(b)
    if not x or not y:
        return False
    return len(x & y) / len(x | y) >= 0.6


def reword(line, what, who=None):
    """An item's line with what it is, and who holds it, replaced: a note after the holder ("Rasmus; the agent brings the
    options") and the links after "→" stay as they were. who None keeps the holder."""
    ident = item_id(line)
    line = without_id(line)
    m = re.search(r"\s+→\s+", line)
    main, rest = (line[: m.start()], line[m.start():]) if m else (line, "")
    p = re.match(r"^(.*?)\s*\(([^()]*)\)\.?$", main)
    paren = p.group(2) if p else ""
    if who is not None:
        s = re.match(r"^[^;,]*([;,]\s*.*)$", paren)
        if s:
            paren = who.strip() + s.group(1) if who.strip() else re.sub(r"^[;,]\s*", "", s.group(1))
        else:
            paren = who.strip()
    what = re.sub(r"[.:]$", "", re.sub(r"\s+", " ", what).strip())
    if item_id(what) is not None:
        ident, what = item_id(what), without_id(what)
    mark = f"#{ident} " if ident is not None else ""
    return mark + (f"{what} ({paren})." if paren else f"{what}.") + rest


def what_of(item):
    """A short name for an item, for commit messages."""
    head = re.split(r"\s+→\s+", item)[0]
    head = re.sub(r"\s*\([^()]*\)\.?$", "", head)
    head = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", head)
    return re.sub(r"[`*]", "", head)[:60]


# ── Reading the plan ─────────────────────────────────────────────────────────────────────────────────────────────
def split(text):
    return text.replace("\r\n", "\n").replace("\r", "\n").split("\n")


def _section_name(heading):
    return next((s for s in SECTIONS if s.lower() == heading.lower()), None)


def parse_plan(text):
    """The four sections with their items as written (inline markdown included). Whatever else the file holds is left alone."""
    found = {}
    current = None
    for line in split(text):
        h = re.match(r"^##\s+(.+?)\s*#*\s*$", line)
        if h:
            name = _section_name(h.group(1))
            current = found.setdefault(name, []) if name else None
            continue
        if re.match(r"^#\s", line):
            current = None
            continue
        if current is None:
            continue
        item = ITEM.match(line)
        if item:
            current.append(item.group(1).strip())
        elif re.match(r"^\s+\S", line) and current and not NESTED.match(line):
            current[-1] += " " + line.strip()
    return [{"name": n, "items": found.get(n, [])} for n in SECTIONS]


def read_plan(root):
    p = Path(root) / "PLAN.md"
    if not p.exists():
        return {"exists": False, "sections": [{"name": n, "items": []} for n in SECTIONS]}
    return {"exists": True, "sections": parse_plan(p.read_text(encoding="utf-8"))}


# ── Changing it: each change touches only the lines it moves ─────────────────────────────────────────────────────
def layout(lines):
    headings, items = {}, []
    section = None
    i = 0
    while i < len(lines):
        h = re.match(r"^##\s+(.+?)\s*#*\s*$", lines[i])
        if h:
            section = _section_name(h.group(1))
            if section and section not in headings:
                headings[section] = i
            i += 1
            continue
        if HEADING.match(lines[i]):
            section = None
            i += 1
            continue
        m = ITEM.match(lines[i]) if section else None
        if not m:
            i += 1
            continue
        end, text = i + 1, m.group(1).strip()
        while end < len(lines) and re.match(r"^\s+\S", lines[end]):
            if not NESTED.match(lines[end]):
                text += " " + lines[end].strip()
            end += 1
        items.append({"section": section, "start": i, "end": end, "text": text})
        i = end
    return headings, items


def _section_end(lines, heading):
    i = heading + 1
    while i < len(lines) and not HEADING.match(lines[i]):
        i += 1
    return i


def renumber(lines):
    n = 0
    for b in layout(lines)[1]:
        if b["section"] == "Next":
            n += 1
            want = f"{n}. "
        else:
            want = "- "
        lines[b["start"]] = re.sub(r"^(?:[-*+]|\d+[.)])\s+", want, lines[b["start"]], count=1)
    return lines


def place(lines, section, index, block):
    """Puts a block of lines into a section, before its index-th item (at its end when there is no such item)."""
    headings, items = layout(lines)
    h = headings.get(section)
    if h is None:
        while lines and not lines[-1].strip():
            lines.pop()
        lines += ["", f"## {section}", ""]
        h = len(lines) - 2
        lines.append("")
    mine = [b for b in items if b["section"] == section]
    if index < len(mine):
        at = mine[max(0, index)]["start"]
    elif mine:
        at = mine[-1]["end"]
    else:
        at = h + 1
        if at < len(lines) and not lines[at].strip():
            at += 1
        else:
            lines.insert(at, "")
            at += 1
        if at >= _section_end(lines, h) and at < len(lines):
            lines.insert(at, "")
    lines[at:at] = block


def find(lines, item):
    k = item_key(item)
    return next((b for b in layout(lines)[1] if item_key(b["text"]) == k), None)


def cut(lines, b):
    """Takes an item's lines out, and the blank line it leaves doubled when its section is now empty."""
    block = lines[b["start"]: b["end"]]
    del lines[b["start"]: b["end"]]
    s = b["start"]
    if s > 0 and s < len(lines) and not lines[s - 1].strip() and not lines[s].strip():
        del lines[s]
    return block


def _gone():
    return PlanError("That item is no longer in PLAN.md.")


def add_item(text, section, line):
    lines = split(text)
    place(lines, section, float("inf"), ["- " + re.sub(r"\s+", " ", line).strip()])
    return "\n".join(renumber(lines))


def move_item(text, item, to, index):
    lines = split(text)
    b = find(lines, item)
    if not b:
        raise _gone()
    before = len([x for x in layout(lines)[1] if x["section"] == to and x["start"] < b["start"]])
    block = cut(lines, b)
    place(lines, to, index - 1 if b["section"] == to and index > before else index, block)
    return "\n".join(renumber(lines))


def edit_item(text, item, what, who=None):
    """Rewords a card: the item's first line gets what it is and who holds it; lines under it stay."""
    lines = split(text)
    b = find(lines, item)
    if not b:
        raise _gone()
    m = re.match(r"^(\s*(?:[-*+]|\d+[.)])\s+)(.*)$", lines[b["start"]])
    lines[b["start"]] = m.group(1) + reword(m.group(2), what, who)
    return "\n".join(lines)


def remove_item(text, item):
    lines = split(text)
    b = find(lines, item)
    if not b:
        raise _gone()
    cut(lines, b)
    return "\n".join(renumber(lines))


def with_link(text, item, file):
    """Adds the plan's link to the item's line, after its other links; the text is left alone when the line is not found as written."""
    lines = text.split("\n")
    key = without_plan_link(item)
    for i, l in enumerate(lines):
        m = re.match(r"^\s*(?:[-*+]|\d+[.)])\s+(.*)$", l)
        if m and without_plan_link(m.group(1).strip()) == key:
            if plan_link(l):
                return text
            lines[i] = l.rstrip() + (" · " if re.search(r"\s→\s", l) else " → ") + f"[plan]({file})"
            return "\n".join(lines)
    return text


def claim_text(text, item, file):
    board = parse_plan(text)
    allitems = [x for s in board for x in s["items"]]
    line = next((x for x in allitems if plan_link(x) == file or item_key(x) == item_key(item)), None)
    if line is None:
        raise _gone()
    in_now = line in next(s for s in board if s["name"] == "Now")["items"]
    moved = text if in_now else move_item(text, line, "Now", float("inf"))
    return with_link(moved, line, file)


# ── DONE.md: what left the plan ──────────────────────────────────────────────────────────────────────────────────
def add_done(text, item, how, when=None):
    """Puts an item's line at the top of DONE.md's entries, under its heading and introduction."""
    lines = split(text if text.strip() else DONE_HEAD)
    day = (when or datetime.now()).strftime("%Y-%m-%d")
    entry = f"- **{day}** · {'Done' if how == 'done' else 'Dropped'} · {re.sub(r"\s+", " ", item).strip()}"
    at = next((i for i, l in enumerate(lines) if re.match(r"^[-*+]\s", l)), -1)
    if at < 0:
        while lines and not lines[-1].strip():
            lines.pop()
        lines += ["", entry, ""]
    else:
        lines.insert(at, entry)
    return "\n".join(lines)


def finished_from_done(text, limit=40):
    out = []
    for line in split(text):
        m = ENTRY.match(line)
        if not m:
            continue
        when = datetime(int(m.group(1)), int(m.group(2)), int(m.group(3)), 12).timestamp() * 1000
        out.append({"text": item_key(m.group(5).strip()), "how": "dropped" if m.group(4).lower() == "dropped" else "done",
                    "sha": "", "when": when, "subject": ""})
        if len(out) >= limit:
            break
    return out


def finished_from_log(log, current, limit=40):
    """An item that leaves PLAN.md in a commit, and does not come back reworded in that commit or stand on the board
    today, was done, or dropped when the commit says so in a "Plan-Dropped: <item>" trailer (the core's earlier rule)."""
    out = []
    for chunk in log.split("\x1e")[1:]:
        head, *rest = chunk.split("\n")
        parts = head.split("\x1f") + [""]
        sha, when, subject, dropped = parts[0], parts[1], parts[2], parts[3]
        gone, came = [], []
        for l in "\n".join(rest).split("\n"):
            if l.startswith("---") or l.startswith("+++"):
                continue
            m = re.match(r"^([-+])((?:[-*+]|\d+[.)])\s+.*)$", l)
            if m:
                (gone if m.group(1) == "-" else came).append(ITEM.match(m.group(2)).group(1).strip())
        drops = [s.strip() for s in dropped.split("\x1d") if s.strip()]
        for t in gone:
            if any(alike(c, t) for c in came) or any(alike(c, t) for c in current) or any(alike(o["text"], t) for o in out):
                continue
            out.append({"text": item_key(t), "how": "dropped" if any(alike(d, t) for d in drops) else "done",
                        "sha": sha[:7], "when": int(when) * 1000, "subject": subject})
            if len(out) >= limit:
                return out
    return out


FINISHED_LOG = ["log", "--since=120.days", "-p", "--no-color", "--unified=0",
                "--format=%x1e%H%x1f%ct%x1f%s%x1f%(trailers:key=Plan-Dropped,valueonly,separator=%x1d)", "--", "PLAN.md"]


def finished(root, limit=40):
    """What left the plan: DONE.md's entries first, then what git shows leaving PLAN.md before DONE.md held it."""
    root = Path(root)
    done = root / "DONE.md"
    from_done = finished_from_done(done.read_text(encoding="utf-8"), limit) if done.exists() else []
    r = _git(root, *FINISHED_LOG)
    current = [x for s in read_plan(root)["sections"] for x in s["items"]]
    from_log = [] if r.returncode else finished_from_log(r.stdout, current, limit)
    older = [g for g in from_log if not any(alike(d["text"], g["text"]) for d in from_done)]
    return sorted(from_done + older, key=lambda f: -f["when"])[:limit]


def used_ids(root, besides=None):
    """The item numbers in use: in PLAN.md, DONE.md and the names of plans/ files, the file `besides` left out."""
    root = Path(root)
    seen = [0]
    for f in ("PLAN.md", "DONE.md"):
        p = root / f
        if p.exists():
            for l in split(p.read_text(encoding="utf-8")):
                m = re.match(r"^(?:[-*+]|\d+[.)])\s+(?:\*\*\d{4}-\d{2}-\d{2}\*\*\s+·\s+(?:Done|Dropped)\s+·\s+)?#(\d+)\s", l, re.I)
                if m:
                    seen.append(int(m.group(1)))
    if (root / "plans").is_dir():
        seen += [int(m.group(1)) for f in (root / "plans").glob("*.md")
                 if (m := re.match(r"^(\d+)-", f.name)) and (besides is None or f.name != Path(besides).name)]
    return seen


def next_id(root, besides=None):
    """The next free item number: one more than the highest in PLAN.md, DONE.md and the names of plans/ files."""
    return max(used_ids(root, besides)) + 1


def resolve_item(root, item):
    """An --item given as its number ("53" or "#53") becomes the item's line in PLAN.md; any other text is kept."""
    m = re.fullmatch(r"#?(\d+)", (item or "").strip())
    p = Path(root) / "PLAN.md"
    if not m or not p.exists():
        return item
    n = int(m.group(1))
    line = next((x for s in parse_plan(p.read_text(encoding="utf-8")) for x in s["items"] if item_id(x) == n), None)
    if line is None:
        raise PlanError(f"No item #{n} in PLAN.md.")
    return line


def number(root):
    """Gives every item without a number the next one, the finished ones first (the oldest first), then the plan's, in
    its order; renames the plan file each links to N-<name>.md with links.py so every link follows. Changes files only."""
    root = Path(root)
    n = first = next_id(root)
    done_p, plan_p = root / "DONE.md", root / "PLAN.md"
    renames = []

    def stamp(line, marker_end, ident):
        """Puts #ident after the first marker_end characters of the line, and queues the plan file's rename."""
        body = line[marker_end:]
        link = plan_link(body)
        if link:
            name = Path(link).name
            if not re.match(r"^\d+-", name):
                renames.append((link, f"plans/{ident}-{name}"))
        return line[:marker_end] + f"#{ident} " + body

    if done_p.exists():
        lines = split(done_p.read_text(encoding="utf-8"))
        idx = [i for i, l in enumerate(lines) if ENTRY.match(l)]
        for i in reversed(idx):   # the bottom of DONE.md is the oldest
            m = ENTRY.match(lines[i])
            if item_id(m.group(5)) is None:
                lines[i] = stamp(lines[i], m.start(5), n)
                n += 1
        done_p.write_text("\n".join(lines), encoding="utf-8")
    if plan_p.exists():
        lines = split(plan_p.read_text(encoding="utf-8"))
        for i, l in enumerate(lines):
            m = ITEM.match(l)
            if m and item_id(m.group(1)) is None and not re.match(r"^\s", l):
                lines[i] = stamp(l, m.start(1), n)
                n += 1
        plan_p.write_text("\n".join(lines), encoding="utf-8")
    for old, new in renames:
        if (root / old).exists():
            r = subprocess.run([sys.executable, str(Path(__file__).resolve().parent / "links.py"), old, new, "--root", str(root)],
                               capture_output=True, text=True)
            if r.returncode:
                raise PlanError(f"could not rename {old}: {r.stderr.strip() or r.stdout.strip()}")
        # a link to a file that is not there is renamed in the text only
    return {"numbered": n - first, "renamed": [new for _, new in renames]}


def mentions(root, item, own=None):
    """Markdown files that name an item, by its plan file or by its short title (the text before the first colon or full
    stop, at least two words), so what they say about it can be read again when it finishes. Not PLAN.md, DONE.md,
    DECISIONS.md, transcripts or the item's own plan file."""
    root = Path(root)
    key = without_id(item_key(item))
    ident = item_id(item)
    own = own or (PLAN_LINK.search(item).group(1) if PLAN_LINK.search(item) else None)
    title = re.split(r"[:.]\s", re.sub(r"[`*]", "", re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", re.split(r"\s+→\s+", key)[0])))[0].strip().lower()
    needles = [title] if len(title.split()) >= 2 else []
    if own:
        needles.append(Path(own).name.lower())
    pattern = re.compile(rf"(?<![\w#])#{ident}(?!\d)") if ident is not None else None
    r = _git(root, "ls-files", "--", "*.md")
    out = []
    for f in r.stdout.split("\n") if not r.returncode else []:
        if not f or f in ("PLAN.md", "DONE.md", "DECISIONS.md") or f == own or f.startswith(("transcripts/", ".hemvist/", "scratch/")):
            continue
        p = root / f
        if not p.exists():
            continue
        body = p.read_text(encoding="utf-8", errors="replace")
        if any(n in body.lower() for n in needles) or (pattern and pattern.search(body)):
            out.append(f)
    return sorted(out)


# ── Committing a change on its own ───────────────────────────────────────────────────────────────────────────────
def _git(root, *args, env=None, input=None):
    e = {k: v for k, v in os.environ.items()} if env is None else env
    return subprocess.run(["git", "-C", str(root), *args], capture_output=True, text=True, encoding="utf-8", env=e, input=input)


def change(root, changes, message, whole=(), commit=True):
    """Apply changes ({file: function(text) -> text}) to the files and commit exactly them. A file in `whole` is committed
    as it is on disk (an item's plan file, new to git when its item is claimed). Returns {"committed": bool, ...}."""
    root = Path(root)
    files = list(changes)
    read = lambda f: (root / f).read_text(encoding="utf-8") if (root / f).exists() else ""  # noqa: E731
    now = {f: read(f) for f in files}
    nxt = {f: changes[f](now[f]) for f in files}       # raises when the item is gone: nothing is written
    if not whole and all(nxt[f] == now[f] for f in files):
        return {"committed": False, "reason": ""}
    if not commit:
        for f in files:
            if nxt[f] != now[f]:
                (root / f).write_text(nxt[f], encoding="utf-8")
        return {"committed": False, "reason": "not committed (--no-commit)"}
    inside = _git(root, "rev-parse", "--git-dir")
    # What each file becomes on top of its committed version, so uncommitted edits to it are never swept in.
    committed_next, was = {}, {}
    for f in files:
        head = _git(root, "show", f"HEAD:{f}")
        was[f] = "" if head.returncode else _git(root, "rev-parse", f"HEAD:{f}").stdout.strip()
        if f in whole:
            committed_next[f] = nxt[f]
        elif not head.returncode:
            try:
                committed_next[f] = changes[f](head.stdout)
            except PlanError:
                committed_next[f] = None
        else:
            committed_next[f] = None if (root / f).exists() else changes[f]("")
    for f in files:
        if nxt[f] != now[f]:
            (root / f).write_text(nxt[f], encoding="utf-8")
    if inside.returncode:
        return {"committed": False, "reason": "not a git repository"}
    if any(committed_next[f] is None for f in files):
        return {"committed": False, "reason": f"{' or '.join(files)} has changes that are not committed yet, so this one was saved but not committed"}
    tmp = tempfile.mkdtemp(prefix="hemvist-plan-")
    env = {**os.environ, "GIT_INDEX_FILE": str(Path(tmp) / "index")}
    try:
        _git(root, "read-tree", "HEAD", env=env)
        blobs = {}
        for f in files:
            r = _git(root, "hash-object", "-w", "--stdin", input=committed_next[f])
            blobs[f] = r.stdout.strip()
            _git(root, "update-index", "--add", "--cacheinfo", f"100644,{blobs[f]},{f}", env=env)
        if _git(root, "diff", "--cached", "--quiet", env=env).returncode == 0:
            return {"committed": True}                 # already so
        r = _git(root, "commit", "-q", "-m", message, env=env)
        if r.returncode:
            lines = [l for l in (r.stdout + r.stderr).strip().split("\n") if l.strip()]
            return {"committed": False, "error": (lines[-1] if lines else "git commit failed")[:200]}
        # The real index follows where it held the committed version (or nothing, for a new file).
        for f in files:
            staged = (_git(root, "ls-files", "-s", "--", f).stdout.split() + ["", ""])[1]
            if staged == was[f]:
                _git(root, "update-index", "--add", "--cacheinfo", f"100644,{blobs[f]},{f}")
        return {"committed": True, "message": message.split("\n")[0]}
    finally:
        import shutil
        shutil.rmtree(tmp, ignore_errors=True)


def claim(root, item, file, commit=True):
    """The core's claim: the item moves to Now and is committed with its plan file, on its own."""
    plan_file = Path(root) / file
    if not plan_file.exists():
        raise PlanError(f"{file} does not exist yet; write the item's plan there first.")
    what = re.sub(r"\s*\([^()]*\)\.?$", "", re.split(r"\s+→\s+", without_plan_link(item))[0])
    return change(root, {"PLAN.md": lambda t: claim_text(t, item, file), file: lambda t: t}, f"Claim: {what}", whole=[file], commit=commit)


def page(root, file, item=None, edited=False, commit=True):
    """Commits an item's plan page, written or edited by hand: the file as it is on disk, with the item's plan link
    when the item is given, on their own like every other plan change."""
    path = Path(root) / file
    if not path.exists():
        raise PlanError(f"{file} does not exist.")
    if item and (root_plan := Path(root) / "PLAN.md").exists():
        have = next((plan_link(x) for sec in parse_plan(root_plan.read_text(encoding="utf-8")) for x in sec["items"] if item_key(x) == item_key(item)), None)
        if have and have != file and (Path(root) / have).exists():
            return {"committed": False, "reason": f"the item already has a page: {have}", "page": have}
    if item:
        what = re.sub(r"[.:]$", "", what_of(without_plan_link(item)))
    else:
        what = next((re.sub(r"^#+\s*", "", l).strip() for l in path.read_text(encoding="utf-8").splitlines() if l.strip()), path.stem)
    changes = {file: lambda t: t}
    if item:
        changes["PLAN.md"] = lambda t: with_link(t, item, file)
    return change(root, changes, f"Plan page{' edited' if edited else ''}: {what[:70]}", whole=[file], commit=commit)


# ── Command line ─────────────────────────────────────────────────────────────────────────────────────────────────
def section_arg(s):
    name = _section_name(s)
    if not name:
        raise PlanError(f"No such section: {s}. The sections are {', '.join(SECTIONS)}.")
    return name


def run(args):
    root = Path(args.root).resolve()
    c = not args.no_commit
    if getattr(args, "item", None):
        args.item = resolve_item(root, args.item)
    if args.cmd == "show":
        sections = read_plan(root)
        name = _git(root, "config", "user.name").stdout.strip().split()
        return {**sections, "user": name[0] if name else ""}
    if args.cmd == "parse":
        return parse_plan(sys.stdin.read())
    if args.cmd == "finished":
        return finished(root, max(1, min(args.limit, 500)))
    if args.cmd == "add":
        to = section_arg(args.section)
        what = re.sub(r"[.:]$", "", re.sub(r"\s+", " ", args.what).strip())
        who = (args.who or "").strip()
        if not what:
            raise PlanError("empty")
        if item_id(what) is None:
            named = re.match(r"^(\d+)-", Path(args.file).name) if args.file else None
            if named and int(named.group(1)) in used_ids(root, besides=args.file):
                raise PlanError(f"#{named.group(1)} is already in use; name {args.file} after a free number, or without one.")
            what = f"#{int(named.group(1)) if named else next_id(root, besides=args.file)} {what}"
        line = f"{what} ({who})." if who else f"{what}."
        if args.file:   # claimed in the same step: the item is added already linked to its page, in one commit
            if not (root / args.file).exists():
                raise PlanError(f"{args.file} does not exist yet; write the item's plan there first.")
            return change(root, {"PLAN.md": lambda t: with_link(add_item(t, to, line), line, args.file), args.file: lambda t: t},
                          f"Claim: {re.sub(r'[.:]$', '', what_of(line))}", whole=[args.file], commit=c)
        return change(root, {"PLAN.md": lambda t: add_item(t, to, line)}, f'PLAN.md: add "{what_of(line)}" to {to}', commit=c)
    if args.cmd == "move":
        to = section_arg(args.to)
        text = (root / "PLAN.md").read_text(encoding="utf-8")
        src = next((s["name"] for s in parse_plan(text) if args.item in s["items"]), None)
        msg = f"PLAN.md: reorder {to}" if src == to else f'PLAN.md: move "{what_of(args.item)}" to {to}'
        return change(root, {"PLAN.md": lambda t: move_item(t, args.item, to, args.index)}, msg, commit=c)
    if args.cmd == "edit":
        if not args.what.strip():
            raise PlanError("empty")
        return change(root, {"PLAN.md": lambda t: edit_item(t, args.item, args.what.strip(), args.who)}, f'PLAN.md: reword "{what_of(args.item)}"', commit=c)
    if args.cmd == "finish":
        how = "dropped" if args.how == "dropped" else "done"
        msg = f'PLAN.md: drop "{what_of(args.item)}"' if how == "dropped" else f'PLAN.md: "{what_of(args.item)}" is done'
        plan_text = (root / "PLAN.md").read_text(encoding="utf-8")
        line = next((x for s in parse_plan(plan_text) for x in s["items"] if alike(x, args.item)), args.item)
        out = change(root, {"PLAN.md": lambda t: remove_item(t, args.item), "DONE.md": lambda t: add_done(t, args.item, how)}, msg, commit=c)
        out["mentions"] = mentions(root, line)
        return out
    if args.cmd == "link":
        p = root / "PLAN.md"
        if p.exists():
            text = p.read_text(encoding="utf-8")
            nxt = with_link(text, args.item, args.file)
            if nxt != text:
                p.write_text(nxt, encoding="utf-8")
                return {"linked": True}
        return {"linked": False}
    if args.cmd == "number":
        return number(root)
    if args.cmd == "claim":
        return claim(root, args.item, args.file, commit=c)
    if args.cmd == "page":
        return page(root, args.file, args.item, args.edited, commit=c)
    raise PlanError("unknown command")


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--root", default=".", help="the project's folder (default: here)")
    ap.add_argument("--no-commit", action="store_true", help="change the files without committing")
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("show")
    sub.add_parser("parse")
    f = sub.add_parser("finished")
    f.add_argument("--limit", type=int, default=40)
    a = sub.add_parser("add")
    a.add_argument("--section", required=True)
    a.add_argument("--what", required=True)
    a.add_argument("--who")
    a.add_argument("--file", help="the item's plan page, written first: the item is added already linked to it, in one commit")
    m = sub.add_parser("move")
    m.add_argument("--item", required=True)
    m.add_argument("--to", required=True)
    m.add_argument("--index", type=int, default=0)
    e = sub.add_parser("edit")
    e.add_argument("--item", required=True)
    e.add_argument("--what", required=True)
    e.add_argument("--who")
    fi = sub.add_parser("finish")
    fi.add_argument("--item", required=True)
    fi.add_argument("--how", choices=["done", "dropped"], default="done")
    li = sub.add_parser("link")
    li.add_argument("--item", required=True)
    li.add_argument("--file", required=True)
    pg = sub.add_parser("page")
    pg.add_argument("--file", required=True)
    pg.add_argument("--item")
    pg.add_argument("--edited", action="store_true")
    sub.add_parser("number")
    cl = sub.add_parser("claim")
    cl.add_argument("--item", required=True)
    cl.add_argument("--file", required=True)
    args = ap.parse_args(argv)
    try:
        print(json.dumps(run(args), ensure_ascii=False))
        return 0
    except PlanError as err:
        print(json.dumps({"error": str(err)}, ensure_ascii=False))
        return 1


if __name__ == "__main__":
    sys.exit(main())
