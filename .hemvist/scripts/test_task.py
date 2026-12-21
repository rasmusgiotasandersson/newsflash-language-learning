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

    def working_together(self, decides, approval="none"):
        (self.root / "AGENTS.md").write_text(
            f"# AGENTS.md\n\n## Working together\n\n- `Visibility:` public\n- `Decides:` {decides}\n- `Approval:` {approval}\n")
        self.commit("working together")

    def work(self, name="x"):
        self.run_task("start", name)
        wc = self.root / ".worktrees" / name
        (wc / "b.txt").write_text("b\n")
        (wc / (name + ".txt")).write_text("x\n")
        self.commit("work", wc)
        return wc

    def test_a_maintainer_mode_stops_anyone_else_merging_and_hands_the_branch_over(self):
        origin = Path(self.tmp.name).resolve() / "origin.git"
        sh("git", "init", "-q", "--bare", "-b", "main", str(origin), cwd=self.root)
        sh("git", "remote", "add", "origin", str(origin), cwd=self.root)
        self.working_together("maintainer: Dana")
        wc = self.work()
        r = self.run_task("finish", "--merge", cwd=wc)
        self.assertEqual(r.returncode, 4, r.stdout + r.stderr)
        self.assertIn("Dana", r.stdout)
        self.assertFalse((self.root / "b.txt").exists())
        self.assertIn("task/x", sh("git", "branch", "--list", cwd=origin).stdout)
        r = self.run_task("finish", cwd=wc)       # without --merge it is a hand-over, not a failure
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertIn("ready for Dana", r.stdout)

    def test_a_named_maintainer_merges_and_a_first_name_is_enough(self):
        sh("git", "config", "user.name", "Dana Lind", cwd=self.root)
        self.working_together("maintainers: Rasmus, Dana")
        r = self.run_task("finish", "--merge", cwd=self.work())
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertTrue((self.root / "b.txt").exists())

    def test_approval_by_someone_other_than_the_author(self):
        self.working_together("open (anyone merges)", "someone other than the author")
        wc = self.work()
        r = self.run_task("finish", "--merge", cwd=wc)
        self.assertEqual(r.returncode, 4, r.stdout + r.stderr)
        sh("git", "config", "user.name", "Dana", cwd=self.root)      # someone else runs the last step
        r = self.run_task("finish", "--merge", cwd=wc)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertTrue((self.root / "b.txt").exists())

    def test_named_approvers_only(self):
        self.working_together("open", "named: Dana")
        self.assertEqual(self.run_task("finish", "--merge", cwd=self.work()).returncode, 4)

    def test_open_without_approval_and_unfilled_sections_let_anyone_merge(self):
        for decides, approval in (("open", "none beyond the rule above: the agent merges"),
                                  ("open (anyone) | maintainer: NAME", "none | someone other than the author | named: NAME")):
            self.working_together(decides, approval)
            name = "w" + str(abs(hash(decides)))
            r = self.run_task("finish", "--merge", cwd=self.work(name))
            self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
            self.run_task("drop", name)


if __name__ == "__main__":
    unittest.main()
