"""Offline coordination checks in a disposable checkout with no external calls."""

from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]


class SessionBoardTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.base = Path(tmp.name)
        (self.base / "scripts").mkdir()
        for name in ["AGENTS.md", "scripts/session_board.py"]:
            shutil.copyfile(ROOT / name, self.base / name)

    def cli(self, *args, valid=True):
        proc = subprocess.run(
            [sys.executable, "scripts/session_board.py", *args],
            cwd=self.base,
            capture_output=True,
            text=True,
        )
        self.assertEqual(proc.returncode == 0, valid, proc.stderr)
        return proc.stdout.strip()

    def test_only_changes(self):
        self.cli("update", "ux", "First review", "Next check")
        self.assertIn("First review", self.cli("brief", "developer", "--peek"))
        self.assertIn("First review", self.cli("brief", "developer"))
        self.assertEqual("No changes.", self.cli("brief", "developer"))
        self.assertIn("First review", self.cli("brief", "growth"))
        self.cli("update", "ux", "First review", "Next check")
        self.assertEqual("No changes.", self.cli("brief", "developer"))

    def test_role_changes_are_seen_once_per_reader(self):
        for role in ("ux", "growth"):
            self.assertIn("Relationship Science", self.cli("brief", role))
        directory = self.base / "AGENTS.md"
        directory.write_text(
            directory.read_text().replace(
                "Review relationship research", "Review updated evidence"
            )
        )
        preview = self.cli("brief", "ux", "--peek")
        self.assertIn("Review updated evidence", preview)
        self.assertNotIn("Algorithm", preview)
        self.assertEqual(preview, self.cli("brief", "ux"))
        self.assertEqual("No changes.", self.cli("brief", "ux"))
        self.assertEqual(preview, self.cli("brief", "growth"))

    def test_route(self):
        self.cli("request", "MIC-FOLD", "ai", "Check sample")
        self.assertIn(
            "Already recorded",
            self.cli("request", "fold-mic", "ux", "CHECK sample!", "--urgent"),
        )
        self.assertIn("URGENT MIC-FOLD #1", self.cli("brief", "manager"))
        self.cli("request", "MIC-FOLD", "ux", "Check wording")
        self.cli("request", "MIC-FOLD", "ux", "Later question")
        self.cli("route", "MIC-FOLD", "ai", "2", "developer", "Check both", valid=False)
        self.cli("route", "MIC-FOLD", "manager", "2", "developer", "Check both")
        self.assertIn("Later question", self.cli("inbox"))
        self.assertNotIn("Check wording", self.cli("inbox"))
        self.assertNotIn("MIC-FOLD", self.cli("brief", "brand"))
        self.assertEqual(1, self.cli("brief", "developer").count("TO YOU"))
        self.assertEqual("No changes.", self.cli("brief", "developer"))
        self.cli("route", "MIC-FOLD", "manager", "2", "developer", "Again", valid=False)
        self.cli("close", "MIC-FOLD", "manager", "Done", valid=False)
        self.cli("route", "MIC-FOLD", "manager", "3", "-", "Already addressed")
        self.cli("close", "MIC-FOLD", "ux", "Done", valid=False)
        self.cli("close", "MIC-FOLD", "developer", "Verified")
        self.assertIn("resolved", self.cli("brief", "ux"))
        self.assertEqual("No pending requests.", self.cli("inbox"))

    def test_concurrent_requests(self):
        with ThreadPoolExecutor(max_workers=8) as pool:
            list(
                pool.map(
                    lambda i: self.cli("request", "SYNC", "ux", f"Check {i}"), range(16)
                )
            )
        queue = json.loads(self.cli("history", "SYNC"))["requests"]
        self.assertEqual(set(range(1, 17)), {r["id"] for r in queue})
        self.assertEqual({f"Check {i}" for i in range(16)}, {r["note"] for r in queue})
        self.cli("route", "SYNC", "manager", "16", "ai", "One batch")
        self.assertEqual(1, self.cli("brief", "ai").count("TO YOU"))
        self.assertEqual("No changes.", self.cli("brief", "ai"))


if __name__ == "__main__":
    unittest.main()
