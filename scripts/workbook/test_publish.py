"""Exercise approved publications on a disposable copy of the six-sheet workbook."""

import shutil
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

if __package__:
    from .publish import publish
    from .reader import read_workbook
    from .server import BOOK
else:
    from publish import publish
    from reader import read_workbook
    from server import BOOK


ORDER = "Development order"
MAPPING = "Roadmap-Capability Mapping"
JOURNEYS = "Customer journeys"
FEATURES = "Shero features"
RIVALS = "Rival comparison"
COVERAGE = "Journey coverage"


def record(number, kind, title, author, roadmap=None, journey=None):
    created = 1_700_000_000_000 + number * 1_000
    return dict(
        id=number, author=author, created=created, kind=kind, title=title,
        description=f"Test the proposed workflow for {title}.",
        roadmapId=roadmap, journeyId=journey, reviewer="GPT-Astra",
        reviewed=created + 90_000, decision="approved", model="gpt-6.3-astra",
        reason="The test workflow has an observable outcome.",
    )


class PublishTest(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.home = Path(temp.name) / "private"
        self.home.mkdir(mode=0o700)
        self.path = Path(temp.name) / BOOK.name
        shutil.copyfile(BOOK, self.path)
        self.before = self.sheets()
        # Real receipts from earlier milestones may already occupy low proposal IDs.
        existing = [
            int(value)
            for sheet in self.before.values() if "Proposal ID" in sheet["headers"]
            for row in sheet["rows"] if (value := row[sheet["headers"].index("Proposal ID")])
        ]
        self.roadmap = record(max(existing, default=0) + 1, "Roadmap item",
                              "Test visit reminders", "Sirin")

    def sheets(self):
        return {sheet["name"]: sheet for sheet in read_workbook(self.path.read_bytes())}

    def assert_audit(self, row, proposal):
        self.assertEqual(row["Added by"], proposal["author"])
        self.assertEqual(row["Approved by"], proposal["reviewer"])
        self.assertEqual(int(row["Proposal ID"]), proposal["id"])
        for column, field in (("Added at (UTC)", "created"), ("Approved at (UTC)", "reviewed")):
            # Excel stores UTC dates as fractional days since 1899-12-30.
            expected = 25_569 + proposal[field] / 86_400_000
            self.assertAlmostEqual(float(row[column]), expected, delta=0.5 / 86_400)

    def test_publication_links_all_sheets_and_replay_is_idempotent(self):
        roadmap = self.roadmap
        journey = record(roadmap["id"] + 1, "Customer journey", "Choose a test reminder", "Melis")
        road_target = publish(self.path, self.home, roadmap)
        self.assertRegex(road_target, r"^roadmap:TEAM-\d{3,}$")
        journey_target = publish(self.path, self.home, journey)
        self.assertRegex(journey_target, r"^journeys:J\d{2,}$")
        road_id = road_target.split(":")[1]
        journey_id = journey_target.split(":")[1]

        intermediate = self.sheets()
        for name in (MAPPING, JOURNEYS):
            sheet = intermediate[name]
            row = dict(zip(sheet["headers"], sheet["rows"][-1]))
            self.assertEqual(row["Total"], 0)
            self.assertEqual(row["Progress"], 0)

        capability = record(roadmap["id"] + 2, "Capability", "Schedule a test reminder", "Caglar",
                            road_id, journey_id)
        cap_target = publish(self.path, self.home, capability)
        self.assertRegex(cap_target, r"^features:CAP-\d{3,}$")
        cap_id = cap_target.split(":")[1]
        sheets = self.sheets()
        added = {}
        for name, proposal in ((ORDER, roadmap), (MAPPING, roadmap), (JOURNEYS, journey),
                               (FEATURES, capability), (RIVALS, capability), (COVERAGE, capability)):
            with self.subTest(sheet=name):
                sheet = sheets[name]
                self.assertEqual(len(sheet["rows"]), len(self.before[name]["rows"]) + 1)
                self.assertLessEqual(self.before[name]["links"].items(), sheet["links"].items())
                added[name] = dict(zip(sheet["headers"], sheet["rows"][-1]))
                self.assert_audit(added[name], proposal)

        for name in (ORDER, MAPPING, FEATURES, COVERAGE):
            self.assertEqual(added[name]["Roadmap ID"], road_id)
        for name in (JOURNEYS, COVERAGE):
            self.assertEqual(added[name]["Journey ID"], journey_id)
            self.assertEqual(added[name]["Member goal"], journey["title"])
        for name in (FEATURES, COVERAGE):
            self.assertEqual(added[name]["Capability ID"], cap_id)
        for name in (FEATURES, COVERAGE, RIVALS):
            self.assertEqual(added[name]["Capability"], capability["title"])
        self.assertEqual(added[ORDER]["Roadmap feature"], roadmap["title"])
        self.assertEqual(added[MAPPING]["Roadmap item"], roadmap["title"])
        self.assertIn(capability["title"], added[MAPPING]["Linked capabilities"])
        self.assertEqual(added[FEATURES]["Primary journey"], journey_id)
        self.assertEqual(added[COVERAGE]["Role"], "Primary")
        self.assertEqual(added[COVERAGE]["Status"], added[FEATURES]["Status"])
        for name in (MAPPING, JOURNEYS):
            row = added[name]
            self.assertEqual((row["Total"], row["Not started"], row["Built"], row["Progress"]),
                             (1, 1, 0, 0))
            sheet = sheets[name]
            total = sheet["headers"].index("Total")
            self.assertEqual(sum(r[total] for r in sheet["rows"]), len(sheets[FEATURES]["rows"]))

        saved = self.path.read_bytes()
        modified = self.path.stat().st_mtime_ns
        for proposal, target in ((roadmap, road_target), (journey, journey_target),
                                 (capability, cap_target)):
            self.assertEqual(publish(self.path, self.home, proposal), target)
            self.assertEqual(self.path.stat().st_mtime_ns, modified)
            self.assertEqual(self.path.read_bytes(), saved)

    def test_rejected_proposal_never_reaches_workbook(self):
        original = self.path.read_bytes()
        with self.assertRaises((ValueError, PermissionError)):
            publish(self.path, self.home, dict(self.roadmap, decision="rejected"))
        self.assertEqual(self.path.read_bytes(), original)

    def test_excel_owner_file_defers_publication(self):
        original = self.path.read_bytes()
        self.path.with_name("~$" + self.path.name).touch()
        with self.assertRaises(BlockingIOError):
            publish(self.path, self.home, self.roadmap)
        self.assertEqual(self.path.read_bytes(), original)
