#!/usr/bin/env python3
"""Run with: uv run .hemvist/scripts/test_contribute_host.py

Which kind of host an upstream address is on, as contribute.py reads it: GitHub, GitLab, Forgejo (Codeberg, Gitea), or anything else."""
import importlib.util
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

CORE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(CORE))
spec = importlib.util.spec_from_file_location("contribute", CORE / "contribute.py")
contribute = importlib.util.module_from_spec(spec)
spec.loader.exec_module(contribute)


lib = importlib.import_module("lib")
ENV = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}   # a commit hook runs this with git's own variables set


class TestDefaultBranch(unittest.TestCase):
    def test_the_upstreams_default_branch_is_whatever_it_serves(self):
        with tempfile.TemporaryDirectory() as t:
            hub, proj = os.path.join(t, "hub.git"), os.path.join(t, "proj")
            for args in (["init", "-q", "--bare", "-b", "trunk", hub], ["init", "-q", proj]):
                subprocess.run(["git", *args], check=True, capture_output=True, env=ENV)
            os.makedirs(os.path.join(proj, ".hemvist"))
            subprocess.run(["git", "config", "-f", os.path.join(proj, ".hemvist", "upstream"), "upstream.url", hub], check=True, env=ENV)
            work = os.path.join(t, "work")
            subprocess.run(["git", "clone", "-q", hub, work], check=True, capture_output=True, env=ENV)
            subprocess.run(["git", "-C", work, "-c", "user.name=T", "-c", "user.email=t@t", "commit", "-q", "--allow-empty", "-m", "x"], check=True, capture_output=True, env=ENV)
            subprocess.run(["git", "-C", work, "push", "-q", "origin", "HEAD:trunk"], check=True, capture_output=True, env=ENV)
            os.environ.pop("GIT_DIR", None)
            self.assertEqual(lib.default_branch(__import__("pathlib").Path(proj)), "trunk")


class TestHostKind(unittest.TestCase):
    def setUp(self):
        os.environ.pop("HEMVIST_HOST", None)

    def test_kinds(self):
        for url, kind in [("https://github.com/a/b", "github"), ("git@github.com:a/b.git", "github"), ("https://gitlab.com/a/b", "gitlab"),
                          ("ssh://git@gitlab.example.org/a/b.git", "gitlab"), ("https://codeberg.org/a/b", "forgejo"), ("https://git.gitea.example/a/b", "forgejo"),
                          ("https://git.example.org/a/b", "git"), ("/Users/someone/core", "git"), ("/tmp/github.com/owner/core.git", "git")]:
            self.assertEqual(contribute.host_kind(url), kind, url)

    def test_the_host_can_be_named(self):
        os.environ["HEMVIST_HOST"] = "gitlab"
        self.assertEqual(contribute.host_kind("https://git.example.org/a/b"), "gitlab")

    def test_repo_path(self):
        self.assertEqual(contribute.repo_path("https://codeberg.org/a/b.git"), "a/b")
        self.assertEqual(contribute.repo_path("git@gitlab.com:group/sub/b.git"), "group/sub/b")


class TestProjectMode(unittest.TestCase):
    """contribute.py --project: a contributor sends the project's own commits, and only those, to the maintainer's copy."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        t = self.tmp.name
        self.origin, self.work = os.path.join(t, "origin.git"), os.path.join(t, "work")
        self.sh("git", "init", "-q", "--bare", "-b", "main", self.origin, cwd=t)
        self.sh("git", "clone", "-q", self.origin, self.work, cwd=t)
        for c in (["config", "user.name", "T"], ["config", "user.email", "t@t"], ["config", "commit.gpgsign", "false"], ["checkout", "-q", "-b", "main"]):
            self.sh("git", *c, cwd=self.work)
        self.commit("a.txt", "one\n", "start")
        self.sh("git", "push", "-q", "origin", "main", cwd=self.work)

    def tearDown(self):
        self.tmp.cleanup()

    def sh(self, *args, cwd):
        return subprocess.run(args, cwd=cwd, capture_output=True, text=True, env=ENV)

    def commit(self, path, text, msg):
        full = os.path.join(self.work, path)
        os.makedirs(os.path.dirname(full), exist_ok=True)
        with open(full, "w") as f:
            f.write(text)
        self.sh("git", "add", "-A", cwd=self.work)
        r = self.sh("git", "commit", "-q", "-m", msg, cwd=self.work)
        self.assertEqual(r.returncode, 0, r.stderr)

    def contribute(self, *args):
        return self.sh(sys.executable, str(CORE / "contribute.py"), "--project", *args, cwd=self.work)

    def test_only_the_projects_own_commits_are_sent(self):
        self.commit("b.txt", "b\n", "Add b")
        self.commit(".hemvist/scripts/x.py", "x\n", "Core tweak")
        self.commit("c.txt", "c\n", "Add c")
        r = self.contribute()
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        branches = self.sh("git", "branch", "--list", "contrib/*", cwd=self.origin).stdout.split()
        self.assertEqual(len(branches), 1, r.stdout)
        log = self.sh("git", "log", "--format=%s", f"main..{branches[0]}", cwd=self.origin).stdout.split("\n")
        self.assertEqual([m for m in log if m], ["Add c", "Add b"])
        files = self.sh("git", "ls-tree", "-r", "--name-only", branches[0], cwd=self.origin).stdout
        self.assertNotIn(".hemvist", files)

    def test_a_commit_mixing_core_and_project_files_is_refused(self):
        self.commit("b.txt", "b\n", "Add b")
        full = os.path.join(self.work, ".hemvist", "y.py")
        os.makedirs(os.path.dirname(full))
        with open(full, "w") as f:
            f.write("y\n")
        with open(os.path.join(self.work, "b.txt"), "w") as f:
            f.write("bb\n")
        self.sh("git", "add", "-A", cwd=self.work)
        self.sh("git", "commit", "-q", "-m", "Both", cwd=self.work)
        r = self.contribute()
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("Split it", r.stderr)

    def test_nothing_new_and_patch_files(self):
        self.assertIn("No new commits", self.contribute().stdout)
        self.commit("b.txt", "b\n", "Add b")
        out = os.path.join(self.tmp.name, "patches")
        r = self.contribute("--patch", out)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertTrue(os.path.exists(os.path.join(out, "DESCRIPTION.md")))
        self.assertEqual(self.sh("git", "branch", "--list", "contrib/*", cwd=self.origin).stdout.strip(), "")

    def test_without_an_origin_it_says_so(self):
        self.sh("git", "remote", "remove", "origin", cwd=self.work)
        r = self.contribute()
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("no origin", r.stderr)


if __name__ == "__main__":
    unittest.main(argv=[sys.argv[0]], verbosity=0)
