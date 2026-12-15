#!/usr/bin/env python3
"""Tests for check_links.py. Run: uv run .hemvist/scripts/test_check_links.py"""
import os
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from check_links import check


class CheckLinks(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        os.chdir(self.root)

    def tearDown(self):
        os.chdir(Path(__file__).parent)
        self.tmp.cleanup()

    def write(self, name, text):
        p = self.root / name
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(text, encoding="utf-8")

    def test_good_links_pass(self):
        self.write("a.md", "# A\n\n## Open items\n")
        self.write("docs/b.md", "[a](../a.md) [a open](../a.md#open-items) [web](https://x.y/z) [mail](mailto:a@b.c) [here](#top)\n")
        self.assertEqual(check(["docs/b.md"]), [])

    def test_missing_file_and_heading_are_reported(self):
        self.write("a.md", "# A\n")
        self.write("b.md", "[gone](nope.md) [heading](a.md#nowhere) [fine](a.md#a)\n")
        bad = check(["b.md"])
        self.assertEqual(len(bad), 2)
        self.assertIn("b.md:1: nope.md does not exist", bad[0])
        self.assertIn("a.md#nowhere", bad[1])

    def test_code_and_placeholders_are_left_alone(self):
        self.write("b.md", "`[x](nope.md)` and [p](plans/<item>.md)\n\n```\n[y](nope.md)\n```\n")
        self.assertEqual(check(["b.md"]), [])

    def test_skeleton_and_transcripts_are_left_alone(self):
        self.write(".hemvist/skeleton/AGENTS.md", "[k](.hemvist/AGENTS.md)\n")
        self.write("transcripts/conversations/x.md", "[k](nope.md)\n")
        self.assertEqual(check([".hemvist/skeleton/AGENTS.md", "transcripts/conversations/x.md"]), [])


if __name__ == "__main__":
    unittest.main()
