#!/usr/bin/env python3
"""Run with: uv run .hemvist/scripts/test_transcripts.py"""
import json
import os
import subprocess
import sys
import tempfile
import unittest
from datetime import datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import transcripts as T  # noqa: E402

SCRIPT = Path(__file__).resolve().parent / "transcripts.py"
# A commit hook runs with GIT_DIR and GIT_INDEX_FILE set, which would point these throwaway repos (and the functions under
# test, which run git themselves) at the real one.
for _k in [k for k in os.environ if k.startswith("GIT_")]:
    del os.environ[_k]
CLEAN_ENV = dict(os.environ)
AT = int(datetime(2026, 12, 11, 10).timestamp() * 1000)


def sh(*args, cwd):
    return subprocess.run(args, cwd=cwd, capture_output=True, text=True, env=CLEAN_ENV)


class Base(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name).resolve() / "proj"
        self.root.mkdir()
        for c in (["init", "-q", "-b", "main"], ["config", "user.email", "t@t"], ["config", "user.name", "T"], ["config", "commit.gpgsign", "false"]):
            sh("git", *c, cwd=self.root)
        sh("git", "commit", "-q", "--allow-empty", "-m", "start", cwd=self.root)

    def tearDown(self):
        self.tmp.cleanup()

    def git(self, *a):
        return sh("git", *a, cwd=self.root).stdout


class TestMarkdown(unittest.TestCase):
    def test_reads_as_it_did_in_the_panel(self):
        c = {"id": "x", "agent": "claude", "title": "Save transcripts", "created": AT, "updated": AT, "plan": "plans/save.md", "items": [
            {"t": "item", "text": "Save transcripts (agent). → [P](P.md) · [plan](plans/save.md)"},
            {"t": "text", "text": "I read the code."},
            {"t": "tool", "id": "1", "title": "Read chat.ts", "status": "done"},
            {"t": "tool", "id": "2", "title": "Run tests", "status": "failed"},
            {"t": "plan", "id": "p", "text": "# Plan\n\nDo it.", "options": [], "answer": "Go ahead"},
            {"t": "user", "text": "Thanks"},
            {"t": "perm", "id": "q", "title": "Bash", "detail": "npm test", "options": [], "answer": "Allow once"},
            {"t": "commit", "sha": "abc1234", "subject": "Do it"},
            {"t": "note", "text": "Stopped."},
        ]}
        self.assertEqual(T.transcript_markdown(c, "Rasmus", "Claude Code"), """# Save transcripts

- Date: 2026-12-11
- Taking part: Rasmus, Claude Code
- Plan item: Save transcripts (agent). ([plan](../../plans/save.md))

**Claude Code**

I read the code.

- Read chat.ts
- Run tests (failed)

Plan presented:

> # Plan
>
> Do it.

Answer: Go ahead.

**Rasmus**

Thanks

**Claude Code**

Asked to run Bash: npm test. Answer: Allow once.

Commit `abc1234` Do it

_Stopped._
""")

    def test_attached_files_are_named(self):
        c = {"id": "x", "agent": "a", "title": "T", "created": AT, "updated": AT, "items": [{"t": "user", "text": "see", "files": [{"path": "attachments/notes.txt"}]}]}
        self.assertIn("Attached: `attachments/notes.txt`", T.transcript_markdown(c, "R", "A"))


class TestFiles(Base):
    def test_named_by_date_and_title_with_a_number_on_a_clash(self):
        self.assertEqual(T.transcript_name(self.root, "Hello, world!", AT), "transcripts/conversations/2026-12-11-hello-world.md")
        (self.root / T.FOLDER).mkdir(parents=True)
        (self.root / "transcripts/conversations/2026-12-11-hello-world.md").write_text("")
        self.assertEqual(T.transcript_name(self.root, "Hello, world!", AT), "transcripts/conversations/2026-12-11-hello-world-2.md")
        self.assertEqual(T.transcript_name(self.root, "Hello, world!", AT, {"transcripts/conversations/2026-12-11-hello-world-2.md"}), "transcripts/conversations/2026-12-11-hello-world-3.md")

    def test_never_committed_to_the_project_only_to_its_side_repository(self):
        f = "transcripts/conversations/2026-12-11-a.md"
        (self.root / T.FOLDER).mkdir(parents=True)
        (self.root / f).write_text("# A\n")
        (self.root / f.replace(".md", ".json")).write_text("{}")
        before = self.git("rev-parse", "HEAD")
        self.assertIsNone(T.commit_transcript(self.root, f, "A"))
        self.assertEqual(self.git("rev-parse", "HEAD"), before)                    # no side repository: stays on this computer
        bare = Path(self.tmp.name) / "proj-private.git"
        sh("git", "init", "-q", "--bare", str(bare), cwd=self.root)
        self.assertEqual(T.backup(self.root, url=str(bare)), {"url": str(bare), "created": False, "pushed": True})
        side = lambda *a: sh("git", *a, cwd=self.root / "transcripts").stdout
        self.assertEqual(side("ls-files"), "conversations/2026-12-11-a.json\nconversations/2026-12-11-a.md\n")
        self.assertEqual(sh("git", "--git-dir", str(bare), "log", "-1", "--format=%s", "main", cwd=self.root).stdout, "Back up what is in transcripts/\n")
        self.assertEqual(self.git("ls-files"), ".gitignore\n")                     # the project only learned to ignore it
        self.assertEqual(self.git("status", "--porcelain"), "")
        with open(self.root / f, "a") as h:
            h.write("more\n")
        (self.root / "other.md").write_text("x")
        self.assertIsNone(T.commit_transcript(self.root, f, "A"))
        self.assertEqual(side("log", "-1", "--format=%s", "--name-only"), "Update conversation: A\n\nconversations/2026-12-11-a.md\n")
        self.assertEqual(self.git("status", "--porcelain"), "?? other.md\n")       # the project is left alone
        head = side("rev-parse", "HEAD")
        self.assertIsNone(T.commit_transcript(self.root, f, "A"))
        self.assertEqual(side("rev-parse", "HEAD"), head)                          # nothing new: no commit
        s = T.backup_status(self.root)
        self.assertEqual((s["repo"], s["url"]), (True, str(bare)))

    def test_side_repository_named_after_the_project_on_the_same_host(self):
        self.assertIsNone(T.suggested_url(self.root))
        self.git("remote", "add", "origin", "https://github.com/someone/proj.git")
        self.assertEqual(T.suggested_url(self.root), "https://github.com/someone/proj-private.git")
        self.git("remote", "set-url", "origin", "git@gitlab.com:someone/proj")
        self.assertEqual(T.suggested_url(self.root), "git@gitlab.com:someone/proj-private")
        self.assertEqual(T._github_name("git@github.com:someone/proj-private.git"), "someone/proj-private")
        self.assertIsNone(T._github_name("git@gitlab.com:someone/proj-private"))
        with self.assertRaises(ValueError):
            T.backup(self.root, create=True)                                         # creating is GitHub's only

    def test_a_project_that_tracked_transcripts_stops(self):
        f = "transcripts/conversations/2026-12-11-a.md"
        (self.root / T.FOLDER).mkdir(parents=True)
        (self.root / f).write_text("# A\n")
        (self.root / ".gitignore").write_text(".DS_Store")
        self.git("add", "-A")
        self.git("commit", "-q", "-m", "tracked")
        (self.root / "other.md").write_text("x")
        self.git("add", "other.md")
        self.assertTrue(T.keep_out(self.root))
        self.assertEqual(self.git("show", "--name-only", "--format=", "HEAD"), ".gitignore\n" + f + "\n")   # alone: other.md stays staged
        self.git("rm", "-q", "--cached", "other.md")
        (self.root / "other.md").unlink()
        self.assertEqual(self.git("ls-files"), ".gitignore\n")
        self.assertEqual((self.root / ".gitignore").read_text(), ".DS_Store\n/transcripts/\n")
        self.assertTrue((self.root / f).exists())                                  # still on disk
        self.assertEqual(self.git("status", "--porcelain"), "")
        self.assertFalse(T.keep_out(self.root))                                    # once

    def test_earlier_local_transcripts_stay_out_each_by_name(self):
        (self.root / T.FOLDER).mkdir(parents=True)
        (self.root / "transcripts/conversations/old one.md").write_text("# Old\n")
        (self.root / ".git/info/exclude").write_text('# git ls-files --others --exclude-from=.git/info/exclude\n' + T.NOTE + "\n/transcripts/\n")
        self.assertEqual(T.keep_earlier_local(self.root), ["transcripts/conversations/old one.md"])
        self.assertEqual(T.keep_earlier_local(self.root), [])                       # once per clone
        (self.root / "transcripts/conversations/new.md").write_text("# New\n")
        self.assertEqual(self.git("status", "--porcelain", "-uall"), "?? transcripts/conversations/new.md\n")


def line(o):
    return json.dumps(o)


class TestImport(Base):
    def test_sessions_become_conversations_and_own_sessions_are_left_alone(self):
        home = Path(self.tmp.name) / "claude"
        f = T.claude_folder(self.root, home)
        f.mkdir(parents=True)

        def ts(n):
            return datetime.fromtimestamp(1700000000 + n).astimezone().isoformat()

        (f / "aaa.jsonl").write_text("\n".join([
            line({"type": "custom-title", "customTitle": "My session"}),
            line({"type": "user", "entrypoint": "claude-desktop", "timestamp": ts(0), "message": {"content": "Hello <system-reminder>x</system-reminder>"}}),
            line({"type": "assistant", "entrypoint": "claude-desktop", "timestamp": ts(1), "message": {"content": [{"type": "thinking"}, {"type": "text", "text": "Hi **there**"}, {"type": "tool_use", "id": "t1", "name": "Bash", "input": {"command": "ls"}}]}}),
            line({"type": "user", "timestamp": ts(2), "message": {"content": [{"type": "tool_result", "tool_use_id": "t1", "is_error": True, "content": "no"}]}}),
            '{"partial',
        ]))
        (f / "bbb.jsonl").write_text(line({"type": "user", "entrypoint": "sdk-cli", "timestamp": ts(0), "message": {"content": "own"}}))
        (f / "term.jsonl").write_text(line({"type": "user", "entrypoint": "cli", "timestamp": ts(0), "message": {"content": "from a terminal"}}))
        c = T.session_to_conversation(f / "aaa.jsonl")
        self.assertEqual((c["id"], c["title"], c["source"], c["session"]), ("claudeapp-aaa", "My session", "claude-app", "aaa"))
        self.assertEqual([i["t"] for i in c["items"]], ["user", "text", "tool"])
        self.assertEqual(c["items"][0]["text"], "Hello")
        self.assertEqual((c["items"][2]["title"], c["items"][2]["status"]), ("Bash ls", "failed"))
        ids, seen = T.import_sessions(self.root, {}, home)
        self.assertEqual(sorted(ids), ["claudeapp-aaa", "claudeapp-term"])           # a terminal session counts, the app's own chat does not
        self.assertTrue((self.root / T.read_state(self.root)[0]["transcript"]).exists())
        self.assertEqual(T.import_sessions(self.root, seen, home)[0], [])            # unchanged files are not read again
        self.assertIn("Hello", next((self.root / T.FOLDER).glob("*my-session.md")).read_text())
        self.assertIn("Claude", next((self.root / T.FOLDER).glob("*my-session.md")).read_text())
        self.assertEqual(self.git("log", "-1", "--format=%s"), "start\n")         # quiet long ago, but no side repository: not committed
        # a session Hemvist itself holds is skipped; one in a working copy counts; a sibling folder alike in name does not
        own = {"id": "x", "session": "zzz", "agent": "claude", "title": "t", "created": 1, "updated": 1, "items": [{"t": "user", "text": "hi"}]}
        T.save_state(self.root, own)
        for where, sid in [(self.root / ".worktrees" / "x", "zzz"), (self.root / ".worktrees" / "y", "ccc"), (Path(str(self.root) + "-other"), "eee")]:
            d = T.claude_folder(where, home)
            d.mkdir(parents=True)
            (d / f"{sid}.jsonl").write_text(line({"type": "user", "entrypoint": "claude-desktop", "timestamp": ts(0), "message": {"content": sid}}))
        ids, _ = T.import_sessions(self.root, seen, home)
        self.assertEqual(ids, ["claudeapp-ccc"])


class TestCommandLine(Base):
    def run_t(self, *args, input=None):
        r = subprocess.run([sys.executable, str(SCRIPT), "--root", str(self.root), *args], input=input, capture_output=True, text=True, env=CLEAN_ENV)
        return json.loads(r.stdout)

    def test_name_write_commit(self):
        name = self.run_t("name", "--title", "Hi there", "--created", str(AT))["transcript"]
        self.assertEqual(name, "transcripts/conversations/2026-12-11-hi-there.md")
        c = {"id": "x", "agent": "a", "title": "Hi there", "created": AT, "updated": AT, "items": [{"t": "user", "text": "hello"}]}
        self.assertTrue(self.run_t("write", "--transcript", name, "--person", "R", "--agent", "A", input=json.dumps(c))["written"])
        self.assertFalse(self.run_t("write", "--transcript", name, "--person", "R", "--agent", "A", input=json.dumps(c))["written"])
        bare = Path(self.tmp.name) / "side.git"
        sh("git", "init", "-q", "--bare", str(bare), cwd=self.root)
        self.assertEqual(self.run_t("backup-status")["repo"], False)
        self.assertTrue(self.run_t("backup", "--url", str(bare))["pushed"])
        c["items"].append({"t": "user", "text": "again"})
        self.assertTrue(self.run_t("write", "--transcript", name, "--person", "R", "--agent", "A", input=json.dumps(c))["written"])
        self.assertIsNone(self.run_t("commit", "--file", name, "--title", "Hi there")["failed"])
        self.assertEqual(sh("git", "log", "-1", "--format=%s", cwd=self.root / "transcripts").stdout, "Update conversation: Hi there\n")


if __name__ == "__main__":
    unittest.main()
