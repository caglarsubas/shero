"""Check the Developer timeline without calling Codex or changing the live inventory."""
import json
import os
import shutil
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import Mock, patch
from uuid import uuid4

if __package__:
    from . import developer, notify
    from .publish import ORDER, ROADMAP, JOURNEYS, publish
    from .server import BOOK, Workbook
    from .team import Team
else:
    import developer
    import notify
    from publish import ORDER, ROADMAP, JOURNEYS, publish
    from server import BOOK, Workbook
    from team import Team


class DeveloperProgressTest(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        root = Path(folder.name)
        self.team = Team(root / "team")
        self.book = Workbook(shutil.copy2(BOOK, root / BOOK.name))
        self.thread = str(uuid4())
        (self.team.home / "developer-thread.txt").write_text(self.thread)
        bound = patch.dict(os.environ, CODEX_THREAD_ID=self.thread)
        bound.start()
        self.addCleanup(bound.stop)
        self.team.add("Sirin", dict(title="Check in with a friend", kind="Capability", target="",
                      roadmapId="P0-05", journeyId="J01", description="Test a private workflow."),
                      {"roadmap:P0-05", "journeys:J01"}, True)

    def review(self, decision="approved"):
        vote = dict(model="gpt-6.3-astra", decision=decision, reason="A concrete benefit for members.")
        self.assertTrue(self.team.review_one(self.book, Mock(return_value=vote)))

    def send(self):
        sink = Mock(return_value=False)
        self.assertTrue(self.team.notify_one(sink))
        return sink.call_args.args[0]

    def item(self):
        return self.team.feed("Melis", True)["proposals"][0]

    def report(self, **kwargs):
        return developer.report(self.team, self.book.path, 1, **kwargs)

    def turn(self, text, role="userMessage"):
        return dict(id=str(uuid4()), startedAt=self.item()["developerQueuedAt"] // 1000,
                    items=[dict(type=role, content=[dict(type="text", text=text)])])

    def observe(self, *turns):
        reader = Mock(return_value={"data": turns, "nextCursor": None})
        notify.observe_receipts(self.team, reader)
        return reader

    def test_queue_acceptance_or_disappearance_does_not_prove_receipt(self):
        self.review()
        self.assertEqual(self.item()["developerStatus"], "Pending")
        record = self.send()
        self.assertEqual(self.report()["developerStatus"], "Queued")
        self.observe()
        notice = notify.message(record)
        self.assertIn("approval 1 --ack", notice)
        self.assertIn("approval 1 --evaluate", notice)
        self.assertIn("approval 1 --rank", notice)
        self.observe(self.turn(notice, "agentMessage"), self.turn(notice + " modified"),
                     self.turn(notify.test_message("TEST-SHERO-AAAAAAAA")),
                     self.turn(notify.message(dict(record, id=11))))
        self.assertIsNone(self.item()["developerReceivedAt"])
        self.assertEqual(self.item()["developerStatus"], "Queued")
        self.assertIsNone(self.item()["developerAcknowledgedAt"])

    def test_catch_up_and_replay_preserve_first_receipt_and_do_not_leak_thread_data(self):
        self.review()
        record = self.send()
        self.assertTrue(self.team.publish_one(self.book, Mock(return_value="features:CAP-999")))
        original = self.turn(notify.message(record, legacy=True))
        reader = Mock(side_effect=[{"data": [self.turn("Other task")], "nextCursor": "older"},
                                   {"data": [original], "nextCursor": None}])
        notify.observe_receipts(self.team, reader)
        self.assertEqual(reader.call_count, 2)
        self.assertEqual(reader.call_args.args[1]["threadId"], self.thread)
        self.assertEqual(reader.call_args.args[1]["cursor"], "older")
        first = self.item()
        self.assertEqual(first["developerStatus"], "Received")
        self.assertGreaterEqual(first["developerReceivedAt"], first["developerQueuedAt"])
        self.assertIsNone(first["developerAcknowledgedAt"])
        self.assertNotIn(original["id"], json.dumps(first))
        self.assertNotIn(self.thread, json.dumps(first))
        self.team = Team(self.team.home)
        self.observe(original).assert_not_called()
        self.assertEqual(self.item(), first)
        self.assertEqual(self.team.feed(None, False)["proposals"], [])

    def test_unapproved_and_wrong_thread_cannot_record_progress(self):
        self.assertIsNone(self.item()["developerStatus"])
        with self.assertRaises(ValueError):
            self.report(ack=True)
        self.review("rejected")
        with self.assertRaises(ValueError):
            self.report(ack=True)
        self.assertIsNone(self.item()["developerStatus"])
        self.observe().assert_not_called()

    def test_milestone_acknowledgment_and_safeguards(self):
        self.review()
        with patch.dict(os.environ, CODEX_THREAD_ID=str(uuid4())):
            with self.assertRaises(PermissionError):
                self.report(ack=True)
            self.assertIsNone(self.report()["developerReceivedAt"])
        with self.assertRaises(ValueError):
            self.report(evaluate="Too early")
        first = self.report(ack=True)
        self.assertEqual(first["developerStatus"], "Acknowledged")
        self.assertEqual(first["developerReceivedAt"], first["developerAcknowledgedAt"])
        self.assertIsNone(first["developerQueuedAt"])
        with self.assertRaises(ValueError):
            self.report(rank=["P0-05"])
        with self.assertRaises(ValueError):
            self.report(evaluate="  ")
        self.report(evaluate="Prioritize permission checks.")
        with self.assertRaisesRegex(ValueError, "publisher"):
            self.report(rank=["P0-05"])
        with self.assertRaises(ValueError):
            self.report(evaluate="Changed summary")
        self.assertEqual(self.item()["developerStatus"], "Evaluated")

    def test_published_capability_uses_saved_rank_only_after_developer_confirmation(self):
        self.review()
        record = self.send()
        self.observe(self.turn(notify.message(record)))
        self.assertEqual(self.item()["developerStatus"], "Received")
        self.assertEqual(self.report(ack=True)["developerStatus"], "Acknowledged")
        self.assertTrue(self.team.publish_one(self.book, publish))
        summary = "Plan the consent check before sharing."
        self.report(evaluate=summary)
        self.assertEqual(self.item()["developerStatus"], "Evaluated")
        self.assertIsNone(self.item()["developerRank"])
        with self.assertRaises(ValueError):
            self.report(rank=["FG-03"])
        before = self.book.path.read_bytes()
        result = self.report(rank=["P0-05"])
        self.assertEqual(result["developerStatus"], "Ranked")
        self.assertRegex(result["developerRank"], r"^#[1-9]\d* · P0-05$")
        self.assertEqual(result["developerEvaluation"], summary)
        stages = ["Queued", "Received", "Acknowledged", "Evaluated", "Ranked"]
        times = [result[f"developer{s}At"] for s in stages]
        self.assertEqual(sorted(times), times)
        self.report(ack=True)
        self.report(evaluate=summary)
        self.assertEqual(self.report(rank=["P0-05"]), result)
        self.assertEqual(self.book.path.read_bytes(), before)
        self.assertFalse(self.team.notify_one(Mock()))

    def test_provisional_rank_invalid_mapping_and_journey_priorities(self):
        def sheet(headers, *rows):
            return dict(headers=headers, rows=rows)
        audit = ["Proposal ID", "Added by", "Approved by"]
        item = dict(kind="Roadmap item", publishedTarget="roadmap:TEAM-001", id=1, author="Sirin")
        sheets = {
            ROADMAP: sheet(["Roadmap ID", *audit], ["TEAM-001", 1, "Sirin", "GPT-Astra"]),
            ORDER: sheet(["Roadmap ID", "Dev. rank", "Rank rationale or open question"],
                         ["P0-05", 1, "Prerequisite"], ["TEAM-001", 2,
                          "Added at the end pending development prioritization."]),
            JOURNEYS: sheet(["Journey ID", *audit], ["J16", 2, "Melis", "GPT-Astra"]),
        }
        with self.assertRaisesRegex(ValueError, "rationale"):
            developer.priority(sheets, item, ["TEAM-001"])
        sheets[ORDER]["rows"][1][2] = "Requires the consent flow."
        self.assertEqual(developer.priority(sheets, item, ["TEAM-001"]), "#2 · TEAM-001")
        journey = dict(kind="Customer journey", publishedTarget="journeys:J16", id=2, author="Melis")
        self.assertEqual(developer.priority(sheets, journey, ["TEAM-001", "P0-05"]),
                         "#1 · P0-05, #2 · TEAM-001")
        with self.assertRaises(ValueError):
            developer.priority(sheets, journey, ["MISSING"])
        with self.assertRaises(ValueError):
            developer.priority(sheets, dict(journey, author="Sirin"), ["TEAM-001"])
