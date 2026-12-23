"""Fictional CAP-254 write controls and shared rollback exercise.

Only the previous offline model and in-memory SQLite fixtures are used. The
separate witness is a logical role. Its actual isolation is a release dependency.
"""

from contextlib import closing
import json
import sqlite3

from rehearse_cap_254_cutover import (
    FIRST,
    NEXT,
    Model,
    Isolated,
    blocked,
    check,
    finish,
    read,
    require,
)


class Witness:
    """Minimal immutable fixture events, independent of the restored databases.

    Each binding uses synthetic labels for subject generation, request, receipt
    and initial scope. Nothing in the fixture is a usable proof of identity.
    """

    def __init__(self):
        self.events = ()
        self.fresh = True

    def snapshot(self):
        require(self.fresh, "witness-unverified")
        return self.events

    def register(self, request):
        reservations = [row for kind, row in self.snapshot() if kind == "reserved"]
        for row in reservations:
            if row[3] == request[2] or row[1:3] == request[:2]:
                require(row[1:] == request, "conflicting-intent")
                return row
        row = (len(reservations) + 1, *request)
        self.events += (("reserved", row),)
        return row

    def seal(self, row, ledger):
        events = self.snapshot()
        require(("reserved", row) in events and row in ledger, "unbound-decision")
        if ("committed", row) not in events:
            self.events += (("committed", row),)

    def compare(self, ledger):
        events = self.snapshot()
        reserved = [row for kind, row in events if kind == "reserved"]
        committed = [row for kind, row in events if kind == "committed"]
        require(sorted(committed) == reserved, "open-intent")
        require(len(reserved) == len(ledger), "witness-length")
        require(reserved == ledger, "witness-binding")


class Guarded(Model):
    def __init__(self):
        super().__init__()
        self.witness = Witness()
        self.permit = None
        for db in (self.primary, self.candidate):
            # These toy triggers cover the three changes made by Model.apply.
            # Physical isolation and deployed database grants are untested.
            db.create_function(
                "may_remove", 1, lambda s: int(self.permit is not None and self.permit[1] == s)
            )
            db.create_function("may_record", 6, lambda *row: int(self.permit == row))
            db.create_function(
                "may_queue",
                2,
                lambda r, d: int(
                    self.permit is not None and self.permit[4] == r and d in self.permit[5].split()
                ),
            )
            db.executescript(
                """
                CREATE TEMP TRIGGER protect_removal BEFORE DELETE ON ordinary
                WHEN NOT may_remove(OLD.subject)
                BEGIN SELECT RAISE(ABORT,'record required'); END;
                CREATE TEMP TRIGGER protect_closure BEFORE INSERT ON applied
                WHEN NOT may_record(NEW.slot,NEW.subject,NEW.generation,NEW.request,NEW.receipt,NEW.remaining)
                BEGIN SELECT RAISE(ABORT,'record required'); END;
                CREATE TEMP TRIGGER protect_jobs BEFORE INSERT ON jobs
                WHEN NOT may_queue(NEW.receipt,NEW.destination)
                BEGIN SELECT RAISE(ABORT,'record required'); END;
            """
            )

    def proof(self):
        head, ledger = super().proof()
        self.witness.compare(ledger)
        return head, ledger

    def access(self, subject, epoch):
        try:
            self.proof()
        except Isolated:
            return False
        return super().access(subject, epoch)

    def reserve(self, role, request, confirmed=True):
        require(role == "exit-service", "not-intake")
        if not confirmed:
            return None
        # A resolved record must agree before a retry can do anything.
        # An interrupted reservation is resumed by the separate recovery step.
        self.proof()
        return self.witness.register(request)

    def admit(self, request):
        events = self.witness.snapshot()
        row = next((r for kind, r in events if kind == "reserved" and r[1:] == request), None)
        require(row is not None, "no-reservation")
        if ("committed", row) in events:
            self.proof()
        else:
            prior = read(self.control, "SELECT slot FROM admissions WHERE request=?", (request[2],))
            require(row[0] == (prior[0][0] if prior else self.head()[1] + 1), "wrong-position")
        return super().admit(request)

    def resolve(self, slot):
        # A decision reference alone is never a publishable receipt.
        super().resolve(slot)

    def decide(self, row):
        events = self.witness.snapshot()
        require(("reserved", row) in events, "no-reservation")
        if ("committed", row) in events:
            self.proof()  # Never recreate a rolled-back admission from a retry.
            return
        slot = self.admit(row[1:])
        require(slot == row[0], "wrong-position")
        self.record(slot)
        self.resolve(slot)

    def seal(self, row):
        _, ledger = super().proof()
        self.witness.seal(row, ledger)

    def project(self, role, db, row):
        head, ledger = self.proof()
        require(row in ledger, "unrecorded-exit")
        writer, target = {
            "primary": ("projector", self.primary),
            "candidate": ("projector", self.candidate),
            "isolated": ("recovery", self.candidate),
        }[head[3]]
        require(role == writer and db is target and db is not None, "wrong-writer")
        self.permit = row
        try:
            super().apply(db, [row])
        finally:
            self.permit = None

    def apply(self, db, ledger):
        # Inherited recovery replays verified entries. It cannot create them.
        for row in ledger:
            self.project("recovery", db, row)

    def publish(self, row):
        head, ledger = self.proof()
        require(row in ledger, "unrecorded-exit")
        require(head[3] in {"primary", "candidate"}, "isolated")
        db = self.primary if head[3] == "primary" else self.candidate
        require(
            read(db, "SELECT * FROM applied WHERE slot=?", (row[0],)) == [row], "projection-pending"
        )
        require(not read(db, "SELECT 1 FROM ordinary WHERE subject=?", (row[1],)), "residue")
        jobs = read(db, "SELECT destination FROM jobs WHERE receipt=? ORDER BY 1", (row[4],))
        require([d for d, in jobs] == sorted(row[5].split()), "job-mismatch")
        return row[4]

    def status(self, request):
        # Use the same publication gate after a lost response.
        _, ledger = self.proof()
        for row in ledger:
            if row[3] == request[2]:
                require(row[1:] == request, "conflicting-intent")
                return self.publish(row)
        return None

    def confirm(self, request):
        row = self.reserve("exit-service", request)
        self.decide(row)
        self.seal(row)
        db = self.primary if self.head()[3] == "primary" else self.candidate
        self.project("projector", db, row)
        return self.publish(row)


def seed(m):
    check(m.confirm(FIRST) == "R-254", "baseline failed")
    check(m.access("E", 1), "fixture account inactive")


def local_view(m):
    return (
        read(m.primary, "SELECT * FROM ordinary ORDER BY 1,2"),
        read(m.primary, "SELECT * FROM applied ORDER BY slot"),
        read(m.primary, "SELECT * FROM jobs ORDER BY 1,2"),
    )


def prevention():
    refused = {}
    with closing(Guarded()) as m:
        seed(m)
        starting_slot = m.head()[1]
        starting_jobs = len(local_view(m)[2])
        old = (local_view(m), m.proof(), m.witness.snapshot())
        check(m.reserve("exit-service", NEXT, False) is None, "cancel created intent")
        check(old == (local_view(m), m.proof(), m.witness.snapshot()), "cancel changed records")
        row = (2, *NEXT)
        for role in ("support", "worker", "migration", "recovery"):
            refused[role] = blocked(lambda: m.reserve(role, NEXT), "not-intake")
        refused["unreserved-admission"] = blocked(lambda: m.admit(NEXT), "no-reservation")
        refused["unreserved-decision"] = blocked(lambda: m.decide(row), "no-reservation")
        refused["unrecorded-projection"] = blocked(
            lambda: m.project("projector", m.primary, row), "unrecorded-exit"
        )
        refused["unrecorded-replay"] = blocked(
            lambda: m.project("recovery", m.candidate, row), "unrecorded-exit"
        )
        refused["unrecorded-receipt"] = blocked(lambda: m.publish(row), "unrecorded-exit")
        for name, sql, args in (
            ("primary-only-removal", "DELETE FROM ordinary WHERE subject=?", ("E",)),
            ("primary-only-marker", "INSERT INTO applied VALUES (?,?,?,?,?,?)", row),
            ("primary-only-job", "INSERT INTO jobs VALUES (?,?)", ("R-cut", "voice")),
        ):
            try:
                with m.primary:
                    m.primary.execute(sql, args)
            except sqlite3.IntegrityError as exc:
                check(str(exc) == "record required", "unexpected storage refusal")
                refused[name] = str(exc)
            else:
                raise AssertionError(name)
        check(old == (local_view(m), m.proof(), m.witness.snapshot()), "refusal changed records")
        first = m.confirm(NEXT)
        check(first == "R-cut", "authorized closure failed")
        before = (local_view(m), m.proof(), m.witness.snapshot())
        retry = m.confirm(NEXT)
        check(retry == "R-cut", "retry changed receipt")
        refused["different-scope-retry"] = blocked(
            lambda: m.confirm((*NEXT[:-1], "voice")), "conflicting-intent"
        )
        check(before == (local_view(m), m.proof(), m.witness.snapshot()), "retry changed records")
        check(not m.access("E", 1) and m.access("B", 1), "access mismatch")
        return {
            "refused": refused,
            "confirmation": first,
            "retry": retry,
            "new_positions": m.head()[1] - starting_slot,
            "new_jobs": len(local_view(m)[2]) - starting_jobs,
        }


def interruptions():
    # Each stop starts from a fresh authorized fixture. Only the fictional
    # recovery actor has the original decision evidence for an open intent.
    outcomes = {}
    for step, (name, reason) in enumerate(
        (
            ("reserved", "open-intent"),
            ("admitted", "unresolved-admission"),
            ("journaled", "unresolved-admission"),
            ("resolved", "open-intent"),
            ("committed", "projection-pending"),
            ("applied-reply-lost", None),
        )
    ):
        with closing(Guarded()) as m:
            seed(m)
            row = m.reserve("exit-service", NEXT)
            stages = (
                lambda: m.admit(NEXT),
                lambda: m.record(2),
                lambda: m.resolve(2),
                lambda: m.seal(row),
                lambda: m.project("projector", m.primary, row),
            )
            for action in stages[:step]:
                action()
            if reason:
                before = blocked(lambda: m.status(NEXT), reason)
                check(
                    len(read(m.primary, "SELECT * FROM ordinary WHERE subject='E'")) == 6,
                    "early removal",
                )
            else:
                before = m.status(NEXT)
                check(before == "R-cut", "missing receipt after apply")
            check(not m.access("E", 1), "ordinary access while pending")
            m.lose_primary()
            if step < 4:
                blocked(m.prepare, reason)
                m.decide(row)
                m.seal(row)
            m.recover()
            finish(m)
            recovered = (save_pair(m), m.witness.snapshot())
            retry = m.confirm(NEXT)
            check(
                retry == "R-cut" and recovered == (save_pair(m), m.witness.snapshot()),
                "retry changed the recovered decision",
            )
            finish(m)
            check(len(m.witness.snapshot()) == 4, "duplicate events")
            outcomes[name] = {"before_loss": before, "after_replay": m.status(NEXT), "retry": retry}
    return outcomes


def save_pair(m):
    return (
        m.head()[1:3],
        read(m.control, "SELECT * FROM admissions ORDER BY slot"),
        read(m.journal, "SELECT * FROM exits ORDER BY slot"),
    )


def load_isolated(m, pair):
    # Test harness only. Rewind both histories and their claimed last position.
    # The incident fence was set after loss and stays active across these loads.
    check(m.primary is None and m.head()[3] == "isolated", "unsafe fixture load")
    (tail, revision), admissions, decisions = pair
    with m.control, m.journal:
        m.control.execute("DELETE FROM admissions")
        m.journal.execute("DELETE FROM exits")
        m.control.executemany("INSERT INTO admissions VALUES (?,?,?,?,?,?,?)", admissions)
        m.journal.executemany("INSERT INTO exits VALUES (?,?,?,?,?,?)", decisions)
        m.control.execute(
            "UPDATE authority SET epoch=epoch+1, through_slot=?, revision=?", (tail, revision)
        )


def shared_rollback():
    outcomes = {}
    for fault, value in (
        ("missing-tail", None),
        ("generation", 2),
        ("request", "old-request"),
        ("receipt", "old-ref"),
        ("remaining", "voice"),
        ("witness-behind", None),
    ):
        with closing(Guarded()) as m:
            seed(m)
            old_pair = save_pair(m)
            old_events = m.witness.snapshot()
            check(m.confirm(NEXT) == "R-cut", "second exit not completed")
            archive = save_pair(m)
            m.lose_primary()
            if fault == "missing-tail":
                load_isolated(m, old_pair)
            elif fault == "witness-behind":
                m.witness.events = old_events
            else:
                with m.control, m.journal:
                    m.control.execute(f"UPDATE admissions SET {fault}=? WHERE slot=2", (value,))
                    m.journal.execute(f"UPDATE exits SET {fault}=? WHERE slot=2", (value,))
            # Exactly the old comparison, intentionally missing the witness.
            head, ledger = Model.proof(m)
            reason = "witness-length" if value is None else "witness-binding"
            blocked(m.recover, reason)
            blocked(lambda: m.status(NEXT), reason)
            blocked(lambda: m.reserve("exit-service", NEXT), reason)
            check(m.head()[3] == "isolated" and not m.access("E", head[0]), "account exposed")
            check(not read(m.candidate, "SELECT * FROM applied"), "replay before comparison")
            result = {
                "pair_only": "agreed",
                "pair_rows": len(ledger),
                "witness_commits": len(m.witness.snapshot()) // 2,
                "blocked": reason,
                "route": m.head()[3],
            }
            if fault == "missing-tail":
                # Here only, assume an independently validated, full archive exists.
                # No missing record is inferred from a receipt or the witness.
                load_isolated(m, archive)
                m.recover()
                finish(m)
                result["after_verified_archive"] = {
                    "receipts": [m.status(FIRST), m.status(NEXT)],
                    "pending_jobs": len(read(m.candidate, "SELECT * FROM jobs")),
                    "ordinary_subjects": [
                        s
                        for s, in read(
                            m.candidate, "SELECT DISTINCT subject FROM ordinary ORDER BY 1"
                        )
                    ],
                }
            outcomes[fault] = result
    return outcomes


def late_changes():
    stops = {}
    with closing(Guarded()) as m:
        seed(m)
        before = local_view(m), save_pair(m), m.witness.events
        m.witness.fresh = False
        stops["unverified-at-confirm"] = blocked(lambda: m.confirm(NEXT), "witness-unverified")
        check(before == (local_view(m), save_pair(m), m.witness.events), "unverified write")
        check(not m.access("E", 1), "unsafe ordinary access")
    for case in ("unverified", "new-reservation"):
        with closing(Guarded()) as m:
            seed(m)
            m.lose_primary()
            m.prepare()
            m.verify()
            old_head = m.head()
            if case == "unverified":
                m.witness.fresh = False
                reason = "witness-unverified"
            else:
                row = m.reserve("exit-service", NEXT)
                reason = "open-intent"
            stops[case + "-before-switch"] = blocked(m.switch, reason)
            check(m.head() == old_head and m.head()[3] == "isolated", "unsafe activation")
            if case == "new-reservation":
                m.decide(row)
                m.seal(row)
                m.recover()
                finish(m)
    return stops


def common_loss():
    # Deliberately break the assumption of independently current evidence.
    # The experimenter knows a reply was sent. The recovery actor does not.
    views = {}
    for history in ("no-second-exit", "all-records-rewound"):
        with closing(Guarded()) as m:
            seed(m)
            pair, events = save_pair(m), m.witness.snapshot()
            if history == "all-records-rewound":
                check(m.confirm(NEXT) == "R-cut", "control receipt missing")
            m.lose_primary()
            load_isolated(m, pair)
            m.witness.events = events
            # A falsely trusted witness permits the comparison to pass.
            views[history] = (
                m.proof(),
                m.witness.snapshot(),
                save_pair(m),
                read(m.candidate, "SELECT * FROM ordinary ORDER BY 1,2"),
                read(m.candidate, "SELECT * FROM applied"),
                read(m.candidate, "SELECT * FROM jobs"),
            )
            # An externally supplied trust failure, never inferred from equality.
            m.witness.fresh = False
            blocked(m.recover, "witness-unverified")
            check(m.head()[3] == "isolated", "unproven history promoted")
    check(views["no-second-exit"] == views["all-records-rewound"], "histories distinguishable")
    return {
        "histories": list(views),
        "identical_surviving_views": True,
        "detected_by_comparison": False,
        "when_independence_unknown": "stay isolated",
        "activated": False,
    }


if __name__ == "__main__":
    print(
        json.dumps(
            {
                "scope": "synthetic, serialized, in memory only",
                "prevention": prevention(),
                "interruptions": interruptions(),
                "paired_records": shared_rollback(),
                "freshness_and_switch": late_changes(),
                "blind_control": common_loss(),
            },
            indent=2,
        )
    )
