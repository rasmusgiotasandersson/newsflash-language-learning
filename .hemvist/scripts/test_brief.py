#!/usr/bin/env python3
"""Run with: uv run .hemvist/scripts/test_brief.py"""
import json
import subprocess
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import brief  # noqa: E402

SCRIPT = Path(__file__).resolve().parent / "brief.py"


class TestBrief(unittest.TestCase):
    def test_blocks_and_placeholders(self):
        t = "A {{x}}{{#on}} yes{{/on}}{{^on}} no{{/on}}."
        self.assertEqual(brief.render(t, {"x": "b", "on": True}), "A b yes.")
        self.assertEqual(brief.render(t, {"x": "b", "on": False}), "A b no.")

    def test_plan_item_variants(self):
        plain = brief.brief("plan-item", item="Do it (agent).", file="plans/do-it.md", exists=False, plan_mode=False)
        self.assertIn("Do it (agent).", plain)
        self.assertIn("write your plan for it to plans/do-it.md", plain)
        self.assertNotIn("its current plan in", plain)
        self.assertNotIn("{{", plain)
        planned = brief.brief("plan-item", item="Do it (agent).", file="plans/do-it.md", exists=True, plan_mode=True)
        self.assertIn("its current plan in plans/do-it.md", planned)
        self.assertIn("present your plan for it with your plan tool", planned)

    def test_first_look_and_interview(self):
        look = brief.brief("first-look", item="Someday.", file="plans/someday.md", exists=False, plan_mode=True)
        self.assertIn("not being worked on yet", look)
        self.assertIn("What we do not know yet", look)
        self.assertIn("This project, Acme, is new", brief.brief("interview", name="Acme"))

    def test_command_line(self):
        r = subprocess.run([sys.executable, str(SCRIPT), "interview", "--name", "Acme"], capture_output=True, text=True)
        self.assertIn("Acme", json.loads(r.stdout)["text"])


if __name__ == "__main__":
    unittest.main()
