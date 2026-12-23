"""Fictional CAP-254 handover. Separate in-memory SQLite databases only.

Each step is serialized. The coordinator models a current, surviving authority,
not a real consensus system. No Shero imports, credentials or external I/O.
"""

from collections import Counter
from contextlib import closing
from itertools import combinations
import json
import sqlite3


# Fictional, already authorized requests. The last field is outstanding work
# in this exercise. R-254 resumes from four independent simulated confirmations.
FIRST = ("A", 3, "request-a", "R-254", "voice")
NEXT = ("E", 1, "request-e", "R-cut", "voice photos verification reflection notifications")
FIELDS = "slot,subject,generation,request,receipt,remaining"
SCHEMA = """slot INTEGER PRIMARY KEY, subject TEXT, generation INTEGER,
            request TEXT UNIQUE, receipt TEXT UNIQUE, remaining TEXT"""
MARKERS = ("session-1", "session-2", "share", "send", "memory", "media")


def check(ok, reason):
    if not ok:
        raise AssertionError(reason)


def read(db, sql, args=()):
    return db.execute(sql, args).fetchall()


class Isolated(Exception):
    pass


def require(ok, reason):
    if not ok:
        raise Isolated(reason)


class Model:
    def __init__(self):
        self.control, self.journal, self.primary, self.candidate = (
            sqlite3.connect(":memory:") for _ in range(4)
        )
        self.control.executescript(
            f"""
            CREATE TABLE authority(epoch, through_slot, revision, route);
            INSERT INTO authority VALUES (1,0,0,'primary');
            CREATE TABLE admissions({SCHEMA}, resolved INTEGER DEFAULT 0, UNIQUE(subject,generation));
        """
        )
        self.journal.execute(f"CREATE TABLE exits({SCHEMA}, UNIQUE(subject,generation))")
        self.primary.executescript(
            """
            CREATE TABLE ordinary(subject, kind, PRIMARY KEY(subject,kind));
            CREATE TABLE applied(slot PRIMARY KEY, subject, generation, request, receipt, remaining);
            CREATE TABLE jobs(receipt, destination, PRIMARY KEY(receipt,destination));
        """
        )
        with self.primary:
            self.primary.executemany(
                "INSERT INTO ordinary VALUES (?,?)",
                [(s, k) for s in ("A", "E", "B") for k in MARKERS],
            )
        self.primary.backup(self.candidate)
        self.current = True
        self.journal_available = True
        self.prepared = None
        self.checked = None

    def close(self):
        for db in (self.control, self.journal, self.primary, self.candidate):
            if db is not None:
                db.close()

    def head(self):
        require(self.current, "current-authority-unavailable")
        return read(self.control, "SELECT * FROM authority")[0]

    def admit(self, request):
        # A single transaction establishes both the new obligation and denial.
        with self.control:
            _, last, _, _ = self.head()
            existing = read(
                self.control, f"SELECT {FIELDS} FROM admissions WHERE request=?", (request[2],)
            )
            if existing:
                require(existing[0][1:] == request, "retry-conflict")
                return existing[0][0]
            self.control.execute(
                f"INSERT INTO admissions({FIELDS}) VALUES (?,?,?,?,?,?)", (last + 1, *request)
            )
            self.control.execute(
                "UPDATE authority SET through_slot=through_slot+1, revision=revision+1"
            )
            return last + 1

    def record(self, slot):
        require(self.journal_available, "journal-unavailable")
        row = read(self.control, f"SELECT {FIELDS},resolved FROM admissions WHERE slot=?", (slot,))[0]
        with self.journal:
            found = read(self.journal, "SELECT * FROM exits WHERE slot=?", (slot,))
            if found:
                require(found == [row[:-1]], "scope-mismatch")
            else:
                # Never manufacture a lost record for an already resolved exit.
                require(not row[-1], "resolved-record-missing")
                self.journal.execute("INSERT INTO exits VALUES (?,?,?,?,?,?)", row[:-1])

    def resolve(self, slot):
        self.head()
        require(self.journal_available, "journal-unavailable")
        with self.control:
            row = read(self.control, f"SELECT {FIELDS} FROM admissions WHERE slot=?", (slot,))
            require(
                row and row == read(self.journal, "SELECT * FROM exits WHERE slot=?", (slot,)),
                "decision-unverified",
            )
            if self.control.execute(
                "UPDATE admissions SET resolved=1 WHERE slot=? AND resolved=0", (slot,)
            ).rowcount:
                self.control.execute("UPDATE authority SET revision=revision+1")
            return row[0][4]

    def confirm(self, request):
        slot = self.admit(request)
        self.record(slot)
        return self.resolve(slot)

    def status(self, request):
        # Assume the privately authorized caller from the earlier exercise.
        self.head()
        found = read(
            self.control,
            "SELECT receipt FROM admissions WHERE request=? AND resolved=1",
            (request[2],),
        )
        return found[0][0] if found else None

    def lose_primary(self):
        with self.control:
            self.control.execute("UPDATE authority SET epoch=epoch+1,route='isolated'")
        self.primary.close()
        self.primary = None

    def proof(self):
        # Neither primary nor candidate is an input. Admission positions are
        # gap-free by construction here, unlike arbitrary database sequences.
        head = self.head()
        require(self.journal_available, "journal-unavailable")
        index = read(self.control, f"SELECT {FIELDS},resolved FROM admissions ORDER BY slot")
        ledger = read(self.journal, "SELECT * FROM exits ORDER BY slot")
        require([r[0] for r in index] == list(range(1, head[1] + 1)), "missing-admission")
        require(all(r[-1] for r in index), "unresolved-admission")
        require([r[:-1] for r in index] == ledger, "decision-set-mismatch")
        return head, ledger

    def apply(self, db, ledger):
        with db:
            for row in ledger:
                _, subject, _, _, receipt, remaining = row
                db.execute("DELETE FROM ordinary WHERE subject=?", (subject,))
                db.execute("INSERT OR IGNORE INTO applied VALUES (?,?,?,?,?,?)", row)
                db.executemany(
                    "INSERT OR IGNORE INTO jobs VALUES (?,?)",
                    [(receipt, dest) for dest in remaining.split()],
                )

    def inspect(self, ledger):
        db = self.candidate
        deleted = {row[1] for row in ledger}
        expected = sorted((s, k) for s in ("A", "E", "B") if s not in deleted for k in MARKERS)
        require(read(db, "SELECT * FROM ordinary ORDER BY 1,2") == expected, "store-mismatch")
        require(read(db, "SELECT * FROM applied ORDER BY slot") == ledger, "applied-mismatch")
        jobs = sorted((row[4], p) for row in ledger for p in row[5].split())
        require(read(db, "SELECT * FROM jobs ORDER BY 1,2") == jobs, "job-mismatch")

    def prepare(self):
        self.checked = self.prepared = None
        head, ledger = self.proof()
        self.apply(self.candidate, ledger)
        self.inspect(ledger)
        self.apply(self.candidate, ledger)
        self.inspect(ledger)
        self.prepared = head

    def verify(self):
        head, ledger = self.proof()
        require(head == self.prepared, "replay-outdated")
        self.inspect(ledger)
        self.checked = head

    def switch(self):
        require(self.checked is not None, "not-checked")
        require(self.current, "current-authority-unavailable")
        require(self.journal_available, "journal-unavailable")
        # Admission and cutover serialize at this same authority. A stale
        # validation cannot win by merely having passed a moment ago.
        with self.control:
            epoch, last, revision, _ = self.checked
            changed = self.control.execute(
                """
                UPDATE authority SET epoch=epoch+1,route='candidate'
                WHERE route='isolated' AND epoch=? AND through_slot=? AND revision=?
            """,
                (epoch, last, revision),
            ).rowcount
            require(changed == 1, "switch-outdated")
            # Synthetic isolated copy has no concurrent writers inside this step.
            # A mismatch rolls back the tentative route before it becomes visible.
            _, ledger = self.proof()
            self.inspect(ledger)

    def access(self, subject, epoch):
        if not self.current:
            return False
        active, _, _, route = self.head()
        if active != epoch or route == "isolated":
            return False
        return not read(self.control, "SELECT 1 FROM admissions WHERE subject=?", (subject,))

    def recover(self):
        self.prepare()
        self.verify()
        self.switch()


def blocked(fn, reason):
    try:
        fn()
    except Isolated as exc:
        check(str(exc) == reason, f"expected {reason}, got {exc}")
        return str(exc)
    raise AssertionError("missed " + reason)


def start(model):
    check(model.confirm(FIRST) == "R-254", "initial receipt")
    model.apply(model.primary, model.proof()[1])


def finish(model):
    check(model.primary is None and model.head()[3] == "candidate", "handover failed")
    ledger = model.proof()[1]
    model.inspect(ledger)
    check(
        len(ledger) == 2 and len(read(model.candidate, "SELECT * FROM jobs")) == 6,
        "incorrect obligations",
    )
    check(model.status(FIRST) == "R-254" and model.status(NEXT) == "R-cut", "wrong receipt")
    epoch = model.head()[0]
    check(model.access("B", epoch) and not model.access("B", 1), "obsolete epoch accepted")
    check(not model.access("A", epoch) and not model.access("E", epoch), "access returned")


def during_switch(order, trace=False):
    with closing(Model()) as m:
        start(m)
        m.lose_primary()
        first_stop = None
        emitted = []

        def note(action):
            if trace:
                epoch, slot, version, route = m.head()
                emitted.append(
                    dict(
                        action=action,
                        epoch=epoch,
                        admitted_through=slot,
                        revision=version,
                        route=route,
                        new_receipt=m.status(NEXT),
                        remaining_new_markers=len(
                            read(m.candidate, "SELECT kind FROM ordinary WHERE subject='E'")
                        ),
                    )
                )

        note("primary discarded")
        for event in order:
            if event == "A":
                check(m.admit(NEXT) == 2, "unexpected admission")
                note("new exit reserved and access denied")
            elif event == "J":
                m.record(2)
                check(m.status(NEXT) is None, "early acknowledgment")
                note("independent decision stored")
            elif event == "C":
                m.resolve(2)  # The first response is lost.
                if m.head()[3] == "candidate":
                    m.apply(m.candidate, m.proof()[1])
                note("witness resolved, reply dropped")
            elif event == "R":
                before = m.proof()
                check(m.status(NEXT) == "R-cut" and m.confirm(NEXT) == "R-cut", "retry changed")
                check(before == m.proof(), "duplicate effect")
                note("status recovered and authorized redelivery deduplicated")
            elif first_stop is None:
                try:
                    {"P": m.prepare, "V": m.verify, "S": m.switch}[event]()
                    note({"P": "replayed twice", "V": "verified", "S": "switched"}[event])
                except Isolated as exc:
                    first_stop = f"{event}/{exc}"
                    check(m.head()[3] == "isolated", "premature switch")
                    note(first_stop)
            current_epoch = m.head()[0]
            check(not m.access("B", 1) and not m.access("A", current_epoch), "stale authority")
            if m.head()[1] == 2:
                check(not m.access("E", current_epoch), "admitted exit exposed")
        if first_stop:
            m.prepare()
            note("replayed through slot 2 twice")
            m.verify()
            note("both exits verified")
            m.switch()
            note("switched after fresh check")
        finish(m)
        observed = dict(
            pending_jobs=read(m.candidate, "SELECT receipt,destination FROM jobs ORDER BY 1,2"),
            ordinary_markers=read(m.candidate, "SELECT subject,count(*) FROM ordinary GROUP BY subject"),
            earlier_writer_allowed=m.access("B", 1),
            closed_accounts_allowed=[key for key in ("A", "E") if m.access(key, m.head()[0])],
        )
        return (
            first_stop or ("switch-first" if order.index("S") < order.index("A") else "exit-first"),
            emitted,
            observed,
        )


def all_orders(reference):
    # Enumerate every merge of the two serialized sequences, preserving
    # admission -> journal -> confirmation -> retry and replay -> verify -> switch.
    results = {}
    for positions in combinations(range(7), 4):
        exit_steps, recovery_steps = iter("AJCR"), iter("PVS")
        order = "".join(next(exit_steps if i in positions else recovery_steps) for i in range(7))
        observed, _, result = during_switch(order)
        check(result == reference, "end states differ")
        a, c, p, v, s = [order.index(letter) for letter in "ACPVS"]
        if c < p:
            expected = "exit-first"
        elif a < p:
            expected = "P/unresolved-admission"
        elif a < v:
            expected = "V/unresolved-admission" if v < c else "V/replay-outdated"
        elif a < s:
            expected = "S/switch-outdated"
        else:
            expected = "switch-first"
        check(observed == expected, f"{order} expected {expected}, got {observed}")
        results[order] = observed
    check(len(results) == 35, "missing interleaving")
    return dict(total=len(results), first_attempt=dict(Counter(results.values())), orders=results)


def loss_points():
    outcomes = []
    for step, point in enumerate(
        ("before-admission", "reserved", "decision-stored", "resolved-reply-lost", "reply-delivered")
    ):
        with closing(Model()) as m:
            start(m)
            if step >= 1:
                m.admit(NEXT)
            if step >= 2:
                m.record(2)
            if step >= 3:
                m.resolve(2)
            if step == 4:
                check(m.status(NEXT) == "R-cut", "missing response")
            m.lose_primary()
            observed = m.status(NEXT)
            check(observed == ("R-cut" if step >= 3 else None), "false success")
            if step in (1, 2):
                blocked(m.prepare, "unresolved-admission")
                check(not m.access("E", 2), "uncertain access")
                # Resume only the independently reserved, authorized intent.
                # An existing durable decision is looked up by its original key.
                m.confirm(NEXT)
            m.recover()
            if step:
                finish(m)
            else:
                check(m.status(NEXT) is None and m.access("E", m.head()[0]), "phantom exit")
            outcomes.append(
                dict(
                    loss=point,
                    receipt_before_resolution=observed,
                    required_resolution=step in (1, 2),
                    receipt_after=m.status(NEXT),
                )
            )
    return outcomes


def damaged_survivors():
    # Changes happen after an initially valid replay and before route activation.
    tests = (
        ("missing-decision", "decision-set-mismatch"),
        ("missing-admission", "missing-admission"),
        ("both-indexes-lost-tail", "missing-admission"),
        ("stale-subject-version", "decision-set-mismatch"),
        ("wrong-cleanup-scope", "decision-set-mismatch"),
        ("unresolved-tail", "unresolved-admission"),
        ("authority-unavailable", "current-authority-unavailable"),
        ("journal-offline", "journal-unavailable"),
        ("prior-writer-epoch", "switch-outdated"),
        ("new-restriction-revision", "switch-outdated"),
        ("late-queued-send", "store-mismatch"),
        ("lost-voice-retry", "job-mismatch"),
    )
    results = {}
    for fault, expected in tests:
        with closing(Model()) as m:
            start(m)
            m.lose_primary()
            m.confirm(NEXT)
            m.prepare()
            m.verify()
            with m.control, m.journal, m.candidate:
                if fault in ("missing-decision", "both-indexes-lost-tail"):
                    m.journal.execute("DELETE FROM exits WHERE slot=2")
                if fault in ("missing-admission", "both-indexes-lost-tail"):
                    m.control.execute("DELETE FROM admissions WHERE slot=2")
                if fault == "stale-subject-version":
                    m.journal.execute("UPDATE exits SET generation=0 WHERE slot=2")
                if fault == "wrong-cleanup-scope":
                    m.journal.execute("UPDATE exits SET remaining='photos' WHERE slot=1")
                if fault == "unresolved-tail":
                    m.control.execute("UPDATE admissions SET resolved=0 WHERE slot=2")
                if fault == "authority-unavailable":
                    m.current = False
                if fault == "journal-offline":
                    m.journal_available = False
                if fault == "prior-writer-epoch":
                    m.control.execute("UPDATE authority SET epoch=epoch+1")
                if fault == "new-restriction-revision":
                    m.control.execute("UPDATE authority SET revision=revision+1")
                if fault == "late-queued-send":
                    m.candidate.execute("INSERT INTO ordinary VALUES ('E','send')")
                if fault == "lost-voice-retry":
                    m.candidate.execute("DELETE FROM jobs WHERE receipt='R-254'")
            results[fault] = blocked(m.switch, expected)
            check(
                read(m.control, "SELECT route FROM authority") == [("isolated",)],
                "failed switch leaked traffic",
            )
            if fault == "missing-decision":
                blocked(lambda: m.record(2), "resolved-record-missing")
    return results


def journal_outage():
    with closing(Model()) as m:
        start(m)
        m.lose_primary()
        m.journal_available = False
        blocked(lambda: m.confirm(NEXT), "journal-unavailable")
        blocked(m.prepare, "journal-unavailable")
        check(m.status(NEXT) is None and not m.access("E", 2), "early success")
        m.journal_available = True
        blocked(m.prepare, "unresolved-admission")
        m.confirm(NEXT)
        m.recover()
        finish(m)
        return {"before_retry": "isolated, no success", "after_retry": m.status(NEXT)}


def retry_controls():
    with closing(Model()) as m:
        start(m)
        m.lose_primary()
        m.current = False
        blocked(lambda: m.admit(NEXT), "current-authority-unavailable")
        check(not m.access("B", 2), "missing authority allowed service")
        m.current = True
        check(m.status(NEXT) is None and m.head()[1] == 1, "false acceptance")
        m.confirm(NEXT)
        conflicting = (NEXT[0], NEXT[1] + 1, *NEXT[2:])
        blocked(lambda: m.confirm(conflicting), "retry-conflict")
        m.recover()
        # Lose the switch reply, then reuse the now-obsolete verification.
        before = m.proof()
        blocked(m.switch, "switch-outdated")
        check(before == m.proof(), "switch retry changed route")
        finish(m)
        return {
            "unavailable_intake": "no success",
            "conflicting_retry": "refused",
            "lost_switch_response": "original route retained",
            "active_epoch": m.head()[0],
        }


def limit_control():
    # Three histories become indistinguishable if the trusted boundary fails.
    # Never promote these comparison copies. The experimenter alone knows
    # whether a second exit happened.
    observations = {}
    for history in ("no-new-exit", "primary-only-success", "shared-rollback"):
        with closing(Model()) as m:
            start(m)
            if history == "primary-only-success":
                m.apply(m.primary, [(2, *NEXT)])
            if history == "shared-rollback":
                m.confirm(NEXT)
                with m.control, m.journal:
                    m.control.execute("DELETE FROM admissions WHERE slot=2")
                    m.journal.execute("DELETE FROM exits WHERE slot=2")
                    m.control.execute("UPDATE authority SET through_slot=1,revision=2")
            m.lose_primary()
            observations[history] = (
                m.proof(),
                read(m.candidate, "SELECT * FROM ordinary ORDER BY 1,2"),
            )
            # Once the trusted source is suspect the only safe response is isolation.
            m.current = False
            blocked(m.recover, "current-authority-unavailable")
    check(
        all(view == observations["no-new-exit"] for view in observations.values()),
        "counterexample did not reproduce",
    )
    return {
        "histories": list(observations),
        "same_surviving_view": True,
        "independence_unproven": "stay isolated",
        "activated": False,
    }


if __name__ == "__main__":
    outcome, timeline, end = during_switch("PVAJCRS", trace=True)
    check(outcome == "S/switch-outdated", "stale switch permitted")
    print(
        json.dumps(
            {
                "scope": "Synthetic in-memory stores, no Shero run, provider operation or approval.",
                "assumptions": "Serialized authority survives primary loss, exclusive intake, independent journal.",
                "trace_order": "PVAJCRS",
                "timeline": timeline,
                "orders": all_orders(end),
                "primary_loss": loss_points(),
                "switch_refusals": damaged_survivors(),
                "outage": journal_outage(),
                "retry_controls": retry_controls(),
                "limit": limit_control(),
                "verified_after_each_order": end,
            },
            indent=2,
        )
    )
