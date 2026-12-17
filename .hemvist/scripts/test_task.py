#!/usr/bin/env python3
"""Run with: uv run .hemvist/scripts/test_task.py"""
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

TASK = Path(__file__).resolve().parent / "task.py"


# A commit hook runs with GIT_DIR and GIT_INDEX_FILE set, which would point these throwaway repos at the real one.
CLEAN_ENV = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}


def sh(*args, cwd):
    return subprocess.run(args, cwd=cwd, capture_output=True, text=True, env=CLEAN_ENV)


def task(*args, cwd):
    return sh(sys.executable, str(TASK), *args, cwd=cwd)


class TestTask(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name).resolve() / "proj"
        self.root.mkdir()
        # The script imports lib.py from the core beside it, so the project carries a core with no tests of its own.
        core = self.root / ".hemvist" / "scripts"
        core.mkdir(parents=True)
        (core / "task.py").write_text(TASK.read_text())
        (self.root / ".hemvist" / "lib.py").write_text((TASK.parent.parent / "lib.py").read_text())
        for c in (["init", "-q", "-b", "main"], ["config", "user.email", "t@t"], ["config", "user.name", "T"], ["config", "commit.gpgsign", "false"]):
            sh("git", *c, cwd=self.root)
        (self.root / "a.txt").write_text("one\n")
        self.commit("start")
        self.t = [sys.executable, str(self.root / ".hemvist/scripts/task.py")]

    def tearDown(self):
        self.tmp.cleanup()

    def commit(self, msg, cwd=None):
        sh("git", "add", "-A", cwd=cwd or self.root)
        r = sh("git", "commit", "-q", "-m", msg, cwd=cwd or self.root)
        self.assertEqual(r.returncode, 0, r.stderr)

    def run_task(self, *args, cwd=None):
        return sh(*self.t, *args, cwd=cwd or self.root)

    def test_start_work_finish_merge_drop(self):
        r = self.run_task("start", "x")
        self.assertEqual(r.returncode, 0, r.stderr)
        wc = self.root / ".worktrees" / "x"
        self.assertTrue(wc.is_dir())
        self.assertNotIn(".worktrees", sh("git", "status", "--porcelain", cwd=self.root).stdout)
        (wc / "b.txt").write_text("b\n")
        self.commit("work", wc)
        (self.root / "c.txt").write_text("c\n")      # the main branch moves on meanwhile
        self.commit("other")
        r = self.run_task("finish", cwd=wc)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertIn("Not merged", r.stdout)
        self.assertFalse((self.root / "b.txt").exists())
        r = self.run_task("finish", "--merge", cwd=wc)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertTrue((self.root / "b.txt").exists())
        self.assertEqual(sh("git", "rev-list", "--merges", "--count", "main", cwd=self.root).stdout.strip(), "0")
        self.assertEqual(self.run_task("drop", "x").returncode, 0)
        self.assertFalse(wc.exists())

    def test_an_uncommitted_transcript_does_not_block_the_merge(self):
        (self.root / "transcripts").mkdir()
        (self.root / "transcripts" / "t.md").write_text("said\n")
        self.commit("transcript")
        self.run_task("start", "x")
        wc = self.root / ".worktrees" / "x"
        (wc / "b.txt").write_text("b\n")
        self.commit("work", wc)
        (self.root / "transcripts" / "t.md").write_text("said more\n")
        r = self.run_task("finish", "--merge", cwd=wc)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertEqual((self.root / "transcripts" / "t.md").read_text(), "said more\n")

    def test_conflict_stops_with_the_files_named(self):
        self.run_task("start", "x")
        wc = self.root / ".worktrees" / "x"
        (wc / "a.txt").write_text("mine\n")
        self.commit("mine", wc)
        (self.root / "a.txt").write_text("theirs\n")
        self.commit("theirs")
        r = self.run_task("finish", cwd=wc)
        self.assertEqual(r.returncode, 2)
        self.assertIn("a.txt", r.stdout)

    def test_items_finishing_one_after_another_do_not_conflict_in_the_plan(self):
        plan = "# PLAN\n\n## Now\n\n- A\n- B\n- C\n\n## Next\n"
        (self.root / "PLAN.md").write_text(plan)
        self.commit("plan")
        for n in "ab":
            self.run_task("start", n)
        for n, gone in (("a", "- A\n"), ("b", "- B\n")):
            wc = self.root / ".worktrees" / n
            (wc / (n + ".txt")).write_text(n + "\n")
            (wc / "PLAN.md").write_text(plan.replace(gone, ""))
            self.commit("finish " + n, wc)
        r = self.run_task("finish", "--merge", cwd=self.root / ".worktrees" / "a")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        r = self.run_task("finish", "--merge", cwd=self.root / ".worktrees" / "b")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertEqual((self.root / "PLAN.md").read_text(), plan.replace("- A\n", "").replace("- B\n", ""))
        self.assertTrue((self.root / "b.txt").exists())

    def test_an_edit_elsewhere_in_the_main_folder_does_not_block_the_merge(self):
        self.run_task("start", "x")
        wc = self.root / ".worktrees" / "x"
        (wc / "b.txt").write_text("b\n")
        self.commit("work", wc)
        (self.root / "a.txt").write_text("someone is mid-edit\n")
        r = self.run_task("finish", "--merge", cwd=wc)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertEqual((self.root / "a.txt").read_text(), "someone is mid-edit\n")

    def test_finish_says_when_a_rebase_is_left_unfinished(self):
        self.run_task("start", "x")
        wc = self.root / ".worktrees" / "x"
        (wc / "a.txt").write_text("mine\n")
        self.commit("mine", wc)
        (self.root / "a.txt").write_text("theirs\n")
        self.commit("theirs")
        self.run_task("finish", cwd=wc)
        r = self.run_task("finish", cwd=wc)
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("rebase is still under way", r.stderr)

    def test_drop_refuses_unmerged_work(self):
        self.run_task("start", "x")
        wc = self.root / ".worktrees" / "x"
        (wc / "b.txt").write_text("b\n")
        self.commit("work", wc)
        self.assertNotEqual(self.run_task("drop", "x").returncode, 0)
        self.assertEqual(self.run_task("drop", "x", "--force").returncode, 0)

    def test_finish_refuses_uncommitted_changes(self):
        self.run_task("start", "x")
        wc = self.root / ".worktrees" / "x"
        (wc / "a.txt").write_text("dirty\n")
        self.assertNotEqual(self.run_task("finish", cwd=wc).returncode, 0)

    def test_failing_test_blocks_the_merge(self):
        self.run_task("start", "x")
        wc = self.root / ".worktrees" / "x"
        (wc / "b.txt").write_text("b\n")
        self.commit("work", wc)
        r = self.run_task("finish", "--merge", "--test", "false", cwd=wc)
        self.assertEqual(r.returncode, 3)
        self.assertFalse((self.root / "b.txt").exists())


if __name__ == "__main__":
    unittest.main()
