"""Integration checks for the access boundary, attribution and approval path."""
import json
import secrets
import shutil
import time
import unittest
from tempfile import TemporaryDirectory
from pathlib import Path
from unittest.mock import Mock, patch

if __package__:
    from .server import Workbook, BOOK, respond
    from .team import Team, catalog
else:
    from server import Workbook, BOOK, respond
    from team import Team, catalog

LOCAL = "http://localhost:3211"
REMOTE = "https://team.example.com"
PREVIOUS = "https://shero-tests.trycloudflare.com"
ITEM = dict(title="A specific proposed workflow", kind="Capability", roadmapId="P0-05", journeyId="J01",
            target="", description="Test member can review a channel before sending.")
ROADMAP = dict(title="Another proposed workflow", kind="Roadmap item", target="",
               description="Handle an unavailable chat channel.")
APPROVED = dict(model="gpt-6.3-astra",decision="approved",reason="Clear and testable acceptance criteria.")


class TeamTest(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.team = Team(Path(temp.name) / "state")
        self.book = Workbook(shutil.copy2(BOOK, Path(temp.name) / BOOK.name))
        self.payload = {}
        for name in ("Caglar", "Sirin", "Melis"):
            self.issue_invitation(name, LOCAL if name == "Caglar" else REMOTE)

    def issue_invitation(self, name, origin, reset=False):
        self.team.invite(name, origin, reset=reset)
        code = self.team.card(name).read_text().split("Code\n")[1].splitlines()[0]
        self.payload[name] = dict(name=name, password=secrets.token_urlsafe(), code=code)

    def call(self, path, data=None, *, member=None, status=200, origin=REMOTE, **headers):
        h = {"host": origin.split("//")[1], "origin": origin,"x-forwarded-proto":"https",
             "content-type":"application/json","x-shero":"1"}
        if member:
            h.update({"cookie":member[1],"x-shero-actor":member[0]})
        h.update(headers)
        code,meta,body=respond(self.book,self.team,origin,"GET" if data is None else "POST",
                               path,h,json.dumps(data).encode())
        self.assertEqual(code,status)
        if "Set-Cookie" in meta:
            value = meta["Set-Cookie"]
            self.assertIn("HttpOnly",value)
            self.assertEqual("Secure" in value, origin.startswith("https://"))
            return data.get("name"), value.split(";")[0]
        return json.loads(body) if "application/json" in meta["Content-Type"] else body

    def test_private_access(self):
        self.call("/",status=200)
        self.call("/api/workbook",status=401)
        self.call("/Shero_Capabilities.xlsx",status=401)
        self.call("/api/workbook",status=403,host="localhost:3211")
        self.call("/api/team",status=403,**{"x-forwarded-proto":"http"})
        self.call("/api/activate",self.payload["Caglar"],status=401)
        self.call("/api/activate",self.payload["Sirin"],origin=LOCAL,status=401)
        self.call("/api/activate",self.payload["Sirin"],status=403,**{"x-shero":""})
        self.call("/api/activate",dict(self.payload["Sirin"],name="Astra"),status=401)
        self.call("/api/activate",dict(self.payload["Sirin"],name="Melis"),status=401)
        self.call("/api/activate",self.payload["Caglar"],origin=LOCAL)
        member=self.call("/api/activate",self.payload["Sirin"])
        self.assertFalse(self.team.card("Sirin").exists())
        self.call("/api/activate",self.payload["Sirin"],status=401)
        self.assertEqual(self.call("/Shero_Capabilities.xlsx",member=member),BOOK.read_bytes())
        self.assertEqual(self.call("/api/team",member=member)["user"],"Sirin")
        self.call("/api/logout",{},member=member)
        self.call("/api/workbook",member=member,status=401)
        self.call("/api/login",dict(self.payload["Sirin"],password=secrets.token_urlsafe()),status=401)
        member=self.call("/api/login",self.payload["Sirin"])
        self.team.invite("Sirin",REMOTE,reset=True)
        self.call("/api/workbook",member=member,status=401)

    def test_migration_and_restart_preserve_unused_invitation(self):
        self.issue_invitation("Sirin", PREVIOUS, reset=True)
        original = self.team.card("Sirin").read_text()
        self.assertIn(f"{PREVIOUS}/#activate=", original)
        with self.team.connect() as db:
            deadline = db.execute("SELECT deadline FROM members WHERE name='Sirin'").fetchone()[0]

        start = time.time_ns()
        for days in (1, 2):
            with patch("time.time_ns", return_value=start + days * 86_400 * 10**9):
                self.team = Team(self.team.home)
                self.team.invite("Sirin", REMOTE)
                self.assertEqual(self.team.card("Sirin").read_text(), original.replace(PREVIOUS, REMOTE))
                with self.team.connect() as db:
                    actual = db.execute("SELECT deadline FROM members WHERE name='Sirin'").fetchone()[0]
                self.assertEqual(actual, deadline)
        member = self.call("/api/activate", self.payload["Sirin"])
        self.assertEqual(self.call("/api/team", member=member)["user"], "Sirin")

    def test_migration_preserves_password_and_scopes_sessions_to_each_origin(self):
        self.issue_invitation("Melis", PREVIOUS, reset=True)
        old = self.call("/api/activate", self.payload["Melis"], origin=PREVIOUS)
        self.team.invite("Melis", REMOTE)
        self.assertFalse(self.team.card("Melis").exists())
        self.call("/api/workbook", member=old, status=401)
        self.assertEqual(self.call("/api/team", member=old, origin=PREVIOUS)["user"], "Melis")

        login = dict(name="Melis", password=self.payload["Melis"]["password"])
        current = self.call("/api/login", login)
        self.team = Team(self.team.home)
        self.team.invite("Melis", REMOTE)
        self.assertFalse(self.team.card("Melis").exists())
        self.assertEqual(self.call("/api/team", member=current)["user"], "Melis")
        self.call("/api/workbook", member=current, origin=PREVIOUS, status=401)
        self.call("/api/login", login)

    def test_attribution_and_queue(self):
        member=self.call("/api/activate",self.payload["Melis"])
        self.call("/api/proposals",ITEM,status=401)
        self.call("/api/proposals",dict(ITEM,author="Sirin"),status=400,member=member)
        self.call("/api/proposals",dict(ITEM,status="approved"),status=400,member=member)
        self.call("/api/proposals",dict(ITEM,publishedTarget="features:CAP-214"),status=400,member=member)
        self.call("/api/proposals",dict(ITEM,target="features:missing"),status=400,member=member)
        self.call("/api/proposals",ITEM,status=409,member=member,**{"x-shero-actor":"Astra"})
        self.call("/api/proposals",ITEM,status=201,member=member)
        self.call("/api/reviews",{"id":1,"status":"approved"},status=404,member=member)
        other=self.call("/api/activate",self.payload["Sirin"])
        for target in ("features:CAP-029","proposal:1"):
            self.call("/api/comments",dict(target=target,body="Check this point."),member=other,status=201)
        self.assertEqual(self.call("/api/team")["comments"],[])
        feed=self.call("/api/team",member=member)
        self.assertEqual([c["author"] for c in feed["comments"]],["Sirin","Sirin"])
        self.assertEqual(feed["proposals"][0]["status"],"pending")
        self.assertEqual(feed["proposals"][0]["author"],"Melis")
        def approve(item,context):
            self.assertNotIn("author",item)
            self.assertTrue(context["roadmap"])
            self.assertEqual((item["roadmapId"],item["journeyId"]), ("P0-05","J01"))
            return APPROVED
        self.assertTrue(self.team.review_one(self.book,approve))
        self.assertFalse(self.team.review_one(self.book,approve))
        decision=Team(self.team.home).feed("Sirin",True)["proposals"][0]
        self.assertEqual((decision["author"],decision["reviewer"],decision["status"]),
                         ("Melis","GPT-Astra","approved"))
        self.assertEqual(decision["title"],ITEM["title"])
        self.assertIsNone(decision["publishedAt"])
        writer = Mock(return_value="features:CAP-214")
        self.assertTrue(self.team.publish_one(self.book, writer))
        self.assertFalse(Team(self.team.home).publish_one(self.book, writer))
        writer.assert_called_once()
        book, home, record = writer.call_args.args
        self.assertEqual((book, home), (self.book.path, self.team.home))
        self.assertEqual(record["id"], decision["id"])
        self.assertEqual(record["author"], "Melis")
        self.assertEqual(record["reviewer"], "GPT-Astra")
        self.assertEqual(record["decision"], "approved")
        self.assertEqual(record["created"], decision["created"])
        self.assertEqual(record["reviewed"], decision["reviewed"])
        self.assertEqual((record["roadmapId"], record["journeyId"]), ("P0-05", "J01"))
        published = self.call("/api/team", member=other)["proposals"][0]
        self.assertEqual(published["publishedTarget"], "features:CAP-214")
        self.assertGreaterEqual(published["publishedAt"], decision["reviewed"])
        self.assertIsNone(published["publishError"])

    def test_new_rows_stand_alone_and_require_valid_links_and_distinct_titles(self):
        member = self.call("/api/activate", self.payload["Sirin"])
        for invalid in (dict(ITEM,target="features:CAP-029"), dict(ITEM,journeyId="XXX"),
                        dict(ITEM,roadmapId="YYY"), dict(ROADMAP,roadmapId="P0-05"),
                        dict(ROADMAP,kind="Capability"), dict(ITEM,title="Bad\nTitle"),
                        dict(ITEM,description="Bad XML character:\x08.")):
            with self.subTest(invalid=invalid):
                self.call("/api/proposals",invalid,status=400,member=member)
        _, inventory = catalog(json.loads(self.book.snapshot()[2])["sheets"])
        self.call("/api/proposals",dict(ITEM,title=inventory["capabilities"][0][1].upper()),
                  status=409,member=member)
        self.call("/api/proposals",ITEM,status=201,member=member)
        variant = dict(ITEM,title=" Ａ   SPECIFIC proposed  WORKFLOW ")
        self.call("/api/proposals",variant,status=409,member=member)
        self.assertTrue(self.team.review_one(self.book,lambda *_: APPROVED))
        self.call("/api/proposals",variant,status=409,member=member)
        self.assertEqual(len(self.call("/api/team",member=member)["proposals"]),1)

    def test_only_approved_rows_publish_and_failed_writes_retry_without_new_reviews(self):
        member = self.call("/api/activate", self.payload["Sirin"])
        second = dict(ROADMAP, kind="Customer journey", title="Understand my blocked match")
        for item in (ITEM, ROADMAP, second):
            self.call("/api/proposals", item, member=member, status=201)
        writer = Mock(side_effect=PermissionError("sensitive local path"))
        self.assertFalse(self.team.publish_one(self.book, writer))
        for decision in ("rejected", "needs_changes"):
            self.assertTrue(self.team.review_one(self.book,lambda *_: dict(APPROVED, decision=decision)))
            self.assertFalse(self.team.publish_one(self.book, writer))
        writer.assert_not_called()
        self.assertTrue(self.team.review_one(self.book,lambda *_: APPROVED))
        with self.assertLogs(level="WARNING") as logs:
            self.assertFalse(self.team.publish_one(self.book, writer))
        writer.assert_called_once()
        self.assertNotIn("sensitive", str(logs.output))
        self.assertEqual(writer.call_args.args[2]["kind"], "Customer journey")
        self.team = Team(self.team.home)
        failed = self.call("/api/team",member=member)["proposals"][0]
        self.assertIn("retry", failed["publishError"])
        self.assertNotIn("sensitive", failed["publishError"])
        self.assertEqual(failed["status"], "approved")
        self.assertIsNone(failed["publishedTarget"])
        writer = Mock(return_value="journeys:J16")
        self.assertFalse(self.team.publish_one(self.book, writer))
        with patch("time.time_ns", return_value=time.time_ns()+11*10**9):
            self.assertTrue(self.team.publish_one(self.book, writer))
        writer.assert_called_once()
        self.assertFalse(self.team.review_one(self.book,lambda *_: self.fail("review ran twice")))
        receipt = self.call("/api/team",member=member)["proposals"][0]
        self.assertEqual(receipt["publishedTarget"], "journeys:J16")
        self.assertIsNone(receipt["publishError"])
        self.assertEqual(receipt["reviewed"], failed["reviewed"])
        self.assertEqual(receipt["author"], "Sirin")
        self.call("/api/proposals",ROADMAP,member=member,status=201)  # Revised titles can be reused.

    def test_upgrade_and_crash_recovery_keep_one_author_and_one_publish_lease(self):
        self.team.suggest(self.book, lambda _: ROADMAP)
        self.assertTrue(self.team.review_one(self.book,lambda *_: APPROVED))
        # Simulate a database created before workbook publication was introduced.
        with self.team.connect(True) as c:
            c.execute("DROP TABLE publications")
            c.execute("DROP TABLE capability_links")
        self.team = Team(self.team.home)
        crashed = Mock(side_effect=SystemExit)
        with self.assertRaises(SystemExit):
            self.team.publish_one(self.book, crashed)
        writer = Mock(return_value="roadmap:TEAM-001")
        restarted = Team(self.team.home)
        self.assertFalse(restarted.publish_one(self.book, writer))
        writer.assert_not_called()
        with patch("time.time_ns", return_value=time.time_ns()+121*10**9):
            self.assertTrue(restarted.publish_one(self.book, writer))
        self.assertEqual(writer.call_args, crashed.call_args)
        self.assertEqual(writer.call_args.args[2]["author"], "Astra")
        self.assertFalse(self.team.publish_one(self.book, writer))
        writer.assert_called_once()

    def test_model_authorship_and_failed_review(self):
        self.team.suggest(self.book,lambda context: ITEM)
        with self.assertLogs(level="WARNING"):
            self.assertFalse(self.team.review_one(self.book,lambda *a: {"decision":"approved"}))
        record=self.team.feed("Caglar",False)["proposals"][0]
        self.assertEqual((record["author"],record["status"],record["reviewer"]),("Astra","pending",None))
        self.assertFalse(self.team.review_one(self.book,lambda *a: self.fail("retry too early")))
