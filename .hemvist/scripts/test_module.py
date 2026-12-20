#!/usr/bin/env python3
"""Run with: uv run .hemvist/scripts/test_module.py

module.py on throwaway repositories: a module is reviewed before it is installed, installed at exactly the reviewed commit,
updated only after a review of what changed, and refused when it declares less than it contains, needs a newer contract or is revoked."""
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parent / "module.py"
ENV = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}


def sh(*args, cwd, ok=True):
    r = subprocess.run(args, cwd=cwd, capture_output=True, text=True, env=ENV)
    if ok:
        assert r.returncode == 0, r.stdout + r.stderr
    return r


def init(path):
    path.mkdir(parents=True, exist_ok=True)
    for c in (["init", "-q", "-b", "main"], ["config", "user.email", "t@t"], ["config", "user.name", "T Person"], ["config", "commit.gpgsign", "false"]):
        sh("git", *c, cwd=path)


def commit(path, msg):
    sh("git", "add", "-A", cwd=path)
    sh("git", "commit", "-q", "-m", msg, cwd=path)
    return sh("git", "rev-parse", "HEAD", cwd=path).stdout.strip()


MODULE_TOML = 'name = "demo"\ndescription = "A demo module."\nrequires_contract = 1\ncapabilities = ["instructions", "scripts"]\n'


class TestModule(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        t = Path(self.tmp.name).resolve()
        self.mod, self.proj = t / "demo-module", t / "project"
        init(self.mod)
        (self.mod / "module.toml").write_text(MODULE_TOML)
        (self.mod / "demo.md").write_text("# Demo\n")
        (self.mod / "tool.py").write_text("print('hi')\n")
        self.c1 = commit(self.mod, "first")
        init(self.proj)
        (self.proj / ".hemvist").mkdir()
        (self.proj / ".hemvist" / "contract").write_text("1\n")
        (self.proj / "README.md").write_text("x\n")
        commit(self.proj, "start")

    def tearDown(self):
        self.tmp.cleanup()

    def run_module(self, *args, ok=True):
        r = sh(sys.executable, str(SCRIPT), "--root", str(self.proj), *args, cwd=self.proj, ok=ok)
        return json.loads(r.stdout.strip().splitlines()[-1]) if r.returncode == 0 else r

    def test_review_changes_nothing_and_apply_installs_the_reviewed_commit(self):
        review = self.run_module("add", "demo", str(self.mod))
        self.assertEqual((review["state"], review["commit"], review["problems"]), ("review", self.c1, []))
        self.assertEqual(review["capabilities"], ["instructions", "scripts"])
        self.assertFalse((self.proj / "modules").exists())
        self.assertEqual(self.run_module("add", "demo", str(self.mod), "--apply", self.c1)["state"], "installed")
        self.assertTrue((self.proj / "modules" / "demo" / "demo.md").is_file())
        self.assertIn(self.c1, (self.proj / "modules.toml").read_text())
        self.assertEqual(self.run_module("list")["modules"][0]["name"], "demo")
        self.assertEqual(sh("git", "status", "--porcelain", cwd=self.proj).stdout, "")

    def test_apply_refuses_a_commit_that_was_not_reviewed(self):
        (self.mod / "demo.md").write_text("# Demo, changed\n")
        commit(self.mod, "second")
        r = self.run_module("add", "demo", str(self.mod), "--apply", self.c1, ok=False)
        self.assertNotEqual(r.returncode, 0)
        self.assertFalse((self.proj / "modules").exists())

    def test_update_reviews_the_diff_then_takes_it(self):
        self.run_module("add", "demo", str(self.mod), "--apply", self.c1)
        self.assertEqual(self.run_module("update", "demo")["state"], "current")
        (self.mod / "demo.md").write_text("# Demo\n\nMore.\n")
        c2 = commit(self.mod, "second")
        review = self.run_module("update", "demo")
        self.assertEqual((review["state"], review["from"], review["commit"]), ("review", self.c1, c2))
        self.assertIn("+More.", review["diff"])
        self.assertEqual(self.run_module("status")["modules"][0]["state"], "behind")
        self.assertEqual(self.run_module("update", "demo", "--apply", c2)["state"], "updated")
        self.assertIn("More.", (self.proj / "modules" / "demo" / "demo.md").read_text())
        self.assertIn(c2, (self.proj / "modules.toml").read_text())

    def test_code_beyond_the_declared_capabilities_is_refused(self):
        (self.mod / "module.toml").write_text(MODULE_TOML.replace(', "scripts"', ""))
        c = commit(self.mod, "declares too little")
        review = self.run_module("add", "demo", str(self.mod))
        self.assertTrue(any("tool.py" in p for p in review["problems"]))
        self.assertNotEqual(self.run_module("add", "demo", str(self.mod), "--apply", c, ok=False).returncode, 0)

    def test_a_module_that_needs_a_newer_contract_is_refused(self):
        (self.mod / "module.toml").write_text(MODULE_TOML.replace("requires_contract = 1", "requires_contract = 2"))
        commit(self.mod, "needs 2")
        self.assertTrue(any("contract" in p for p in self.run_module("add", "demo", str(self.mod))["problems"]))

    def test_a_revoked_module_is_refused_and_flagged(self):
        (self.proj / ".hemvist" / "modules-revoked.toml").write_text(f'[[revoked]]\nurl = "{self.mod}"\ncommit = "{self.c1[:7]}"\nreason = "test"\n')
        review = self.run_module("add", "demo", str(self.mod))
        self.assertTrue(any("revoked" in p for p in review["problems"]))

    def test_one_repository_can_group_several_modules(self):
        group = self.mod.parent / "group"
        init(group)
        for n in ("alpha", "beta"):
            (group / n).mkdir()
            (group / n / "module.toml").write_text(MODULE_TOML.replace('"demo"', f'"{n}"').replace(', "scripts"', ""))
            (group / n / f"{n}.md").write_text(f"# {n}\n")
        c1 = commit(group, "two modules")
        review = self.run_module("add", "alpha", str(group))
        self.assertEqual((review["folder"], review["files"], review["problems"]), ("alpha", ["alpha.md", "module.toml"], []))
        self.run_module("add", "alpha", str(group), "--apply", c1)
        self.assertTrue((self.proj / "modules" / "alpha" / "alpha.md").is_file())
        self.assertFalse((self.proj / "modules" / "beta").exists())
        (group / "beta" / "beta.md").write_text("# beta, changed\n")
        commit(group, "beta only")
        self.assertEqual(self.run_module("update", "alpha")["state"], "current")
        self.assertEqual(self.run_module("status")["modules"][0]["state"], "current")
        (group / "alpha" / "alpha.md").write_text("# alpha, changed\n")
        c3 = commit(group, "alpha")
        review = self.run_module("update", "alpha")
        self.assertIn("+# alpha, changed", review["diff"])
        self.assertNotIn("beta", review["diff"])
        self.run_module("update", "alpha", "--apply", c3)
        self.assertIn("changed", (self.proj / "modules" / "alpha" / "alpha.md").read_text())

    def test_remove_takes_the_files_and_the_pin(self):
        self.run_module("add", "demo", str(self.mod), "--apply", self.c1)
        self.assertEqual(self.run_module("remove", "demo")["state"], "removed")
        self.assertFalse((self.proj / "modules" / "demo").exists())
        self.assertEqual(self.run_module("list")["modules"], [])


if __name__ == "__main__":
    unittest.main(argv=[sys.argv[0]], verbosity=0)
