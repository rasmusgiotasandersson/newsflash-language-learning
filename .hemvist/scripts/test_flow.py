#!/usr/bin/env python3
"""End-to-end test of the upstream's own workflow: create a project from a clone, update it, contribute back, and the
guards. It needs git and uv, takes about a minute, and runs only in the upstream repo (the one with new_project.py).

Run with: uv run .hemvist/scripts/test_flow.py        (commit your changes first: the test clones what is committed)
"""
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
ENV = {**os.environ, "NO_OPEN": "1", "GIT_AUTHOR_NAME": "Test", "GIT_AUTHOR_EMAIL": "t@example.com", "GIT_COMMITTER_NAME": "Test", "GIT_COMMITTER_EMAIL": "t@example.com"}


def run(*cmd, cwd=None, stdin=None, check=True):
    r = subprocess.run(cmd, cwd=cwd, env=ENV, input=stdin, capture_output=True, text=True, encoding="utf-8")
    if check and r.returncode:
        raise AssertionError(f"{' '.join(cmd)} failed in {cwd}:\n{r.stdout}\n{r.stderr}")
    return r


def git(*args, cwd):
    return run("git", *args, cwd=cwd).stdout


@unittest.skipUnless((ROOT / "new_project.py").is_file() and shutil.which("git") and shutil.which("uv"), "needs the upstream repo, git and uv")
class TestTemplateFlow(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = Path(tempfile.mkdtemp())
        cls.hub = cls.tmp / "hub.git"
        git("clone", "-q", "--bare", str(ROOT), str(cls.hub), cwd=cls.tmp)
        # What is tested is what is checked out here, on master or on a task's branch.
        git("update-ref", "refs/heads/master", git("rev-parse", "HEAD", cwd=ROOT).strip(), cwd=cls.hub)
        git("symbolic-ref", "HEAD", "refs/heads/master", cwd=cls.hub)

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def clone(self, name):
        git("clone", "-q", str(self.hub), name, cwd=self.tmp)
        return self.tmp / name

    def convert(self, clone, answer="y\n"):
        return run(sys.executable, "new_project.py", cwd=clone, stdin=answer, check=False)

    def test_guards_refuse_unsafe_clones(self):
        selfish = self.clone("selfish")
        git("remote", "set-url", "origin", str(selfish), cwd=selfish)
        self.assertIn("own repository", self.convert(selfish).stderr)
        dirty = self.clone("dirty"); (dirty / "README.md").write_text("changed\n")
        self.assertIn("uncommitted", self.convert(dirty).stderr)
        ahead = self.clone("ahead"); git("commit", "-q", "--allow-empty", "-m", "local", cwd=ahead)
        self.assertIn("nowhere else", self.convert(ahead).stderr)
        declined = self.clone("declined")
        self.assertIn("Nothing changed", self.convert(declined, answer="n\n").stderr)
        self.assertTrue((declined / "new_project.py").exists())   # nothing was touched

    def test_create_update_contribute(self):
        proj = self.clone("my-project")
        r = self.convert(proj)
        self.assertEqual(r.returncode, 0, r.stderr)
        top = {p.name for p in proj.iterdir()}
        self.assertTrue({".hemvist", "AGENTS.md", "CLAUDE.md", "PROJECT.md"} <= top)
        self.assertTrue((proj / ".hemvist" / "upstream").is_file())               # the pin lives in the core
        self.assertFalse({"new_project.py", "README.md"} & top)   # the upstream's own root files are gone
        self.assertEqual(len(git("log", "--oneline", cwd=proj).split("\n")) - 1, 1)
        self.assertGreater(len(git("log", "--oneline", "upstream/master", cwd=proj).split("\n")), 5)   # upstream history kept, apart
        self.assertEqual(git("config", "core.hooksPath", cwd=proj).strip(), ".hemvist/githooks")

        # the template moves on upstream: a .hemvist/ change, a root change and a tag
        up = self.clone("up")
        target = up / ".hemvist" / "commands" / "consistency.md"
        target.write_text(target.read_text() + "upstream line\n")
        (up / ".hemvist" / "skeleton" / "NEW.md").write_text("a new starter file\n")
        git("add", "-A", cwd=up); git("commit", "-q", "-m", "upstream edit", cwd=up)
        (up / "README.md").write_text("tweak\n"); git("commit", "-q", "-am", "root tweak", cwd=up)
        git("tag", "v9", cwd=up); git("push", "-q", "origin", "master", "v9", cwd=up)

        # a local edit in the project (committed through the real pre-commit hook), then update: both survive
        agents = proj / ".hemvist" / "AGENTS.md"
        agents.write_text(agents.read_text() + "my local rule\n")
        git("add", "-A", cwd=proj); git("commit", "-q", "-m", "AGENTS: local rule", cwd=proj)
        r = run("uv", "run", ".hemvist/update.py", cwd=proj)
        self.assertIn("Updated", r.stdout)
        self.assertIn("upstream line", (proj / ".hemvist" / "commands" / "consistency.md").read_text())
        self.assertIn("my local rule", agents.read_text())
        self.assertEqual((proj / "NEW.md").read_text(), "a new starter file\n")           # a new starter file, in a commit of its own
        self.assertIn("NEW.md", git("log", "-1", "--name-only", "--format=", cwd=proj).split())
        self.assertEqual(git("tag", cwd=proj).strip(), "")                      # upstream tags never land in refs/tags
        self.assertIn("refs/upstream-tags/v9", git("for-each-ref", "refs/upstream-tags", cwd=proj))
        self.assertIn("Already at", run("uv", "run", ".hemvist/update.py", "v9", cwd=proj).stdout)

        # the machine-readable side: status says what an update would bring and what holds it back; auto takes it only when safe
        (up / ".hemvist" / "commands" / "consistency.md").write_text((up / ".hemvist" / "commands" / "consistency.md").read_text() + "a second upstream line\n")
        git("add", "-A", cwd=up); git("commit", "-q", "-m", "second upstream edit", cwd=up); git("push", "-q", "origin", "master", cwd=up)
        st = json.loads(run("uv", "run", ".hemvist/update.py", "--status", cwd=proj).stdout)
        self.assertEqual((st["state"], st["held"]), ("behind", None))
        self.assertEqual([c["subject"] for c in st["commits"]], ["second upstream edit"])
        self.assertIn("a second upstream line", st["diff"])
        held = json.loads(run("uv", "run", ".hemvist/update.py", "--auto", cwd=proj).stdout)
        self.assertEqual(held["state"], "held")                                           # the project has just had a commit
        self.assertIn("last ten minutes", held["reason"])
        self.assertEqual(json.loads(run("uv", "run", ".hemvist/update.py", "--auto", "--quiet=0", "--busy=a conversation is working", cwd=proj).stdout)["reason"], "a conversation is working")
        agents.write_text(agents.read_text() + "uncommitted\n")
        self.assertIn("not yet committed", json.loads(run("uv", "run", ".hemvist/update.py", "--auto", "--quiet=0", cwd=proj).stdout)["reason"])
        git("checkout", "--", str(agents), cwd=proj)
        taken = json.loads(run("uv", "run", ".hemvist/update.py", "--auto", "--quiet=0", cwd=proj).stdout)
        self.assertEqual(taken["state"], "updated")
        self.assertIn("a second upstream line", (proj / ".hemvist" / "commands" / "consistency.md").read_text())
        self.assertEqual(json.loads(run("uv", "run", ".hemvist/update.py", "--auto", "--quiet=0", cwd=proj).stdout)["state"], "current")

        # contribute: only the .hemvist/ commit goes up, with its message, as a branch
        r = run("uv", "run", ".hemvist/contribute.py", cwd=proj)
        self.assertIn("Pushed 1 commit", r.stdout)
        branch = git("branch", "--list", "contrib/*", cwd=self.hub).strip()
        self.assertTrue(branch)
        self.assertIn("AGENTS: local rule", git("log", "--format=%s", f"master..{branch}", cwd=self.hub))
        self.assertIn("No new commits", run("uv", "run", ".hemvist/contribute.py", cwd=proj).stdout)

        # a contribution needs no account or push access anywhere: --patch writes patch files and a description, which apply with git am
        agents.write_text("a rule sent as a patch\n" + agents.read_text())
        git("commit", "-q", "-am", "AGENTS: a rule sent as a patch", cwd=proj)
        out = self.tmp / "contribution"
        r = run("uv", "run", ".hemvist/contribute.py", "--patch", str(out), cwd=proj)
        self.assertIn("patch file", r.stdout)
        patches = sorted(out.glob("*.patch"))
        self.assertEqual(len(patches), 1)
        self.assertIn("a rule sent as a patch", (out / "DESCRIPTION.md").read_text())
        applied = self.tmp / "applied"; git("clone", "-q", str(self.hub), str(applied), cwd=self.tmp)
        git("-c", "user.name=T", "-c", "user.email=t@t", "am", "-q", str(patches[0]), cwd=applied)
        self.assertIn("a rule sent as a patch", git("log", "-1", "--format=%s", cwd=applied))
        self.assertIn("No new commits", run("uv", "run", ".hemvist/contribute.py", cwd=proj).stdout)

        # the guard: a commit touching both .hemvist/ and project files is refused, and contribute refuses one that slipped through
        agents.write_text(agents.read_text() + "another\n"); (proj / "notes.md").write_text("n\n")
        git("add", "-A", cwd=proj)
        refused = run("git", "commit", "-q", "-m", "mixed", cwd=proj, check=False)
        self.assertNotEqual(refused.returncode, 0)
        self.assertIn("both .hemvist/ and project files", refused.stdout + refused.stderr)
        run("git", "commit", "-q", "--no-verify", "-m", "sneaky mixed", cwd=proj)
        self.assertIn("Split it", run("uv", "run", ".hemvist/contribute.py", cwd=proj, check=False).stderr)

        # a teammate's clone of the project has no upstream remote until its first update
        git("reset", "-q", "--hard", "HEAD~1", cwd=proj)
        mate = self.tmp / "mate"; git("clone", "-q", str(proj), str(mate), cwd=self.tmp)
        self.assertNotIn("upstream", git("remote", cwd=mate))
        target.write_text(target.read_text() + "second upstream\n")
        git("commit", "-q", "-am", "second upstream edit", cwd=up); git("push", "-q", "origin", "master", cwd=up)
        self.assertIn("Updated", run("uv", "run", ".hemvist/update.py", cwd=mate).stdout)
        self.assertIn("upstream", git("remote", cwd=mate))

    @unittest.skipIf(os.name == "nt", "the stand-in gh is a shell script")
    def test_contribute_to_github_counts_as_sent_only_with_a_pull_request(self):
        proj = self.clone("gh-project")
        r = self.convert(proj)
        self.assertEqual(r.returncode, 0, r.stderr)
        # Local repositories stand in for GitHub: HEMVIST_HOST=github selects the pull-request route.
        upstream, fork = self.tmp / "github.com" / "owner" / "core.git", self.tmp / "fork.git"
        for repo in (upstream, fork):
            git("clone", "-q", "--bare", str(self.hub), str(repo), cwd=self.tmp)
        git("config", "-f", ".hemvist/upstream", "upstream.url", str(upstream), cwd=proj)
        git("commit", "-q", "-am", "Point at the stand-in upstream", "--no-verify", cwd=proj)
        stub = self.tmp / "bin" / "gh"
        stub.parent.mkdir()
        stub.write_text('#!/bin/sh\ncase "$1 $2" in\n  "api user") echo someone ;;\n  "api -X") echo someone/core ;;\n  "pr create") printf "%s\\n" "$@" > "$(dirname "$0")/pr"; exit "${PR_EXIT:-0}" ;;\nesac\n')
        stub.chmod(0o755)
        agents = proj / ".hemvist" / "AGENTS.md"
        agents.write_text(agents.read_text() + "a rule to send\n")
        git("commit", "-q", "-am", "AGENTS: a rule to send", cwd=proj)

        env = {**ENV, "PATH": f"{stub.parent}{os.pathsep}{ENV['PATH']}", "FORK_URL": str(fork), "HEMVIST_HOST": "github"}

        def contribute(**extra):
            return subprocess.run(["uv", "run", ".hemvist/contribute.py"], cwd=proj, env={**env, **extra}, capture_output=True, text=True, encoding="utf-8")

        failed = contribute(PR_EXIT="1")
        self.assertNotEqual(failed.returncode, 0)
        self.assertIn("could not be opened", failed.stderr)
        again = contribute()
        self.assertEqual(again.returncode, 0, again.stderr)
        self.assertNotIn("No new commits", again.stdout)
        self.assertIn("--title\nAGENTS: a rule to send\n", (stub.parent / "pr").read_text())   # named after the commit
        self.assertIn("No new commits", contribute().stdout)


if __name__ == "__main__":
    unittest.main()
