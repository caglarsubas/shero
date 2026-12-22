"""Recover an existing queue entry using only a fake Codex server and a temporary team."""

import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import Mock
from uuid import uuid4

if __package__:
    from . import notify
    from .team import Team
else:
    import notify
    from team import Team


def submission(text):
    return {"id": str(uuid4()), "clientUserMessageId": str(uuid4()),
            "input": [{"type": "text", "text": text}]}


class DeveloperWakeTest(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.team = Team(Path(temp.name) / "team")
        self.thread = str(uuid4())
        (self.team.home / "developer-thread.txt").write_text(self.thread)
        self.notice = notify.test_message("TEST-SHERO-1234ABCD")
        self.head = submission(self.notice)
        self.status = "idle"
        self.on_resume = None
        self.calls = []

    def rpc(self, method, params):
        self.assertEqual(params["threadId"], self.thread)
        self.calls.append(method)
        if method == "thread/queue/list":
            self.assertEqual(params["limit"], 1)
            return {"data": [self.head] if self.head else [], "nextCursor": None}
        if method == "thread/resume":
            self.assertEqual(self.status, "notLoaded")
            self.status = "idle"
            if self.on_resume:
                self.on_resume()
        if method in ("thread/read", "thread/resume"):
            return {"thread": {"id": self.thread, "status": {"type": self.status}}}
        if method == "thread/queue/start":
            self.assertEqual(self.status, "idle")
            self.assertEqual(params["queuedSubmissionId"], self.head["id"])
            self.head = None
            self.status = "active"
            return {"turn": {"id": str(uuid4()), "status": "inProgress"}}
        self.fail(f"Unexpected Codex operation {method}")

    def test_active_task_finishes_and_one_poll_starts_original_message_once(self):
        self.status = "active"
        self.assertEqual(notify.recover(self.team, self.rpc), "busy")
        self.assertNotIn("thread/queue/start", self.calls)
        self.status = "idle"
        self.assertEqual(notify.recover(self.team, self.rpc), "started")
        self.assertEqual(notify.recover(self.team, self.rpc), "empty")
        self.assertEqual(self.calls.count("thread/queue/start"), 1)
        self.assertNotIn("thread/resume", self.calls)

    def test_desktop_writer_defers_wake_until_a_later_poll(self):
        self.status = "notLoaded"
        self.on_resume = Mock(side_effect=notify.WriterBusy())
        self.assertEqual(notify.recover(self.team, self.rpc), "busy")
        self.on_resume.assert_called_once()
        self.assertNotIn("thread/queue/start", self.calls)
        self.status = "notLoaded"
        self.on_resume = None
        self.assertEqual(notify.recover(self.team, self.rpc), "started")
        self.assertEqual(self.calls.count("thread/resume"), 2)
        self.assertEqual(self.calls.count("thread/queue/start"), 1)

    def test_resume_can_consume_the_notice_or_expose_another_head(self):
        original = self.head
        edited = dict(original, input=[{"type": "text", "text": "Edited in place"}])
        for replacement in (None, submission(self.notice), edited):
            with self.subTest(replacement=replacement):
                self.status = "notLoaded"
                self.head = original
                self.on_resume = lambda item=replacement: setattr(self, "head", item)
                self.assertEqual(notify.recover(self.team, self.rpc), "drained")
                self.assertNotIn("thread/queue/start", self.calls)
                self.assertIs(self.head, replacement)

    def test_resume_that_already_started_work_does_not_force_a_second_turn(self):
        self.status = "notLoaded"
        self.on_resume = lambda: setattr(self, "status", "active")
        self.assertEqual(notify.recover(self.team, self.rpc), "busy")
        self.assertNotIn("thread/queue/start", self.calls)

    def test_empty_or_unrelated_queue_never_wakes_a_thread(self):
        self.status = "notLoaded"
        self.head = None
        self.assertEqual(notify.recover(self.team, self.rpc), "empty")
        fake = notify.message(dict(id=1, kind="Roadmap item", author="Melis", target=None))
        extra = submission(self.notice)
        extra["input"].append({"type": "text", "text": "Other task"})
        for entry in (submission("Other task"), submission(self.notice + " Extra"), extra, submission(fake)):
            with self.subTest(entry=entry):
                self.head = entry
                self.assertEqual(notify.recover(self.team, self.rpc), "unrelated")
        self.assertEqual(set(self.calls), {"thread/queue/list"})

    def test_durable_approval_recovers_after_restart_even_if_publication_overtook_it(self):
        self.team.add("Melis", dict(kind="Roadmap item", title="Fixture only",
                                    description="Temporary offline example.", target=""), set(), True)
        with self.team.connect(True) as db:
            db.execute("INSERT INTO reviews VALUES(1,'GPT-Astra','gpt-6.3-astra','approved','fixture',1)")
        sender = Mock(return_value=True)
        with self.assertLogs(level="WARNING"):
            self.assertTrue(self.team.notify_one(sender))
        record = sender.call_args.args[0]
        self.assertIsNone(record["target"])
        with self.team.connect(True) as db:
            db.execute("INSERT INTO publications(proposal,target,published) VALUES(1,'roadmap:TEAM-001',2)")
        restarted = Team(self.team.home)
        self.status = "notLoaded"
        self.head = submission(notify.message(dict(record, author="Sirin")))
        self.assertEqual(notify.recover(restarted, self.rpc), "unrelated")
        self.head = submission(notify.message(record))
        self.assertEqual(notify.recover(restarted, self.rpc), "started")
        self.assertFalse(restarted.notify_one(sender))
        sender.assert_called_once()
        self.assertEqual(self.calls.count("thread/queue/start"), 1)
