#!/usr/bin/env python3
"""Run with: uv run .hemvist/scripts/test_plan.py"""
import json
import os
import re
import subprocess
import sys
import tempfile
import unittest
from datetime import datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import plan  # noqa: E402

PLAN_PY = Path(__file__).resolve().parent / "plan.py"
CLEAN_ENV = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}

PLAN = """# PLAN.md

Intro.

## Now

- Build the board (agent). → [PROJECT.md](PROJECT.md#x) · [plan](plans/build.md)
  a note under it

## Next

1. First (agent).
2. Second (Rasmus).

## Waiting on

## Later

- Someday.
"""


def items(text):
    return {s["name"]: s["items"] for s in plan.parse_plan(text)}


class TestParse(unittest.TestCase):
    def test_core_format(self):
        text = "# PLAN.md\n\nThe work ahead.\n\n## Now\n\n- Build the board (agent). → [PROJECT.md](PROJECT.md#x)\n\n## Next\n\n1. First\n2. Second\n\n## Waiting on\n\n## Later\n\n- Someday\n"
        self.assertEqual(items(text), {"Now": ["Build the board (agent). → [PROJECT.md](PROJECT.md#x)"], "Next": ["First", "Second"], "Waiting on": [], "Later": ["Someday"]})

    def test_loose_headings_and_continuations(self):
        text = "## later\n* a\n## Ideas\n- not shown\n## NOW\n- b\n  more of b\n  - a sub-item, left to the file\n"
        self.assertEqual(items(text), {"Now": ["b more of b"], "Next": [], "Waiting on": [], "Later": ["a"]})

    def test_no_plan_file(self):
        with tempfile.TemporaryDirectory() as d:
            self.assertFalse(plan.read_plan(d)["exists"])
            (Path(d) / "PLAN.md").write_text("## Now\r\n- x\r\n")
            self.assertEqual(plan.read_plan(d)["sections"][0], {"name": "Now", "items": ["x"]})


class TestChange(unittest.TestCase):
    def test_add(self):
        self.assertIn("## Waiting on\n\n- Sign in (Rasmus).\n\n## Later", plan.add_item(PLAN, "Waiting on", "Sign in (Rasmus)."))
        self.assertIn("2. Second (Rasmus).\n3. Third (agent).\n", plan.add_item(PLAN, "Next", "Third (agent)."))

    def test_move_takes_lines_under_it_and_renumbers(self):
        first = plan.parse_plan(PLAN)[0]["items"][0]
        m = plan.move_item(PLAN, first, "Next", 1)
        self.assertIn("## Now\n\n## Next\n\n1. First (agent).\n2. Build the board (agent). → [PROJECT.md](PROJECT.md#x) · [plan](plans/build.md)\n  a note under it\n3. Second (Rasmus).", m)
        self.assertIn("1. Second (Rasmus).\n2. First (agent).", plan.move_item(PLAN, "Second (Rasmus).", "Next", 0))
        self.assertIn("## Next\n\n1. Second (Rasmus).\n\n## Waiting on\n\n## Later\n\n- First (agent).\n- Someday.", plan.move_item(PLAN, "First (agent).", "Later", 0))

    def test_remove(self):
        self.assertEqual(plan.remove_item(PLAN, "First (agent)."), PLAN.replace("1. First (agent).\n2. Second", "1. Second"))
        with self.assertRaises(plan.PlanError):
            plan.remove_item(PLAN, "Not there.")

    def test_edit(self):
        first = plan.parse_plan(PLAN)[0]["items"][0]
        self.assertIn("- Build the kanban board (Rasmus). → [PROJECT.md](PROJECT.md#x) · [plan](plans/build.md)\n  a note under it\n", plan.edit_item(PLAN, first, "Build the kanban board", "Rasmus"))
        self.assertIn("- Some day, maybe.\n", plan.edit_item(PLAN, "Someday.", "Some day, maybe"))
        n = "Decide it (Rasmus; the agent brings the options). → [a](a.md)"
        self.assertEqual(plan.edit_item("## Next\n\n1. " + n + "\n", n, "Decide it soon", "agent"), "## Next\n\n1. Decide it soon (agent; the agent brings the options). → [a](a.md)\n")

    def test_claim_text_moves_to_now_and_links(self):
        out = plan.claim_text(PLAN, "Second (Rasmus).", "plans/second.md")
        self.assertIn("## Now\n\n- Build the board", out)
        self.assertIn("- Second (Rasmus). → [plan](plans/second.md)", out)
        self.assertEqual(plan.claim_text(out, "Second (Rasmus).", "plans/second.md"), out)


class TestDone(unittest.TestCase):
    def test_done_file(self):
        at = datetime(2026, 12, 14, 9)
        one = plan.add_done("", "First (agent). → [plan](plans/first.md)", "done", at)
        self.assertEqual(one, plan.DONE_HEAD + "\n- **2026-12-14** · Done · First (agent). → [plan](plans/first.md)\n")
        two = plan.add_done(one, "Second (Rasmus).", "dropped", at)
        self.assertEqual([l for l in two.split("\n") if l.startswith("- ")],
                         ["- **2026-12-14** · Dropped · Second (Rasmus).", "- **2026-12-14** · Done · First (agent). → [plan](plans/first.md)"])
        self.assertEqual([(f["text"], f["how"]) for f in plan.finished_from_done(two)], [("Second (Rasmus).", "dropped"), ("First (agent).", "done")])
        self.assertEqual(len(plan.finished_from_done(two, 1)), 1)

    def test_finished_from_log(self):
        def commit(sha, subject, dropped, diff):
            return f"\x1e{sha}\x1f1700000000\x1f{subject}\x1f{dropped}\n\n{diff}"
        log = (commit("aaaaaaa1", "Ship it", "", "-- Ship the app (agent). → [plan](plans/ship.md)\n")
               + commit("bbbbbbb2", "PLAN.md: drop Old idea", "Old idea.", "-- Old idea.\n")
               + commit("ccccccc3", "Rename", "", "-- Full chat mode: the ask box and the view (agent).\n+- Conversations: the ask box and the view (agent).\n")
               + commit("ddddddd4", "Move", "", "-1. Still here (agent).\n"))
        self.assertEqual(plan.finished_from_log(log, ["Still here (agent)."]), [
            {"text": "Ship the app (agent).", "how": "done", "sha": "aaaaaaa", "when": 1700000000000, "subject": "Ship it"},
            {"text": "Old idea.", "how": "dropped", "sha": "bbbbbbb", "when": 1700000000000, "subject": "PLAN.md: drop Old idea"},
        ])


def sh(*args, cwd):
    return subprocess.run(args, cwd=cwd, capture_output=True, text=True, env=CLEAN_ENV)


class TestCommands(unittest.TestCase):
    """The command line, in a throwaway repository: each change is one commit of only its own files."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name).resolve()
        for c in (["init", "-q", "-b", "main"], ["config", "user.email", "t@t"], ["config", "user.name", "T Person"], ["config", "commit.gpgsign", "false"]):
            sh("git", *c, cwd=self.root)
        (self.root / "PLAN.md").write_text(PLAN)
        (self.root / "other.txt").write_text("one\n")
        sh("git", "add", "-A", cwd=self.root)
        sh("git", "commit", "-q", "-m", "start", cwd=self.root)

    def tearDown(self):
        self.tmp.cleanup()

    def run_plan(self, *args):
        r = sh(sys.executable, str(PLAN_PY), "--root", str(self.root), *args, cwd=self.root)
        return r.returncode, json.loads(r.stdout)

    def subject(self):
        return sh("git", "log", "-1", "--format=%s", cwd=self.root).stdout.strip()

    def test_show(self):
        code, out = self.run_plan("show")
        self.assertEqual(code, 0)
        self.assertEqual(out["user"], "T")
        self.assertEqual(out["sections"][1]["items"], ["First (agent).", "Second (Rasmus)."])

    def test_parse_reads_standard_input(self):
        r = subprocess.run([sys.executable, str(PLAN_PY), "parse"], input="## Now\n- x\n", capture_output=True, text=True)
        self.assertEqual(json.loads(r.stdout)[0], {"name": "Now", "items": ["x"]})

    def test_add_commits_only_the_plan_and_spares_other_edits(self):
        (self.root / "other.txt").write_text("edited, not committed\n")
        sh("git", "add", "other.txt", cwd=self.root)             # staged by someone else
        code, out = self.run_plan("add", "--section", "Later", "--what", "Another idea", "--who", "agent")
        self.assertEqual((code, out["committed"]), (0, True))
        self.assertEqual(self.subject(), 'PLAN.md: add "#1 Another idea" to Later')
        self.assertEqual(sh("git", "show", "--name-only", "--format=", "HEAD", cwd=self.root).stdout.split(), ["PLAN.md"])
        status = sh("git", "status", "--porcelain", cwd=self.root).stdout
        self.assertEqual(status.strip(), "M  other.txt")        # still staged, untouched
        self.assertIn("- #1 Another idea (agent).", (self.root / "PLAN.md").read_text())

    def test_uncommitted_plan_edit_is_not_swept_in(self):
        (self.root / "PLAN.md").write_text(PLAN + "\n- stray local line\n")
        code, out = self.run_plan("move", "--item", "First (agent).", "--to", "Later")
        self.assertEqual((code, out["committed"]), (0, True))
        committed = sh("git", "show", "HEAD:PLAN.md", cwd=self.root).stdout
        self.assertNotIn("stray", committed)
        self.assertIn("stray local line", (self.root / "PLAN.md").read_text())

    def test_finish_moves_the_line_to_done(self):
        code, out = self.run_plan("finish", "--item", "First (agent).")
        self.assertEqual((code, out["committed"]), (0, True))
        self.assertEqual(self.subject(), 'PLAN.md: "First" is done')
        done = (self.root / "DONE.md").read_text()
        self.assertRegex(done, r"- \*\*\d{4}-\d{2}-\d{2}\*\* · Done · First \(agent\)\.")
        self.assertNotIn("First (agent)", (self.root / "PLAN.md").read_text())
        code, fin = self.run_plan("finished")
        self.assertEqual([(f["text"], f["how"]) for f in fin], [("First (agent).", "done")])

    def test_finish_lists_the_pages_that_mention_the_item(self):
        self.run_plan("add", "--section", "Now", "--what", "Ship the board: all of it", "--who", "agent")
        (self.root / "plans").mkdir()
        (self.root / "plans" / "other.md").write_text("Related: ship the board is still open.\n")
        (self.root / "notes.md").write_text("Nothing about it here.\n")
        sh("git", "add", "-A", cwd=self.root)
        sh("git", "commit", "-q", "-m", "pages", cwd=self.root)
        code, out = self.run_plan("finish", "--item", "#1 Ship the board: all of it (agent).")
        self.assertEqual(code, 0, out)
        self.assertEqual(out["mentions"], ["plans/other.md"])

    def test_add_numbers_items_consecutively_and_keeps_a_given_number(self):
        (self.root / "DONE.md").write_text("# DONE.md\n\n- **2026-01-01** · Done · #7 Old work (agent).\n")
        (self.root / "plans").mkdir()
        (self.root / "plans" / "9-some-plan.md").write_text("x\n")
        sh("git", "add", "-A", cwd=self.root)
        sh("git", "commit", "-q", "-m", "more", cwd=self.root)
        code, out = self.run_plan("add", "--section", "Later", "--what", "Fresh idea", "--who", "agent")
        self.assertEqual(code, 0, out)
        self.assertIn("- #10 Fresh idea (agent).", (self.root / "PLAN.md").read_text())
        self.run_plan("add", "--section", "Later", "--what", "#3 Chosen number")
        self.assertIn("- #3 Chosen number.", (self.root / "PLAN.md").read_text())

    def test_the_number_decides_whether_two_lines_are_one_item(self):
        self.assertTrue(plan.alike("#4 Build it (agent).", "#4 Build the thing quite differently (Rasmus)."))
        self.assertFalse(plan.alike("#4 Build the board (agent).", "#5 Build the board (agent)."))
        self.assertTrue(plan.alike("#4 Build the board (agent).", "Build the board (agent)."))
        self.assertEqual(plan.reword("#4 Old (agent). → [x](x.md)", "New wording"), "#4 New wording (agent). → [x](x.md)")
        self.assertEqual(plan.reword("#4 Old (agent).", "#9 Other"), "#9 Other (agent).")

    def test_number_backfills_oldest_first_and_renames_plan_files(self):
        (self.root / "plans").mkdir()
        (self.root / "plans" / "build.md").write_text("Plan.\n")
        (self.root / "plans" / "old.md").write_text("Old plan.\n")
        (self.root / "DONE.md").write_text("# DONE.md\n\nIntro.\n\n- **2026-02-01** · Done · Newer (agent).\n- **2026-01-01** · Done · Older (agent). → [plan](plans/old.md)\n")
        (self.root / "PLAN.md").write_text(PLAN)
        (self.root / "ref.md").write_text("See [the old plan](plans/old.md).\n")
        sh("git", "add", "-A", cwd=self.root)
        sh("git", "commit", "-q", "-m", "setup", cwd=self.root)
        code, out = self.run_plan("number")
        self.assertEqual((code, out["numbered"]), (0, 6), out)
        done = (self.root / "DONE.md").read_text()
        self.assertIn("· Done · #2 Newer (agent).", done)
        self.assertIn("· Done · #1 Older (agent). → [plan](plans/1-old.md)", done)
        self.assertIn("- #3 Build the board (agent). → [PROJECT.md](PROJECT.md#x) · [plan](plans/3-build.md)", (self.root / "PLAN.md").read_text())
        self.assertIn("1. #4 First (agent).", (self.root / "PLAN.md").read_text())
        self.assertTrue((self.root / "plans" / "1-old.md").exists() and not (self.root / "plans" / "old.md").exists())
        self.assertIn("(plans/1-old.md)", (self.root / "ref.md").read_text())
        code, again = self.run_plan("number")
        self.assertEqual(again["numbered"], 0)

    def test_mentions_finds_the_number(self):
        self.run_plan("add", "--section", "Now", "--what", "Ship it", "--who", "agent")
        (self.root / "other.md").write_text("Waits on #1 and not #12.\n")
        (self.root / "unrelated.md").write_text("Only #12 here.\n")
        sh("git", "add", "-A", cwd=self.root)
        sh("git", "commit", "-q", "-m", "pages", cwd=self.root)
        code, out = self.run_plan("finish", "--item", "#1 Ship it (agent).")
        self.assertEqual(out["mentions"], ["other.md"])

    def test_claim_commits_plan_file_and_moves_item(self):
        (self.root / "plans").mkdir()
        (self.root / "plans" / "second.md").write_text("The plan.\n")
        code, out = self.run_plan("claim", "--item", "Second (Rasmus).", "--file", "plans/second.md")
        self.assertEqual((code, out["committed"]), (0, True))
        self.assertEqual(self.subject(), "Claim: Second")
        self.assertEqual(sorted(sh("git", "show", "--name-only", "--format=", "HEAD", cwd=self.root).stdout.split()), ["PLAN.md", "plans/second.md"])
        self.assertIn("- Second (Rasmus). → [plan](plans/second.md)", sh("git", "show", "HEAD:PLAN.md", cwd=self.root).stdout)

    def test_page_commits_the_file_and_its_link_on_their_own(self):
        (self.root / "plans").mkdir()
        (self.root / "plans" / "someday.md").write_text("# Someday\n\nA first look.\n")
        (self.root / "PLAN.md").write_text((self.root / "PLAN.md").read_text() + "\nstray local line\n")
        code, out = self.run_plan("page", "--item", "Someday.", "--file", "plans/someday.md")
        self.assertEqual((code, out["committed"]), (0, True))
        self.assertEqual(self.subject(), "Plan page: Someday")
        self.assertEqual(sorted(sh("git", "show", "--name-only", "--format=", "HEAD", cwd=self.root).stdout.split()), ["PLAN.md", "plans/someday.md"])
        shown = sh("git", "show", "HEAD:PLAN.md", cwd=self.root).stdout
        self.assertIn("- Someday. → [plan](plans/someday.md)", shown)
        self.assertNotIn("stray local line", shown)
        self.assertIn("stray local line", (self.root / "PLAN.md").read_text())
        (self.root / "plans" / "someday.md").write_text("# Someday\n\nEdited.\n")
        code, out = self.run_plan("page", "--file", "plans/someday.md", "--edited")
        self.assertEqual((code, out["committed"]), (0, True))
        self.assertEqual(self.subject(), "Plan page edited: Someday")
        self.assertEqual(sh("git", "show", "--name-only", "--format=", "HEAD", cwd=self.root).stdout.split(), ["plans/someday.md"])
        code, out = self.run_plan("page", "--file", "plans/someday.md", "--edited")
        self.assertEqual((code, out["committed"]), (0, True))   # nothing new: no further commit
        self.assertEqual(self.subject(), "Plan page edited: Someday")

    def test_page_leaves_an_item_that_already_has_another_page(self):
        (self.root / "plans").mkdir()
        (self.root / "plans" / "second.md").write_text("The plan.\n")
        self.run_plan("claim", "--item", "Second (Rasmus).", "--file", "plans/second.md")
        before = self.subject()
        (self.root / "plans" / "stray.md").write_text("# A second page\n")
        code, out = self.run_plan("page", "--item", "Second (Rasmus).", "--file", "plans/stray.md")
        self.assertEqual((code, out["committed"], out["page"]), (0, False, "plans/second.md"))
        self.assertEqual(self.subject(), before)

    def test_add_with_a_file_claims_in_one_commit(self):
        (self.root / "plans").mkdir()
        (self.root / "plans" / "new.md").write_text("The plan.\n")
        code, out = self.run_plan("add", "--section", "Now", "--what", "New thing", "--who", "agent", "--file", "plans/new.md")
        self.assertEqual((code, out["committed"]), (0, True))
        self.assertEqual(sorted(sh("git", "show", "--name-only", "--format=", "HEAD", cwd=self.root).stdout.split()), ["PLAN.md", "plans/new.md"])
        self.assertIn("New thing (agent). → [plan](plans/new.md)", sh("git", "show", "HEAD:PLAN.md", cwd=self.root).stdout)

    def test_add_with_a_page_named_first_takes_its_number(self):
        (self.root / "plans").mkdir()
        (self.root / "plans" / "4-older.md").write_text("x\n")
        (self.root / "plans" / "5-new.md").write_text("The plan.\n")
        code, out = self.run_plan("add", "--section", "Now", "--what", "New thing", "--who", "agent", "--file", "plans/5-new.md")
        self.assertEqual((code, out["committed"]), (0, True), out)
        self.assertIn("- #5 New thing (agent). → [plan](plans/5-new.md)", (self.root / "PLAN.md").read_text())
        (self.root / "plans" / "5-again.md").write_text("Another.\n")
        code, out = self.run_plan("add", "--section", "Now", "--what", "Clash", "--file", "plans/5-again.md")
        self.assertEqual(code, 1)
        self.assertIn("#5 is already in use", out["error"])

    def test_item_given_by_its_number(self):
        self.run_plan("add", "--section", "Later", "--what", "Numbered idea", "--who", "agent")
        line = next(l for l in (self.root / "PLAN.md").read_text().splitlines() if "Numbered idea" in l)
        n = plan.item_id(line[2:])
        code, out = self.run_plan("move", "--item", str(n), "--to", "Next")
        self.assertEqual((code, out["committed"]), (0, True), out)
        code, out = self.run_plan("finish", "--item", f"#{n}")
        self.assertEqual((code, out["committed"]), (0, True), out)
        self.assertNotIn("Numbered idea", (self.root / "PLAN.md").read_text())
        self.assertIn(f"Done · #{n} Numbered idea (agent).", (self.root / "DONE.md").read_text())
        code, out = self.run_plan("finish", "--item", "999")
        self.assertEqual(code, 1)
        self.assertIn("No item #999", out["error"])

    def test_link_writes_the_file_only(self):
        code, out = self.run_plan("link", "--item", "Someday.", "--file", "plans/someday.md")
        self.assertEqual((code, out["linked"]), (0, True))
        self.assertIn("- Someday. → [plan](plans/someday.md)", (self.root / "PLAN.md").read_text())
        self.assertEqual(self.subject(), "start")

    def test_missing_item_is_an_error(self):
        code, out = self.run_plan("finish", "--item", "Not there.")
        self.assertEqual(code, 1)
        self.assertIn("no longer in PLAN.md", out["error"])

    def test_no_commit(self):
        code, out = self.run_plan("--no-commit", "add", "--section", "Later", "--what", "Quiet")
        self.assertEqual(code, 0)
        self.assertFalse(out["committed"])
        self.assertIn("- #1 Quiet.", (self.root / "PLAN.md").read_text())
        self.assertEqual(self.subject(), "start")


if __name__ == "__main__":
    unittest.main()
