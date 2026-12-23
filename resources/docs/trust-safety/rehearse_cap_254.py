"""Fictional CAP-254 exercise. Only disposable in-memory SQLite connections.

No Shero imports, credentials, service calls, files as databases or real content.
The journal mirror, private status proof and disposal witnesses are assumptions.
"""

from itertools import permutations
import json
import sqlite3


PROCESSORS = ("voice", "photos", "verification", "reflection", "notifications")
EXITS = {"R-254": "A", "R-prior": "C"}
REF = "R-254"
START = "D0 09:00"
DUE = {"old": "D1 09:00", "mid": "D2 09:00"}
MARKERS = (
    "session-1 session-2 recovery share matching chat queued-in queued-out "
    "lease reminder booking export profile grant-reply grant-clarify "
    "observation reflection audio photo thumbnail"
).split()
UNRELATED = [("B", "profile"), ("D", "own-venue")]
HOLDER = object()  # An abstract permission, never an authentication implementation.


def check(condition, reason):
    if not condition:
        raise AssertionError(reason)


def copy_db(source):
    target = sqlite3.connect(":memory:")
    source.backup(target)
    return target


def fixtures():
    db = sqlite3.connect(":memory:")
    db.executescript(
        """
        CREATE TABLE ordinary(owner, kind, PRIMARY KEY(owner, kind));
        CREATE TABLE evidence(item PRIMARY KEY, state);
        INSERT INTO evidence VALUES ('selected', 'held');
        CREATE TABLE journal(seq INTEGER PRIMARY KEY, ref, event, instant, UNIQUE(ref, event));
        CREATE TABLE jobs(ref, destination, job UNIQUE, done, PRIMARY KEY(ref, destination));
    """
    )
    with db:
        db.executemany(
            "INSERT INTO ordinary VALUES (?,?)",
            [("A", k) for k in MARKERS] + [("C", "session")] + UNRELATED,
        )
    return db


def rows(db, query, params=()):
    return db.execute(query, params).fetchall()


def state(db):
    return tuple(
        rows(db, f"SELECT * FROM {t} ORDER BY 1,2")
        for t in ("ordinary", "evidence", "journal", "jobs")
    )


def apply(db, ref, event, instant):
    db.execute(
        "INSERT OR IGNORE INTO journal(ref,event,instant) VALUES(?,?,?)", (ref, event, instant)
    )
    if event == "closed":
        # Always sweep stale children, even if a restored exit already exists.
        db.execute("DELETE FROM ordinary WHERE owner=?", (EXITS[ref],))
        db.executemany(
            "INSERT OR IGNORE INTO jobs VALUES (?,?,?,0)",
            [(ref, p, f"{ref}/{p}/1") for p in PROCESSORS],
        )
    elif event.startswith("erased/"):
        db.execute(
            "UPDATE jobs SET done=1 WHERE ref=? AND destination=?", (ref, event.split("/")[1])
        )
    elif event == "released":
        db.execute("UPDATE evidence SET state='released' WHERE item='selected'")
    elif event == "purged":
        check(not rows(db, "SELECT * FROM evidence WHERE state='held'"), "premature purge")
        db.execute("DELETE FROM evidence WHERE state='released'")


def acknowledge(db, job, outcome, instant):
    # Only the exact outstanding job with a verified fictional result may advance.
    match = rows(db, "SELECT destination FROM jobs WHERE ref=? AND job=? AND done=0", (REF, job))
    if outcome != "verified" or not match:
        return False
    with db:
        apply(db, REF, "erased/" + match[0][0], instant)
    return True


def events(db):
    return dict(rows(db, "SELECT event,instant FROM journal WHERE ref=?", (REF,)))


def remaining(db):
    return dict(rows(db, "SELECT destination,job FROM jobs WHERE ref=? AND done=0", (REF,)))


def holds(db):
    record = rows(db, "SELECT state FROM evidence")
    return record[0][0] if record else "purged"


def pending(db):
    facts = events(db)
    missing = []
    if rows(db, "SELECT * FROM ordinary WHERE owner='A'") or facts.get("closed") != START:
        missing.append("local")
    if "restore-checked" not in facts:
        missing.append("restore")
    for p in PROCESSORS:
        if "erased/" + p not in facts or not rows(
            db, "SELECT job FROM jobs WHERE ref=? AND destination=? AND done=1", (REF, p)
        ):
            missing.append(p)
    if "purged" not in facts or holds(db) != "purged":
        missing.append("hold")
    missing.extend(b for b in DUE if "disposed/" + b not in facts)
    return missing


def reconcile(db, instant):
    if not pending(db):
        with db:
            apply(db, REF, "final", instant)


def status(db, proof):
    if proof is not HOLDER:
        return None
    facts = events(db)
    if "closed" not in facts:
        return None
    return {
        "receipt": REF,
        "requested": facts["closed"],
        "state": "complete" if "final" in facts else "closed, cleanup pending",
        "processors_verified": len(PROCESSORS) - len(remaining(db)),
        "active_restricted_copy": holds(db),
        "responsible_team": None if holds(db) == "purged" else "fictional safety lead",
        "review_or_purge_target": None if holds(db) == "purged" else "D0 10:05",
        "pending_processors": sorted(remaining(db)),
        "backup_deadlines": [due for b, due in DUE.items() if "disposed/" + b not in facts],
        "completed": facts.get("final"),
    }


def replay(db, journal):
    with db:
        for _, ref, event, instant in journal:
            apply(db, ref, event, instant)


def recover(source, mirror, witness, fault=None):
    """Return a checked test copy only after two replays. Reject incomplete input."""
    if not mirror or mirror != witness:
        return None
    db = copy_db(source)
    replay(db, mirror)
    first = state(db)
    replay(db, mirror)
    check(state(db) == first, "second replay changed state")
    if fault == "stale-write":
        with db:
            db.execute("INSERT INTO ordinary VALUES ('A','observation')")
    expected_hold = "purged" if any(e[2] == "purged" for e in mirror) else "held"
    if any(e[2] == "released" for e in mirror) and expected_hold != "purged":
        expected_hold = "released"
    expected_jobs = sorted(
        (
            ref,
            p,
            f"{ref}/{p}/1",
            int(any(r == ref and e == "erased/" + p for _, r, e, _ in mirror)),
        )
        for ref in EXITS
        for p in PROCESSORS
    )
    local, _, actual, jobs = state(db)
    if (
        local != UNRELATED
        or actual != witness
        or jobs != expected_jobs
        or holds(db) != expected_hold
    ):
        db.close()
        return None
    return db


def restore_after_loss(db, source, filtered, probes):
    # The exercise gives the checker a perfect copy of the expected events.
    # A real independent completeness witness through cutover is still needed.
    witness = rows(db, "SELECT * FROM journal ORDER BY seq")
    mirror = list(witness)
    db.close()
    for label, candidate in (
        ("empty", []),
        ("reconciled-only", filtered),
        ("truncated", mirror[:-1]),
        ("wrong-request", [(s, "other" if r == REF else r, e, t) for s, r, e, t in mirror]),
    ):
        check(recover(source, candidate, witness) is None, label)
        probes.append(label)
    check(recover(source, mirror, witness, "stale-write") is None, "stale child")
    probes.append("post-replay-residue")
    checked = recover(source, mirror, witness)
    check(checked is not None, "valid mirror refused")
    return checked


def omitted_exit_control(source, filtered):
    # Deliberately exclude the pending exit and inspect a disposable copy in
    # isolation. This models an incomplete input, not Shero's restore code.
    control = copy_db(source)
    try:
        replay(control, filtered)
        replay(control, filtered)
        stale = sorted(k for owner, k in state(control)[0] if owner == "A")
        view = status(control, HOLDER)
        return {
            "ordinary_markers": stale,
            "session_count": sum(k.startswith("session-") for k in stale),
            "active_restricted_copy": holds(control),
            "receipt_in_copy": view and view["receipt"],
            "processor_count_in_copy": view and view["processors_verified"],
        }
    finally:
        control.close()


def confirm(db, confirmed, lose_reply=False):
    if not confirmed:
        return None
    with db:
        apply(db, REF, "closed", START)
    return None if lose_reply else status(db, HOLDER)


def seed_exit(offline):
    db = fixtures()
    copies = {"old": copy_db(db)}
    with db:
        apply(db, "R-prior", "closed", "D0 08:59")
        for p in PROCESSORS:
            apply(db, "R-prior", "erased/" + p, "D0 08:59")
    before = state(db)
    confirm(db, False)
    check(state(db) == before, "cancel wrote data")
    apply(db, REF, "closed", START)
    db.rollback()
    check(state(db) == before, "partial exit survived rollback")
    check(confirm(db, True, lose_reply=True) is None, "reply delivered")
    check(state(db)[0] == UNRELATED and len(remaining(db)) == 5, "partial commit")
    committed = state(db)
    check(status(db, None) is None and status(db, REF) is None, "reference authorized")
    check(status(db, object()) is None, "wrong proof authorized")
    receipt = status(db, HOLDER)
    check(receipt == status(db, HOLDER) and receipt["requested"] == START, "lost receipt")
    check(state(db) == committed, "retry wrote data")
    # Model redelivery of the already-authorized command inside the worker.
    # The former member sessions cannot resubmit through the status-only view.
    with db:
        apply(db, REF, "closed", START)
    check(state(db) == committed, "duplicate request changed state")
    for p, job in remaining(db).items():
        verified = acknowledge(db, job, "offline" if p == offline else "verified", "D0 09:02")
        check(verified == (p != offline), "unexpected processor result")
    job = f"{REF}/{offline}/1"
    check(remaining(db) == {offline: job}, "missing retry")
    copies["mid"] = copy_db(db)
    return db, copies, receipt, job


def complete_step(db, copies, proof, job, instant):
    if proof == "processor":
        acknowledge(db, job, "verified", instant)
    elif proof == "purge":
        with db:
            apply(db, REF, "purged", instant)
    else:
        # A disposal witness exists only after the fixture copy was closed.
        if proof in copies:
            copies.pop(proof).close()
            with db:
                apply(db, REF, "disposed/" + proof, instant)
    reconcile(db, instant)


def exercise():
    db, copies, receipt, job = seed_exit("voice")
    timeline = [{"at": "D0 09:01", "event": "lost reply recovered", **receipt}]
    probes = []
    restores = []

    def record(instant, label, expected):
        reconcile(db, instant)
        view = status(db, HOLDER)
        check(view["receipt"] == REF and view["requested"] == START, "receipt changed")
        check(view["backup_deadlines"] == [DUE[k] for k in copies], "wrong backup dates")
        check(set(pending(db)) == set(expected), label)
        check(bool(view["completed"]) == (not expected), "incorrect final state")
        check(state(db)[0] == UNRELATED, "ordinary data changed")
        check(remaining(db) == ({"voice": job} if "voice" in expected else {}), "job drift")
        timeline.append({"at": instant, "event": label, **view})

    def restored(name):
        # Model the existing drill's reconciled-only selection, separately from
        # the proposed all-committed journal. The prior exit has all five proofs.
        filtered = rows(
            db,
            """SELECT * FROM journal WHERE ref IN
            (SELECT ref FROM jobs GROUP BY ref HAVING SUM(done)=5) ORDER BY seq""",
        )
        check({e[1] for e in filtered} == {"R-prior"}, "incorrect control")
        source = copies[name]
        if name == "mid":
            # An already closed marker with an overlooked derived row.
            with source:
                source.execute("INSERT INTO ordinary VALUES ('A','observation')")
        previous = state(db)
        before = rows(source, "SELECT kind FROM ordinary WHERE owner='A'")
        omitted = omitted_exit_control(source, filtered)
        if name == "old":
            check(omitted["ordinary_markers"] == sorted(MARKERS), "old control changed")
            check(omitted["receipt_in_copy"] is None, "unexpected receipt")
        else:
            check(omitted["ordinary_markers"] == ["observation"], "mid control changed")
            check(
                omitted["receipt_in_copy"] == REF
                and omitted["processor_count_in_copy"] == 4
                and omitted["active_restricted_copy"] == "held",
                "incorrect stale view",
            )
        result = restore_after_loss(db, source, filtered, probes)
        check(state(result) == previous, "recovery changed committed state")
        check(remaining(result) == {"voice": job}, "retry replaced during recovery")
        check(status(result, HOLDER)["receipt"] == REF, "receipt changed during recovery")
        restores.append(
            {
                "copy": name,
                "replays": 2,
                "stale_A_markers": len(before),
                "original_request_and_outstanding_job_preserved": True,
                "A_markers_after": sum(owner == "A" for owner, _ in state(result)[0]),
                "unrelated_markers_after": len(state(result)[0]),
                "hold_before": holds(source),
                "hold_after": holds(result),
                "negative_control_excluding_pending_exit": omitted,
                "isolated_inputs_rejected": probes[-5:],
            }
        )
        with result:
            apply(result, REF, "restore-checked", "D0 09:05" if name == "old" else "D0 10:06")
        return result

    record("D0 09:02", "voice offline", ["voice", "hold", "old", "mid", "restore"])
    db = restored("old")
    open_items = ["voice", "hold", "old", "mid"]
    record("D0 09:05", "restored pre-exit copy", open_items)
    before = state(db)
    for key, result in (
        ("R-254/photos/1", "verified"),
        ("R-prior/voice/1", "verified"),
        ("R-254/voice/0", "verified"),
        (job, "accepted"),
        (job, "offline"),
    ):
        check(not acknowledge(db, key, result, "D0 09:06"), "invalid credit")
    for kind in (
        "queued-in",
        "queued-out",
        "lease",
        "reminder",
        "booking",
        "grant-clarify",
        "grant-reply",
        "observation",
        "audio",
        "photo",
    ):
        check(
            not rows(db, "SELECT 1 FROM ordinary WHERE owner='A' AND kind=?", (kind,)),
            "stale callback still eligible",
        )
    check(state(db) == before, "ignored event changed data")
    record("D0 09:06", "duplicates and nonfinal replies ignored", open_items)
    with db:
        apply(db, REF, "released", "D0 10:00")
    record("D0 10:00", "hold released", open_items)
    apply(db, REF, "purged", "D0 10:01")
    db.rollback()
    check(holds(db) == "released", "purge failure lost evidence")
    record("D0 10:01", "purge rolled back", open_items)
    complete_step(db, copies, "purge", job, "D0 10:05")
    record("D0 10:05", "restricted active copy purged", ["voice", "old", "mid"])
    db = restored("mid")
    record("D0 10:06", "restored mid-cleanup copy", ["voice", "old", "mid"])
    record("D1 09:00", "old backup due but present", ["voice", "old", "mid"])
    complete_step(db, copies, "old", job, "D1 09:15")
    record("D1 09:15", "old backup disposed", ["voice", "mid"])
    record("D2 09:00", "mid backup due but present", ["voice", "mid"])
    complete_step(db, copies, "mid", job, "D2 09:10")
    record("D2 09:10", "mid backup disposed", ["voice"])
    check(not acknowledge(db, job, "accepted", "D2 09:20"), "acceptance cleared job")
    record("D2 09:20", "voice accepted retry", ["voice"])
    complete_step(db, copies, "processor", job, "D2 09:25")
    record("D2 09:25", "voice deletion verified", [])
    final = state(db)
    complete_step(db, copies, "processor", job, "D2 09:26")
    record("D2 09:26", "duplicate and status reload", [])
    check(state(db) == final and events(db)["final"] == "D2 09:25", "duplicate completion")
    check(
        len(rows(db, "SELECT * FROM journal WHERE ref=? AND event='final'", (REF,))) == 1,
        "incorrect final count",
    )
    db.close()
    return {"timeline": timeline, "restores": restores}


def order_checks():
    # These are alternate runs. Both backup deadlines have elapsed in each.
    count = withheld = 0
    for offline in PROCESSORS:
        for order in permutations(("processor", "purge", "old", "mid")):
            db, copies, _, job = seed_exit(offline)
            mirror = state(db)[2]
            db.close()
            db = recover(copies["old"], mirror, list(mirror))
            check(db is not None, "order recovery failed")
            with db:
                apply(db, REF, "restore-checked", "D0 09:05")
                apply(db, REF, "released", "D0 10:00")
            for i, proof in enumerate(order, 1):
                instant = f"D2 10:0{i}"
                complete_step(db, copies, proof, job, instant)
                check(("final" in events(db)) == (i == 4), "premature or missed completion")
                withheld += int(i < 4)
            check(not copies and not remaining(db) and holds(db) == "purged", "residue")
            check(state(db)[0] == UNRELATED, "unrelated record loss")
            db.close()
            count += 1
    return {
        "runs": count,
        "nonfinal_prefixes": withheld,
        "offline_destinations": list(PROCESSORS),
        "orders_per_destination": 24,
    }


if __name__ == "__main__":
    print(
        json.dumps(
            {
                "scope": "Synthetic, in-memory SQLite only. No Shero run or sign-off.",
                "clock": "Illustrative DC day offsets. No approved retention or service deadlines.",
                **exercise(),
                "alternative_orders": order_checks(),
            },
            indent=2,
        )
    )
