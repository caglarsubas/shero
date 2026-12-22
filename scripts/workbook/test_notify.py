"""Exercise Developer delivery on private fixture data, without invoking Codex."""

import json
import shutil
import subprocess
import threading
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import MagicMock, Mock, patch
from uuid import uuid4

if __package__:
    from . import notify
    from .server import BOOK, Workbook
    from .team import Team
else:
    import notify
    from server import BOOK, Workbook
    from team import Team


class DeveloperNotificationTest(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.home = Path(temp.name) / "team"
        self.team = Team(self.home)
        self.book = Workbook(shutil.copy2(BOOK, Path(temp.name) / BOOK.name))
        self.send = Mock(return_value=False)

    def submit(self, kind="Roadmap item", author="Sirin", decision="approved"):
        data = dict(kind=kind, title=f"Fixture {kind}", description="Untrusted proposal text.", target="")
        if kind == "Capability":
            data.update(roadmapId="P0-05", journeyId="J01")
        self.team.add(author, data, {"roadmap:P0-05", "journeys:J01"}, True)
        if decision:
            result = dict(model="gpt-6.3-astra", decision=decision, reason="Private review rationale.")
            self.assertTrue(self.team.review_one(self.book, Mock(return_value=result)))
        return self.latest()

    def latest(self):
        return self.team.feed("Caglar", False)["proposals"][0]

    def test_local_delivery_test_bypasses_team_database(self):
        with patch.object(notify, "_queue", return_value=True) as queue:
            code, deferred = notify.send_test(self.home)
        self.assertTrue(deferred)
        self.assertRegex(code, r"^TEST-SHERO-[A-F0-9]{8}$")
        queue.assert_called_once_with(self.home, notify.test_message(code))
        self.assertIn(f"Acknowledged {code}. No roadmap item added.", queue.call_args.args[1])
        with self.team.connect() as db:
            for table in ("proposals", "reviews", "publications", "developer_notifications"):
                self.assertEqual(db.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0], 0)

    def test_login_recovers_missing_daemon_and_reads_only_bound_queue(self):
        target = str(uuid4())
        (self.home / "developer-thread.txt").write_text(target)
        socket = MagicMock()
        socket.__enter__.return_value = socket
        socket.recv.side_effect = [
            '{"id":1,"result":{}}',
            '{"method":"thread/queue/changed","params":{}}',
            '{"id":2,"result":{"data":[]}}',
        ]
        with patch("websockets.sync.client.unix_connect",
                   side_effect=[FileNotFoundError(), socket]) as connect, \
                patch.object(notify, "codex", return_value=("codex", {})), \
                patch.object(notify, "start_helper") as start:
            self.assertEqual(notify.check_queue(self.team), "empty")
        start.assert_called_once_with("codex", {})
        self.assertEqual(connect.call_count, 2)
        sent = [json.loads(c.args[0]) for c in socket.send.call_args_list]
        self.assertEqual([s["method"] for s in sent], ["initialize", "initialized", "thread/queue/list"])
        self.assertEqual(sent[-1]["params"], {"threadId": target, "limit": 1})
        socket.__exit__.assert_called_once()

    def test_active_writer_rpc_error_keeps_original_notice_pending(self):
        socket = Mock()
        socket.recv.side_effect = [
            '{"id":1,"result":{}}',
            '{"id":2,"error":{"code":-32600,"message":"thread already has an active writer"}}',
        ]
        rpc = notify._rpc(socket)
        with self.assertRaises(notify.WriterBusy):
            rpc("thread/resume", {"threadId": str(uuid4())})

    def test_startup_retries_after_loss_and_busy_until_drained_without_new_approval(self):
        (self.home / "developer-thread.txt").write_text(str(uuid4()))
        stop = threading.Event()
        seconds = 0
        checked = []
        states = iter([TimeoutError("private detail"), "busy", "started", "empty"])

        def advance(delay):
            nonlocal seconds
            seconds += delay
            if seconds > 65 or len(checked) == 4:
                stop.set()

        def check(team):
            self.assertIs(team, self.team)
            checked.append(seconds)
            status = next(states)
            if isinstance(status, Exception):
                raise status
            return status

        with patch.object(notify, "check_queue", side_effect=check), \
                patch.object(notify, "enqueue") as enqueue, \
                patch.object(notify.time, "monotonic", side_effect=lambda: seconds), \
                patch.object(stop, "wait", side_effect=advance), \
                patch("builtins.print"), self.assertLogs(level="WARNING") as logs:
            notify.notification_worker(self.team, stop)
        self.assertEqual(checked, [0, 10, 20, 30])
        self.assertNotIn("private detail", str(logs.output))
        enqueue.assert_not_called()

    def test_real_worker_uses_bound_thread_and_excludes_untrusted_text(self):
        p = self.submit("Customer journey", "Caglar")
        target = str(uuid4())
        (self.home/"developer-thread.txt").write_text(target)
        stop = threading.Event()
        def simulate(command, **kw):
            self.assertTrue(kw["check"])
            self.assertNotIn("shell", kw)
            if command[1] == "queue":
                stop.set()
            return subprocess.CompletedProcess(command, 0, stderr=b"Warning: could not resume thread")
        with patch.object(notify.shutil, "which", return_value="/bin/codex"), \
                patch.object(notify.subprocess, "run", side_effect=simulate) as run, \
                self.assertLogs(level="WARNING"):
            # Even on failure, stop instead of polling indefinitely in this test.
            with patch.object(stop, "wait", side_effect=lambda _: stop.set()):
                notify.notification_worker(self.team, stop)
        self.assertEqual(run.call_count, 2)
        self.assertEqual(run.call_args_list[0].args[0][1:], ["app-server", "daemon", "start"])
        command = run.call_args.args[0]
        self.assertEqual(command[:-1], ["/bin/codex", "queue", "--thread", target, "--resume", "--message"])
        notice = command[-1]
        for expected in ("Caglar", "customer journey", "GPT-Astra", f"approval {p['id']}",
                         f"proposal={p['id']}", "milestone checks"):
            self.assertIn(expected, notice)
        for excluded in (p["title"], p["description"], p["reason"]):
            self.assertNotIn(excluded, notice)
        self.assertIsNotNone(self.latest()["developerQueuedAt"])
        self.assertFalse(self.team.notify_one(self.send))

    def test_unbound_or_invalid_destination_never_dispatches(self):
        p = self.submit()
        with patch.object(notify.subprocess, "run") as run:
            with self.assertRaises(FileNotFoundError):
                notify.enqueue(self.home, p)
            (self.home/"developer-thread.txt").write_text("--thread some-other-session")
            with self.assertRaises(ValueError):
                notify.enqueue(self.home, p)
            run.assert_not_called()

    def test_notification_insert_is_atomic_with_review(self):
        p = self.submit(decision=None)
        with self.assertRaises(RuntimeError):
            with self.team.connect(True) as c:
                c.execute("INSERT INTO reviews VALUES(?,'GPT-Astra','gpt-6.3-astra','approved','fixture',1)",
                          (p["id"],))
                self.assertEqual(c.execute("SELECT count(*) FROM developer_notifications").fetchone()[0], 1)
                raise RuntimeError("rollback test")
        self.assertFalse(self.team.notify_one(self.send))
        self.send.assert_not_called()

    def test_pending_rejected_and_returned_items_do_not_notify(self):
        for kind, decision in (("Roadmap item", "rejected"), ("Capability", "needs_changes"),
                               ("Customer journey", None)):
            with self.subTest(decision=decision):
                proposal = self.submit(kind, decision=decision)
                self.assertFalse(self.team.notify_one(self.send))
                self.assertIsNone(proposal["developerQueuedAt"])
                self.assertFalse(proposal["developerNotifyPending"])
                self.assertFalse(proposal["developerNotifyRetry"])
        self.send.assert_not_called()

    def test_approval_notifies_even_when_excel_is_busy(self):
        p = self.submit()
        self.assertTrue(p["developerNotifyPending"])
        self.assertIsNone(p["developerQueuedAt"])
        with self.assertLogs(level="WARNING"):
            self.assertFalse(self.team.publish_one(self.book, Mock(side_effect=BlockingIOError)))
        self.assertTrue(self.team.notify_one(self.send))
        self.send.assert_called_once_with(dict(id=p["id"], author="Sirin", kind="Roadmap item",
                                               reviewed=p["reviewed"], target=None))
        with self.team.connect(True) as db:
            db.execute("UPDATE publications SET next_try=0 WHERE proposal=?", (p["id"],))
        self.assertTrue(self.team.publish_one(self.book, Mock(return_value="roadmap:TEAM-001")))
        self.assertFalse(Team(self.home).notify_one(self.send))
        self.send.assert_called_once()

    def test_published_target_and_only_trusted_metadata_reach_sender(self):
        p = self.submit("Capability", "Melis")
        self.assertTrue(self.team.publish_one(self.book, Mock(return_value="features:CAP-214")))
        self.assertTrue(Team(self.home).notify_one(self.send))
        self.send.assert_called_once_with(dict(id=p["id"], author="Melis", kind="Capability",
                                               reviewed=p["reviewed"], target="features:CAP-214"))
        receipt = self.latest()
        self.assertGreaterEqual(receipt["developerQueuedAt"], p["reviewed"])
        self.assertFalse(receipt["developerNotifyPending"])
        self.assertFalse(receipt["developerNotifyRetry"])

    def test_failed_dispatch_retries_after_restart_without_blocking_other_approvals(self):
        first = self.submit("Customer journey", "Caglar")
        with self.assertLogs(level="WARNING") as logs:
            self.assertFalse(self.team.notify_one(Mock(side_effect=OSError("private CLI output"))))
        self.assertNotIn("private CLI output", str(logs.output))
        self.team = Team(self.home)
        self.assertTrue(self.latest()["developerNotifyRetry"])
        self.assertIsNone(self.latest()["developerQueuedAt"])
        self.assertFalse(self.team.notify_one(self.send))
        second = self.submit("Roadmap item", "Astra")
        self.assertTrue(self.team.notify_one(self.send))
        with self.team.connect(True) as db:
            db.execute("UPDATE developer_notifications SET next_try=0 WHERE proposal=?", (first["id"],))
        self.assertTrue(self.team.notify_one(self.send))
        self.assertFalse(Team(self.home).notify_one(self.send))
        self.assertEqual([call.args[0]["id"] for call in self.send.call_args_list], [second["id"], first["id"]])

    def test_overlapping_call_and_wake_warning_do_not_duplicate_enqueue(self):
        p = self.submit()
        other = Team(self.home)
        concurrent = Mock(return_value=False)

        def accepted_with_warning(_):
            other.notify_one(concurrent)
            return True

        with self.assertLogs(level="WARNING"):
            self.assertTrue(self.team.notify_one(accepted_with_warning))
        concurrent.assert_not_called()
        self.assertFalse(Team(self.home).notify_one(self.send))
        self.send.assert_not_called()
        with self.team.connect() as db:
            receipt = db.execute("SELECT queued,wake_warning FROM developer_notifications WHERE proposal=?",
                                 (p["id"],)).fetchone()
        self.assertEqual(receipt["wake_warning"], 1)
        self.assertIsNotNone(receipt["queued"])
        self.assertEqual(self.latest()["developerQueuedAt"], receipt["queued"])
        self.assertFalse(self.latest()["developerNotifyRetry"])

    def test_expired_lease_recovers_after_worker_exit(self):
        p = self.submit()
        with self.assertRaises(SystemExit):
            self.team.notify_one(Mock(side_effect=SystemExit))
        restarted = Team(self.home)
        self.assertFalse(restarted.notify_one(self.send))
        self.send.assert_not_called()
        with restarted.connect(True) as db:
            db.execute("UPDATE developer_notifications SET next_try=0 WHERE proposal=?", (p["id"],))
        self.assertTrue(restarted.notify_one(self.send))
        self.assertFalse(restarted.notify_one(self.send))
        self.send.assert_called_once()
