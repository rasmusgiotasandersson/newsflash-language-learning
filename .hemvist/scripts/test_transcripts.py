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

    def test_committed_alone_and_only_when_something_changed(self):
        f = "transcripts/conversations/2026-12-11-a.md"
        (self.root / T.FOLDER).mkdir(parents=True)
        (self.root / f).write_text("# A\n")
        (self.root / f.replace(".md", ".json")).write_text("{}")
        (self.root / "other.md").write_text("x")
        self.git("add", "other.md")
        self.assertIsNone(T.commit_transcript(self.root, f, "A"))
        self.assertEqual(self.git("log", "-1", "--format=%s", "--name-only"), "Add conversation: A\n\n" + f.replace(".md", ".json") + "\n" + f + "\n")
        self.assertEqual(self.git("status", "--porcelain"), "A  other.md\n")        # what else was staged stays staged
        before = self.git("rev-parse", "HEAD")
        self.assertIsNone(T.commit_transcript(self.root, f, "A"))
        self.assertEqual(self.git("rev-parse", "HEAD"), before)                    # nothing new: no commit
        with open(self.root / f, "a") as h:
            h.write("more\n")
        T.commit_transcript(self.root, f, "A")
        self.assertEqual(self.git("log", "-1", "--format=%s"), "Update conversation: A\n")
        g = "transcripts/conversations/2026-12-11-b.md"
        (self.root / g).write_text("# B\n")
        (self.root / ".gitignore").write_text("/transcripts/conversations/*-b.*\n")
        T.commit_transcript(self.root, g, "B")
        self.assertEqual(self.git("log", "-1", "--format=%s"), "Update conversation: A\n")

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
        self.assertEqual(self.git("log", "-1", "--format=%s").split(":")[0], "Add conversation")   # quiet long ago, so committed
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
        self.assertIsNone(self.run_t("commit", "--file", name, "--title", "Hi there")["failed"])
        self.assertEqual(self.git("log", "-1", "--format=%s"), "Add conversation: Hi there\n")


if __name__ == "__main__":
    unittest.main()
