#!/usr/bin/env python3
"""Run with: uv run .hemvist/scripts/test_contract.py

Checks the contract in .hemvist/contract.md against the scripts, on a throwaway project: the commands exist with the JSON answers
a tool may rely on, and the number in .hemvist/contract is an integer. A change to an answer's shape fails here until the contract
text, its number and this test move together."""
import json
import os
import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

CORE = Path(__file__).resolve().parent.parent
SCRIPTS = CORE / "scripts"
ENV = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}


def sh(*args, cwd, stdin=None):
    return subprocess.run(args, cwd=cwd, capture_output=True, text=True, env=ENV, input=stdin)


class TestContract(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name).resolve()
        for c in (["init", "-q", "-b", "main"], ["config", "user.email", "t@t"], ["config", "user.name", "T Person"], ["config", "commit.gpgsign", "false"]):
            sh("git", *c, cwd=self.root)
        (self.root / "PLAN.md").write_text("# PLAN.md\n\n## Now\n\n## Next\n\n## Waiting on\n\n## Later\n")
        sh("git", "add", "-A", cwd=self.root)
        sh("git", "commit", "-q", "-m", "start", cwd=self.root)

    def tearDown(self):
        self.tmp.cleanup()

    def run_script(self, script, *args, stdin=None, ok=True):
        r = sh(sys.executable, str(SCRIPTS / script), "--root", str(self.root), *args, cwd=self.root, stdin=stdin)
        if ok:
            self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        return json.loads(r.stdout.strip().splitlines()[-1])

    def test_number_is_an_integer(self):
        self.assertRegex((CORE / "contract").read_text().strip(), r"^\d+$")

    def test_document_lists_every_plan_command(self):
        text = (CORE / "contract.md").read_text()
        for cmd in ("show", "parse", "finished", "add", "move", "edit", "claim", "finish", "link", "page", "number"):
            self.assertIn(f"| `{cmd}` |", text, cmd)

    def test_document_lists_every_module_command(self):
        text = (CORE / "contract.md").read_text()
        for cmd in ("list", "status", "add NAME URL", "update NAME", "remove NAME"):
            self.assertIn(f"`{cmd}", text, cmd)
        self.assertIn("modules-revoked.toml", text)
        self.assertTrue((CORE / "modules-revoked.toml").is_file())

    def test_plan_commands_answer_as_documented(self):
        plan = lambda *a, **k: self.run_script("plan.py", *a, **k)   # noqa: E731
        shown = plan("show")
        self.assertTrue({"exists", "sections", "user"} <= set(shown))
        self.assertEqual([s["name"] for s in shown["sections"]], ["Now", "Next", "Waiting on", "Later"])
        added = plan("add", "--section", "Next", "--what", "A thing", "--who", "agent")
        self.assertTrue({"committed", "message"} <= set(added) and added["committed"])
        item = plan("show")["sections"][1]["items"][0]
        self.assertTrue(item.startswith("#1 "))
        self.assertEqual(set(plan("parse", stdin="## Next\n\n- One.\n")[0]), {"name", "items"})
        self.assertTrue(plan("edit", "--item", item, "--what", "A better thing")["committed"])
        item = plan("show")["sections"][1]["items"][0]
        self.assertTrue(plan("move", "--item", item, "--to", "Later", "--index", "0")["committed"])
        item = plan("show")["sections"][3]["items"][0]
        (self.root / "plans").mkdir()
        (self.root / "plans" / "1-a-thing.md").write_text("# A thing\n\nScope: project\n")
        self.assertTrue(plan("claim", "--item", item, "--file", "plans/1-a-thing.md")["committed"])
        item = plan("show")["sections"][0]["items"][0]
        self.assertIn("[plan](plans/1-a-thing.md)", item)
        self.assertIn("linked", plan("link", "--item", item, "--file", "plans/1-a-thing.md"))
        done = plan("finish", "--item", item)
        self.assertTrue({"committed", "message", "mentions"} <= set(done))
        fin = plan("finished", "--limit", "5")
        self.assertEqual(set(fin[0]), {"text", "how", "sha", "when", "subject"})
        self.assertEqual(fin[0]["how"], "done")
        self.assertIn("committed", plan("page", "--file", "plans/1-a-thing.md", "--edited"))
        plan("number")

    def test_brief_answers_text(self):
        for kind, args in (("plan-item", ["--item", "#1 X", "--file", "plans/1-x.md"]), ("first-look", ["--item", "#1 X", "--file", "plans/1-x.md"]), ("interview", ["--name", "P"])):
            r = sh(sys.executable, str(SCRIPTS / "brief.py"), kind, *args, cwd=self.root)
            self.assertEqual(set(json.loads(r.stdout)), {"text"}, kind)

    def test_transcripts_answer_as_documented(self):
        t = lambda *a, **k: self.run_script("transcripts.py", *a, **k)   # noqa: E731
        name = t("name", "--title", "Hello", "--created", "1797678000000")
        self.assertTrue(name["transcript"].startswith("transcripts/conversations/"))
        self.assertEqual(set(t("keep-earlier-local")), {"kept"})
        home = self.root / "emptyhome"
        home.mkdir()
        got = t("import", "--quiet-ms", "60000", stdin=json.dumps({"seen": {}, "home": str(home)}))
        self.assertEqual(set(got), {"ids", "seen"})
        conv = {"id": "x", "title": "Hello", "created": 1797678000000, "updated": 1797678000000, "items": []}
        self.assertIn("written", t("write", "--transcript", name["transcript"], "--person", "P", "--agent", "A", stdin=json.dumps(conv)))
        self.assertIn("failed", t("commit", "--file", name["transcript"], "--title", "Hello"))

    def test_task_script_has_the_documented_commands(self):
        text = (SCRIPTS / "task.py").read_text()
        for cmd in ("start", "finish", "drop", "list"):
            self.assertIn(f'add_parser("{cmd}")', text, cmd)

    def test_update_script_has_the_documented_flags(self):
        text = (CORE / "update.py").read_text()
        for flag in ("--status", "--auto", "--finish", "--busy", "--quiet"):
            self.assertIn(flag, text, flag)


if __name__ == "__main__":
    unittest.main()
