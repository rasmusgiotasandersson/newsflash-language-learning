#!/usr/bin/env python3
"""Check that the relative links in markdown files point at something that exists.

Usage: uv run .hemvist/scripts/check_links.py FILE.md [FILE.md ...]
Exit status 1 and one line per broken link when any is. A link to another markdown file's heading (`file.md#heading`)
must name a heading that is there. Left alone: links with a scheme or an address of their own, links with a
placeholder (`<...>`), anything inside code (fenced blocks and `inline code`), the skeleton's starter files (they are
written for the project's root, not for where they sit), transcripts (a record of what was said) and files under
`.claude/` or `node_modules/`. Standard library only.
"""
import re
import sys
from pathlib import Path
from urllib.parse import unquote

INLINE = re.compile(r'\]\((<[^>\n]+>|[^)\s]+)')
FENCE = re.compile(r'^\s*(```|~~~)')
CODE_SPAN = re.compile(r'`+[^`\n]*`+')
SKIPPED = ("transcripts/", ".hemvist/skeleton/", ".claude/", "node_modules/")


def slug(heading: str) -> str:
    h = re.sub(r"[`*_]", "", heading.strip().lower())
    return re.sub(r"[^\w\- ]", "", h).replace(" ", "-")


def headings(path: Path) -> set[str]:
    out, fenced = set(), False
    for line in path.read_text(encoding="utf-8", errors="replace").split("\n"):
        if FENCE.match(line):
            fenced = not fenced
        elif not fenced and (m := re.match(r"#{1,6}\s+(.*)$", line)):
            out.add(slug(m.group(1)))
    return out


def links(text: str):
    fenced = False
    for n, line in enumerate(text.split("\n"), 1):
        if FENCE.match(line):
            fenced = not fenced
            continue
        if fenced:
            continue
        for m in INLINE.finditer(CODE_SPAN.sub(lambda c: " " * len(c.group(0)), line)):
            yield n, m.group(1).strip("<>")


def check(files, root: Path = Path(".")):
    problems = []
    for f in files:
        rel = Path(f).as_posix()
        if rel.startswith(SKIPPED) or any(s in "/" + rel for s in ("/node_modules/",)):
            continue
        path = root / f
        for n, target in links(path.read_text(encoding="utf-8", errors="replace")):
            if re.match(r"^([a-zA-Z][a-zA-Z0-9+.-]*:|//|/)", target) or "<" in target or "{" in target:
                continue
            where, _, anchor = target.partition("#")
            dest = (path.parent / unquote(where)).resolve() if where else path.resolve()
            if where and not dest.exists():
                problems.append(f"{rel}:{n}: {target} does not exist")
            elif anchor and anchor != "top" and dest.suffix.lower() in (".md", ".markdown") and dest.is_file() and slug(unquote(anchor)) not in headings(dest):
                problems.append(f"{rel}:{n}: {target} names a heading that is not in {Path(where).name or rel}")
    return problems


if __name__ == "__main__":
    bad = check(sys.argv[1:])
    print("\n".join(bad))
    sys.exit(1 if bad else 0)
