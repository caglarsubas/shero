"""Store team submissions, GPT-Astra decisions and workbook publication receipts."""
import hashlib
import hmac
import json
import logging
import os
import re
import secrets
import sqlite3
import time
import unicodedata
from contextlib import contextmanager
from pathlib import Path

HOME = Path.home() / "Library/Application Support/Shero Workbook"
LOCAL = ("Caglar",)
REMOTE = ("Sirin", "Melis")
KINDS = ("Roadmap item", "Capability", "Customer journey")
INVENTORY = dict(zip(KINDS, ("roadmap", "capabilities", "journeys")))
DAY = 86_400_000
ROUNDS = 750_000
SCHEMA = """
CREATE TABLE IF NOT EXISTS members(
  name TEXT PRIMARY KEY CHECK(name IN ('Caglar','Melis','Sirin')),
  invite BLOB, deadline INTEGER, salt BLOB, password BLOB
);
CREATE TABLE IF NOT EXISTS sessions(
  token BLOB PRIMARY KEY, name TEXT NOT NULL REFERENCES members,
  scope TEXT NOT NULL, expires INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS attempts(name TEXT, created INTEGER);
CREATE TABLE IF NOT EXISTS proposals(
  id INTEGER PRIMARY KEY, author TEXT NOT NULL CHECK(author IN ('Caglar','Sirin','Melis','Astra')),
  kind TEXT NOT NULL, target TEXT NOT NULL, title TEXT NOT NULL,
  description TEXT NOT NULL, created INTEGER NOT NULL,
  next_try INTEGER NOT NULL DEFAULT 0, attempts INTEGER NOT NULL DEFAULT 0,
  claim TEXT
);
CREATE TABLE IF NOT EXISTS reviews(
  proposal INTEGER PRIMARY KEY REFERENCES proposals,
  reviewer TEXT NOT NULL CHECK(reviewer='GPT-Astra'),
  model TEXT NOT NULL CHECK(model='gpt-6.3-astra'),
  decision TEXT NOT NULL CHECK(decision IN ('approved','needs_changes','rejected')),
  reason TEXT NOT NULL, reviewed INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS capability_links(
  proposal INTEGER PRIMARY KEY REFERENCES proposals,
  roadmap_id TEXT NOT NULL, journey_id TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS publications(
  proposal INTEGER PRIMARY KEY REFERENCES reviews,
  next_try INTEGER NOT NULL DEFAULT 0, attempts INTEGER NOT NULL DEFAULT 0,
  claim TEXT, error TEXT, target TEXT, published INTEGER,
  CHECK ((published IS NULL) = (target IS NULL))
);
CREATE TABLE IF NOT EXISTS developer_notifications(
  proposal INTEGER PRIMARY KEY REFERENCES reviews(proposal),
  next_try INTEGER NOT NULL DEFAULT 0, attempts INTEGER NOT NULL DEFAULT 0,
  claim TEXT, queued INTEGER, wake_warning INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS developer_progress(
  proposal INTEGER PRIMARY KEY REFERENCES reviews(proposal),
  received INTEGER NOT NULL, receipt_turn TEXT,
  acknowledged INTEGER, evaluated INTEGER, evaluation TEXT, ranked INTEGER, priority TEXT,
  CHECK (acknowledged IS NULL OR acknowledged >= received),
  CHECK ((evaluated IS NULL) = (evaluation IS NULL)),
  CHECK (evaluated IS NULL OR (acknowledged IS NOT NULL AND evaluated >= acknowledged)),
  CHECK ((ranked IS NULL) = (priority IS NULL)),
  CHECK (ranked IS NULL OR (evaluated IS NOT NULL AND ranked >= evaluated))
);
CREATE TRIGGER IF NOT EXISTS notify_developer_on_approval
AFTER INSERT ON reviews
WHEN NEW.decision='approved' AND NEW.reviewer='GPT-Astra' AND NEW.model='gpt-6.3-astra'
BEGIN
  INSERT INTO developer_notifications(proposal) VALUES (NEW.proposal);
END;
CREATE TABLE IF NOT EXISTS comments(
  id INTEGER PRIMARY KEY, target TEXT NOT NULL, author TEXT NOT NULL REFERENCES members,
  body TEXT NOT NULL, created INTEGER NOT NULL
);
"""
PROPOSALS = """SELECT p.id,p.author,p.kind,p.title,p.description,p.target,p.created,
  l.roadmap_id roadmapId,l.journey_id journeyId,
  coalesce(r.decision,'pending') status,r.reviewer,r.reviewed,r.reason,r.model,
  w.target publishedTarget,w.published publishedAt,w.error publishError,
  n.queued developerQueuedAt,
  d.received developerReceivedAt,d.acknowledged developerAcknowledgedAt,
  d.evaluated developerEvaluatedAt,d.evaluation developerEvaluation,
  d.ranked developerRankedAt,d.priority developerRank,
  CASE WHEN r.decision='approved' THEN CASE
    WHEN d.ranked IS NOT NULL THEN 'Ranked'
    WHEN d.evaluated IS NOT NULL THEN 'Evaluated'
    WHEN d.acknowledged IS NOT NULL THEN 'Acknowledged'
    WHEN d.received IS NOT NULL THEN 'Received'
    WHEN n.queued IS NOT NULL THEN 'Queued'
    WHEN n.attempts>0 THEN 'Retrying' ELSE 'Pending' END END developerStatus,
  (n.proposal IS NOT NULL AND n.queued IS NULL) developerNotifyPending,
  (n.queued IS NULL AND coalesce(n.attempts,0)>0) developerNotifyRetry
  FROM proposals p LEFT JOIN reviews r ON r.proposal=p.id
  LEFT JOIN capability_links l ON l.proposal=p.id
  LEFT JOIN publications w ON w.proposal=p.id
  LEFT JOIN developer_progress d ON d.proposal=p.id
  LEFT JOIN developer_notifications n ON n.proposal=p.id"""


class Problem(Exception):
    def __init__(self, status, message):
        self.status = status
        super().__init__(message)


def now():
    return time.time_ns() // 1_000_000


def digest(token):
    return hashlib.sha256(token.encode()).digest()


def derive(password, salt):
    return hashlib.pbkdf2_hmac("sha256", password.encode(), salt, ROUNDS)


def title_key(title):
    return " ".join(unicodedata.normalize("NFKC", title).casefold().split())


def field(data, key, low, high):
    value = data.get(key)
    if isinstance(value, str):
        value = value.strip()
        if low <= len(value) <= high and not re.search(
                r"[\x00-\x08\x0b\x0c\x0e-\x1f\ud800-\udfff\ufffe\uffff]", value):
            return value
    raise Problem(400, f"Check the {key} field ({low}–{high} characters).")


def write_private(path, text):
    temp = path.with_suffix("." + secrets.token_hex(8))
    with os.fdopen(os.open(temp, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w") as f:
        f.write(text)
    temp.replace(path)


def catalog(sheets):
    """Resolve targets by stable keys. The reviewer only needs names and IDs."""
    tabs = {s["name"]: [dict(zip(s["headers"], row)) for row in s["rows"]] for s in sheets}
    roadmap = [[r["Roadmap ID"], r["Roadmap feature"]] for r in tabs["Development order"]]
    caps = [[r["Capability ID"], r["Capability"]] for r in tabs["Shero features"]]
    journeys = [[r["Journey ID"], r["Member goal"]] for r in tabs["Customer journeys"]]
    targets = {f"{t}:{rid}" for t in ("roadmap", "order") for rid, _ in roadmap}
    targets.update(f"{t}:{cid}" for t in ("features", "rivals") for cid, _ in caps)
    targets.update(f"journeys:{jid}" for jid, _ in journeys)
    owners = {r["Capability ID"]: r["Primary journey"] for r in tabs["Shero features"]}
    for row in tabs["Journey coverage"]:
        cid = row["Capability ID"]
        jid = owners.get(cid) if row["Role"] == "Primary" else row["Journey ID"]
        targets.add(f"coverage:{jid}.{cid}")
    return targets, dict(roadmap=roadmap, capabilities=caps, journeys=journeys)


class Team:
    def __init__(self, home=HOME):
        self.home = Path(home)
        self.home.mkdir(mode=0o700, parents=True, exist_ok=True)
        self.home.chmod(0o700)
        self.db = self.home / "team.sqlite3"
        with self.connect() as conn:
            conn.executescript(SCHEMA)
        self.db.chmod(0o600)

    @contextmanager
    def connect(self, write=False):
        conn = sqlite3.connect(self.db, timeout=5)
        conn.execute("PRAGMA foreign_keys=ON")
        conn.row_factory = sqlite3.Row
        try:
            with conn:
                if write:
                    conn.execute("BEGIN IMMEDIATE")
                yield conn
        finally:
            conn.close()

    def card(self, name):
        return self.home / f"{name} - private invitation.txt"

    def invite(self, name, origin, reset=False):
        if name not in (*LOCAL, *REMOTE):
            raise ValueError("Unknown member")
        with self.connect(True) as c:
            user = c.execute("SELECT * FROM members WHERE name=?", (name,)).fetchone()
            if user and user["password"] and not reset:
                return
            if user and not reset and user["deadline"] > now() and self.card(name).exists():
                code = self.card(name).read_text().split("Code\n")[1].splitlines()[0]
                if not hmac.compare_digest(user["invite"], digest(code)):
                    raise ValueError("Invalid invitation file")
                deadline = user["deadline"]
            else:
                code = secrets.token_urlsafe(32)
                deadline = now() + 7 * DAY
                c.execute("DELETE FROM sessions WHERE name=?", (name,))
                c.execute("""INSERT INTO members(name,invite,deadline) VALUES(?,?,?)
                  ON CONFLICT(name) DO UPDATE SET invite=excluded.invite,
                  deadline=excluded.deadline,password=NULL,salt=NULL""", (name, digest(code), deadline))
            expires = time.strftime("%d %b %Y, %H:%M %Z", time.localtime(deadline / 1000))
            write_private(self.card(name),
                f"Shero • Private invitation for {name}\n\nOpen this link and set your own password.\n"
                f"{origin}/#activate={code}&name={name}\n\n"
                f"If needed, open {origin}/ and choose Activate account.\n\n"
                f"Code\n{code}\n\nSingle use. Expires {expires}. Keep this invitation private.\n")

    def session(self, token, scope):
        if not token or len(token) > 128:
            return None
        with self.connect() as c:
            row = c.execute("SELECT name FROM sessions WHERE token=? AND scope=? AND expires>?",
                            (digest(token), scope, now())).fetchone()
            return row["name"] if row else None

    def sign_in(self, data, scope, shared, activate):
        name = data.get("name")
        deny = Problem(401, "Check your account, password or activation code.")
        if name not in (REMOTE if shared else LOCAL):
            raise deny
        password = data.get("password")
        if not isinstance(password, str) or len(password.strip()) < 12 or len(password) > 128:
            raise Problem(400, "Choose a password of 12–128 characters.") if activate else deny
        with self.connect(True) as c:
            since = now() - 5 * 60_000
            c.execute("DELETE FROM attempts WHERE created<?", (since,))
            if c.execute("SELECT count(*) FROM attempts WHERE name=?", (name,)).fetchone()[0] >= 10:
                raise Problem(429, "Please wait five minutes before trying again.")
            c.execute("INSERT INTO attempts VALUES(?,?)", (name, now()))
            row = c.execute("SELECT * FROM members WHERE name=?", (name,)).fetchone()
        if not row:
            raise deny
        if activate:
            code = field(data, "code", 1, 128)
            if not row["invite"] or row["deadline"] <= now() or not hmac.compare_digest(digest(code), row["invite"]):
                raise deny
            salt = secrets.token_bytes(24)
            hashed = derive(password, salt)
        else:
            hashed = derive(password, row["salt"] or secrets.token_bytes(24))
            if not row["password"] or not hmac.compare_digest(hashed, row["password"]):
                raise deny

        token = secrets.token_urlsafe(32)
        ttl = 24 * 3600 * (1 if shared else 14)
        with self.connect(True) as c:
            if activate:
                changed = c.execute("""UPDATE members SET password=?,salt=?,invite=NULL,deadline=NULL
                    WHERE name=? AND invite=? AND deadline>? AND password IS NULL""",
                    (hashed, salt, name, row["invite"], now())).rowcount
                if not changed:
                    raise deny
                self.card(name).unlink(missing_ok=True)
            elif not c.execute("SELECT 1 FROM members WHERE name=? AND password=?", (name, hashed)).fetchone():
                raise deny
            c.execute("DELETE FROM attempts WHERE name=?", (name,))
            c.execute("DELETE FROM sessions WHERE expires<=?", (now(),))
            c.execute("INSERT INTO sessions VALUES(?,?,?,?)", (digest(token), name, scope, now()+ttl*1000))
        return token, ttl

    def logout(self, token, scope):
        with self.connect(True) as c:
            c.execute("DELETE FROM sessions WHERE token=? AND scope=?", (digest(token), scope))

    def feed(self, user, shared):
        result = dict(user=user, required=shared, proposals=[], comments=[])
        if user:
            with self.connect() as c:
                c.execute("BEGIN")
                result.update(proposals=[dict(r) for r in c.execute(PROPOSALS + " ORDER BY p.id DESC")],
                              comments=[dict(r) for r in c.execute("SELECT * FROM comments ORDER BY id")])
                for proposal in result["proposals"]:
                    for flag in ("developerNotifyPending", "developerNotifyRetry"):
                        proposal[flag] = bool(proposal[flag])
            url = self.home / "team-url.txt"
            if not shared and user == "Caglar" and url.exists():
                result["shareUrl"] = url.read_text().strip()
        return result

    def add(self, user, data, targets, proposal, inventory=None):
        fields = {"title","description","target","kind"} if proposal else {"target","body"}
        capability = proposal and data.get("kind") == "Capability"
        if capability:
            if not {"roadmapId", "journeyId"} <= data.keys():
                raise Problem(400, "Choose a roadmap item and primary journey. Refresh if the fields are missing.")
            fields.update(("roadmapId", "journeyId"))
        if set(data) != fields:
            raise Problem(400, "Unexpected fields.")
        target = field(data, "target", 0 if proposal else 1, 160)
        if proposal and target:
            raise Problem(400, "Use Add row in a tab to submit a new item.")
        if capability:
            roadmap = field(data, "roadmapId", 1, 120)
            journey = field(data, "journeyId", 1, 120)
            if f"roadmap:{roadmap}" not in targets or f"journeys:{journey}" not in targets:
                raise Problem(400, "Choose a current roadmap item and primary journey.")
        with self.connect(True) as c:
            if target and target not in targets:
                if not (re.fullmatch(r"proposal:[1-9][0-9]{0,12}", target) and
                        c.execute("SELECT id FROM proposals WHERE id=?", (target.split(":")[1],)).fetchone()):
                    raise Problem(400, "Choose an existing item.")
            if proposal:
                kind = data["kind"]
                if kind not in KINDS:
                    raise Problem(400, "Choose a valid item type.")
                recent = c.execute("SELECT count(*) FROM proposals WHERE author=? AND created>?",
                                   (user, now()-DAY)).fetchone()[0]
                if recent >= 30:
                    raise Problem(429, "Daily review capacity reached. Please try later.")
                title, detail = field(data, "title", 4, 140), field(data, "description", 10, 3000)
                if len(title.splitlines()) != 1:
                    raise Problem(400, "Use a single line for the title.")
                key = title_key(title)
                if inventory and any(title_key(name) == key for _, name in inventory[INVENTORY[kind]]):
                    raise Problem(409, "This title is already in the workbook. Choose a distinct title.")
                # Check and insert under the same writer lock so simultaneous
                # submissions and double clicks cannot queue duplicate titles.
                names = c.execute("""SELECT p.title FROM proposals p LEFT JOIN reviews r ON r.proposal=p.id
                    WHERE p.kind=? AND (r.decision IS NULL OR r.decision='approved')""", (kind,))
                if any(title_key(r["title"]) == key for r in names):
                    raise Problem(409, "This title is already pending or approved in the team backlog.")
                insert = c.execute("""INSERT INTO proposals(author,kind,target,title,description,created)
                  VALUES(?,?,?,?,?,?)""", (user, kind, target, title, detail, now()))
                if capability:
                    c.execute("INSERT INTO capability_links VALUES(?,?,?)", (insert.lastrowid, roadmap, journey))
            else:
                body = field(data, "body", 1, 2000)
                if c.execute("SELECT count(*) FROM comments WHERE author=? AND created>?",
                             (user, now()-60_000)).fetchone()[0] >= 30:
                    raise Problem(429, "Please wait a minute before commenting again.")
                c.execute("INSERT INTO comments(target,author,body,created) VALUES(?,?,?,?)",
                          (target, user, body, now()))

    def suggest(self, book, generate):
        # This operator-only job accepts no text or identity from a browser.
        targets, context = catalog(json.loads(book.snapshot()[2])["sheets"])
        idea = generate(context)
        self.add("Astra", {**idea, "target": ""}, targets, True, context)

    def review_one(self, book, evaluate):
        # Lease one immutable submission. No DB transaction stays open during inference.
        claim = secrets.token_hex(16)
        with self.connect(True) as c:
            row = c.execute("""SELECT p.id,p.kind,p.title,p.description,p.target,p.attempts,
                 l.roadmap_id roadmapId,l.journey_id journeyId
               FROM proposals p LEFT JOIN capability_links l ON l.proposal=p.id
               WHERE p.next_try<=? AND p.id NOT IN (SELECT proposal FROM reviews) ORDER BY p.id LIMIT 1""",
               (now(),)).fetchone()
            if not row:
                return False
            c.execute("UPDATE proposals SET claim=?,next_try=? WHERE id=?",
                      (claim, now()+360_000, row["id"]))
        proposal = dict(row)
        attempts = proposal.pop("attempts")
        try:
            _, context = catalog(json.loads(book.snapshot()[2])["sheets"])
            result = evaluate(proposal, context)
            reason = field(result, "reason", 10, 3000)
            if result["model"] != "gpt-6.3-astra" or result["decision"] not in (
                "approved", "needs_changes", "rejected"
            ):
                raise ValueError("Expected a GPT-Astra decision")
            with self.connect(True) as c:
                c.execute("""INSERT INTO reviews(proposal,reviewer,model,decision,reason,reviewed)
                  SELECT id,'GPT-Astra',?,?,?,? FROM proposals WHERE id=? AND claim=?""",
                  (result["model"],result["decision"],reason,now(),row["id"],claim))
            return True
        except Exception as exc:
            # Never log prompts, credentials, stdout or private comments.
            logging.warning("Astra review %d pending (%s)", row["id"], type(exc).__name__)
            with self.connect(True) as c:
                wait = min(60_000 * 2 ** min(attempts, 6), 3600_000)
                c.execute("""UPDATE proposals SET next_try=?,attempts=attempts+1,claim=NULL
                  WHERE id=? AND claim=?""", (now()+wait, row["id"], claim))
            return False

    def notify_one(self, send):
        """Lease one committed approval without holding a database lock during delivery."""
        claim = secrets.token_hex(16)
        with self.connect(True) as c:
            row = c.execute("""SELECT p.id,p.author,p.kind,r.reviewed,w.target,n.attempts
                FROM developer_notifications n JOIN reviews r ON r.proposal=n.proposal
                JOIN proposals p ON p.id=n.proposal LEFT JOIN publications w ON w.proposal=n.proposal
                WHERE n.queued IS NULL AND n.next_try<=? AND r.decision='approved'
                  AND r.reviewer='GPT-Astra' AND r.model='gpt-6.3-astra'
                ORDER BY r.reviewed,p.id LIMIT 1""", (now(),)).fetchone()
            if not row:
                return False
            c.execute("UPDATE developer_notifications SET claim=?,next_try=? WHERE proposal=?",
                      (claim, now()+120_000, row["id"]))
        record = dict(row)
        attempts = record.pop("attempts")
        try:
            warning = send(record)
        except Exception as exc:
            # Neither command arguments nor CLI output belong in logs.
            logging.warning("Developer notification #%d pending (%s)", row["id"], type(exc).__name__)
            wait = min(10_000 * 2 ** min(attempts, 5), 300_000)
            with self.connect(True) as c:
                c.execute("""UPDATE developer_notifications SET attempts=attempts+1,next_try=?,claim=NULL
                    WHERE proposal=? AND claim=?""", (now()+wait, row["id"], claim))
            return False
        # The CLI can report that resuming failed even though the queue accepted
        # the message. Never resend a successful enqueue on account of that warning.
        with self.connect(True) as c:
            c.execute("""UPDATE developer_notifications SET queued=?,wake_warning=?,claim=NULL,next_try=0
                WHERE proposal=? AND claim=?""", (now(), int(bool(warning)), row["id"], claim))
        if warning:
            logging.warning("Approval #%d queued for Developer. Automatic wake check pending.", row["id"])
        return True

    def publish_one(self, book, publish):
        """Each approved review is durable work until its workbook receipt is saved."""
        claim = secrets.token_hex(16)
        with self.connect(True) as c:
            row = c.execute("""SELECT p.id,p.author,p.kind,p.title,p.description,p.created,
                     l.roadmap_id roadmapId,l.journey_id journeyId,
                     r.reviewer,r.model,r.reviewed,r.decision,r.reason,coalesce(w.attempts,0) attempts
                   FROM proposals p JOIN reviews r ON r.proposal=p.id
                   LEFT JOIN capability_links l ON l.proposal=p.id
                   LEFT JOIN publications w ON w.proposal=p.id
                   WHERE r.reviewer='GPT-Astra' AND r.model='gpt-6.3-astra' AND r.decision='approved'
                     AND w.published IS NULL AND coalesce(w.next_try,0)<=?
                   ORDER BY r.reviewed,p.id LIMIT 1""", (now(),)).fetchone()
            if not row:
                return False
            c.execute("""INSERT INTO publications(proposal,claim,next_try) VALUES(?,?,?)
                ON CONFLICT(proposal) DO UPDATE SET claim=excluded.claim,next_try=excluded.next_try""",
                (row["id"], claim, now()+120_000))

        record = dict(row)
        attempts = record.pop("attempts")
        try:
            # The writer uses the immutable proposal ID to recover if the process
            # stopped between replacing the workbook and recording this receipt.
            target = publish(book.path, self.home, record)
            if not isinstance(target, str) or not re.fullmatch(r"(roadmap|features|journeys):[^:]+", target):
                raise ValueError("Invalid workbook receipt")
        except Exception as exc:
            logging.warning("Workbook publication %d pending (%s)", row["id"], type(exc).__name__)
            message = "Could not update the workbook. Retrying automatically."
            if isinstance(exc, (BlockingIOError, PermissionError)):
                message = "Workbook busy. Save and close Excel to allow the automatic retry."
            wait = min(10_000 * 2 ** min(attempts, 5), 300_000)
            with self.connect(True) as c:
                c.execute("""UPDATE publications SET claim=NULL,error=?,attempts=attempts+1,next_try=?
                    WHERE proposal=? AND claim=?""", (message, now()+wait, row["id"], claim))
            return False
        with self.connect(True) as c:
            c.execute("""UPDATE publications SET published=?,target=?,claim=NULL,error=NULL,next_try=0
                WHERE proposal=? AND claim=?""", (now(), target, row["id"], claim))
        return True
