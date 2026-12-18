#!/usr/bin/env python3
"""Print an opening brief for an agent, from the markdown files in .hemvist/briefs/, so the words that start a piece of work are
the core's, whichever tool starts it.

    uv run .hemvist/scripts/brief.py plan-item  --item TEXT --file plans/NAME.md [--exists] [--plan-mode]
    uv run .hemvist/scripts/brief.py first-look --item TEXT --file plans/NAME.md [--exists] [--plan-mode]
    uv run .hemvist/scripts/brief.py interview  --name PROJECT

plan-item asks for a plan for an item; first-look for a first look at one that is not being worked on yet; interview opens a new
project's first conversation. --exists says the plan file is already written, --plan-mode that the agent has a plan tool of its
own (otherwise it writes the file). The output is one line of JSON: {"text": "..."}.

A brief file holds plain text with {{name}} placeholders and two kinds of block: {{#flag}}...{{/flag}} (kept when the flag is
set) and {{^flag}}...{{/flag}} (kept when it is not). Standard library only.
"""
import argparse
import json
import re
import sys
from pathlib import Path

BRIEFS = Path(__file__).resolve().parent.parent / "briefs"


def render(template, values):
    def block(m):
        kind, flag, body = m.group(1), m.group(2), m.group(3)
        return body if bool(values.get(flag)) == (kind == "#") else ""

    # Blocks do not nest in the briefs, so one pass is enough.
    out = re.sub(r"\{\{([#^])(\w+)\}\}(.*?)\{\{/\2\}\}", block, template, flags=re.S)
    return re.sub(r"\{\{(\w+)\}\}", lambda m: str(values.get(m.group(1), "")), out).strip()


def brief(kind, **values):
    path = BRIEFS / f"{kind}.md"
    if not path.exists():
        raise SystemExit(json.dumps({"error": f"no brief called {kind}"}))
    return render(path.read_text(encoding="utf-8"), values)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("kind", choices=sorted(p.stem for p in BRIEFS.glob("*.md")))
    ap.add_argument("--item", default="")
    ap.add_argument("--file", default="")
    ap.add_argument("--name", default="")
    ap.add_argument("--exists", action="store_true")
    ap.add_argument("--plan-mode", action="store_true")
    a = ap.parse_args(argv)
    text = brief(a.kind, item=a.item, file=a.file, name=a.name, exists=a.exists, plan_mode=a.plan_mode)
    print(json.dumps({"text": text}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
