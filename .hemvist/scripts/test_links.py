#!/usr/bin/env python3
"""Run with: uv run .hemvist/scripts/test_links.py"""
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from links import mentions, referrers, rename, roles


class TestRename(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)

    def tearDown(self):
        self.tmp.cleanup()

    def write(self, rel, text):
        p = self.root / rel
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(text)

    def read(self, rel):
        return (self.root / rel).read_text()

    def test_links_follow_a_rename(self):
        self.write("notes/a.md", "See [b](b.md#top) and [site](https://x.org/b.md).\n")
        self.write("notes/b.md", "# B\n")
        self.write("PROJECT.md", "Read [b](notes/b.md).\n")
        changed = rename(self.root, "notes/b.md", "notes/pricing.md")
        self.assertEqual(self.read("notes/a.md"), "See [b](pricing.md#top) and [site](https://x.org/b.md).\n")
        self.assertEqual(self.read("PROJECT.md"), "Read [b](notes/pricing.md).\n")
        self.assertEqual(sorted(changed), ["PROJECT.md", "notes/a.md"])
        self.assertTrue((self.root / "notes/pricing.md").exists())

    def test_moved_file_keeps_its_own_links(self):
        self.write("notes/a.md", "[b](b.md) [root](../PROJECT.md)\n")
        self.write("notes/b.md", "")
        self.write("PROJECT.md", "")
        rename(self.root, "notes/a.md", "docs/deep/a.md")
        self.assertEqual(self.read("docs/deep/a.md"), "[b](../../notes/b.md) [root](../../PROJECT.md)\n")

    def test_folder_rename(self):
        self.write("notes/a.md", "")
        self.write("PROJECT.md", "[a](notes/a.md)\n")
        rename(self.root, "notes", "journal")
        self.assertEqual(self.read("PROJECT.md"), "[a](journal/a.md)\n")

    def test_code_fences_and_reference_definitions(self):
        self.write("a.md", "```\n[x](b.md)\n```\n[ref]: b.md\n")
        self.write("b.md", "")
        rename(self.root, "b.md", "c.md")
        self.assertEqual(self.read("a.md"), "```\n[x](b.md)\n```\n[ref]: c.md\n")

    def test_names_with_spaces(self):
        self.write("a.md", "[b](b%20c.md)\n")
        self.write("b c.md", "")
        rename(self.root, "b c.md", "d e.md")
        self.assertEqual(self.read("a.md"), "[b](d%20e.md)\n")

    def test_referrers_lists_documents_that_link_to_a_file_or_into_a_folder(self):
        self.write("notes/b.md", "")
        self.write("a.md", "See [b](notes/b.md#top).\n")
        self.write("deep/c.md", "[b](../notes/b.md)\n")
        self.write("fenced.md", "```\n[b](notes/b.md)\n```\n")
        self.write("web.md", "[b](https://x.org/notes/b.md)\n")
        self.write("other.md", "[x](notes/x.md)\n")
        self.assertEqual(referrers(self.root, "notes/b.md"), ["a.md", "deep/c.md"])
        self.assertEqual(referrers(self.root, "notes"), ["a.md", "deep/c.md", "other.md"])

    def test_roles_name_what_the_system_uses_a_file_for(self):
        self.assertTrue(roles("CLAUDE.md"))
        self.assertTrue(roles(".hemvist/scripts/eval_tables.py"))
        self.assertTrue(roles(".claude/commands/consistency.md"))
        self.assertEqual(roles("notes/idea.md"), [])

    def test_mentions_finds_instruction_files_that_name_a_file(self):
        self.write("AGENTS.md", "Read @PROJECT.md and notes/plan.md first.\n")
        self.write("PROJECT.md", "")
        self.write(".github/copilot-instructions.md", "See [rules](../AGENTS.md).\n")
        self.write("notes/plan.md", "")
        self.write("notes/other.md", "mentions notes/plan.md but is not an instruction file\n")
        self.assertEqual(mentions(self.root, "notes/plan.md"), ["AGENTS.md"])
        self.assertEqual(mentions(self.root, "AGENTS.md"), [".github/copilot-instructions.md"])
        self.assertEqual(mentions(self.root, "PROJECT.md"), ["AGENTS.md"])
        self.assertEqual(mentions(self.root, ".hemvist/x.py"), [])

    def test_refuses_to_overwrite_or_escape(self):
        self.write("a.md", "")
        self.write("b.md", "")
        with self.assertRaises(FileExistsError):
            rename(self.root, "a.md", "b.md")
        with self.assertRaises(PermissionError):
            rename(self.root, "a.md", "../outside.md")


if __name__ == "__main__":
    unittest.main()
