#!/usr/bin/env -S uv run --script
"""Preload canonical project documents into root AGENTS.md for agents without imports.

Run `uv run .soredia/scripts/sync_agent_context.py` after editing PROJECT.md or
.soredia/AGENTS.md. `--check --staged` is used by pre-commit to validate the
committed versions, not merely the working tree.
"""
import subprocess
import sys
from pathlib import Path

START = "<!-- BEGIN GENERATED AGENT CONTEXT -->"
END = "<!-- END GENERATED AGENT CONTEXT -->"
SOURCES = (".soredia/AGENTS.md", "PROJECT.md")


def strip_generated(text):
    start = text.find(START)
    end = text.find(END)
    if start < 0 and end < 0:
        return text.rstrip()
    if start < 0 or end < start:
        raise ValueError("AGENTS.md has malformed generated-context markers")
    end += len(END)
    return (text[:start] + text[end:]).rstrip()


def index_text(path):
    result = subprocess.run(
        ["git", "show", f":{path}"], capture_output=True, text=True,
        encoding="utf-8", errors="replace",
    )
    if result.returncode:
        raise ValueError(f"{path} is missing from the Git index")
    return result.stdout


def compose(root_text, sources):
    base = strip_generated(root_text)
    generated = [START, "## Preloaded project context"]
    for name, content in sources:
        generated.extend((f"### {name}", content.rstrip(), ""))
    generated.append(END)
    return base + "\n\n" + "\n".join(generated) + "\n"


def main():
    root = Path(__file__).resolve().parents[2]
    staged = "--staged" in sys.argv
    check = "--check" in sys.argv
    try:
        if staged:
            actual = index_text("AGENTS.md")
            sources = [(name, index_text(name)) for name in SOURCES]
        else:
            actual = (root / "AGENTS.md").read_text(encoding="utf-8")
            sources = [(name, (root / name).read_text(encoding="utf-8")) for name in SOURCES]
        expected = compose(actual, sources)
        if check:
            if actual != expected:
                print("Generated agent context in AGENTS.md is stale.")
                print("Run: uv run .soredia/scripts/sync_agent_context.py")
                return 1
            return 0
        (root / "AGENTS.md").write_text(expected, encoding="utf-8")
        print("Updated generated context in AGENTS.md from .soredia/AGENTS.md and PROJECT.md.")
        return 0
    except (OSError, ValueError) as exc:
        print(f"Cannot sync agent context: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
