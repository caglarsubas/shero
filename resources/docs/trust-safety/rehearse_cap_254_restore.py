"""Exercise the proposed restore checks against local, fictional CAP-254 fixtures.

Only the previous rehearsal and its synthetic JSON are inputs. No Shero imports,
real identities, network requests, service credentials or on-disk databases.
"""

from dataclasses import dataclass, replace
import json
from pathlib import Path

import rehearse_cap_254 as sim


# Proposed independent sources. These small fixture declarations are separate
# from the recovered journal. Their durability and independence are assumptions.
EXITS = {
    "R-prior": ("C", 2, 1, "D0 08:59"),
    "R-254": ("A", 3, 7, "D0 09:00"),
}
DESTINATIONS = {"voice", "photos", "reflection", "verification", "notifications"}
SCOPES = {"access", "delivery", "derived", "media", "restricted", "jobs", "backups"}
SAFE_OTHERS = [("B", "profile"), ("D", "own-venue")]
# The separate fictional provider index has the time of the scoped result
# for each completed job. The pending cut contains no voice result for A.
VERIFIED_AT = {("R-prior", p): "D0 08:59" for p in DESTINATIONS}
VERIFIED_AT.update({("R-254", p): "D0 09:02" for p in DESTINATIONS - {"voice"}})
VERIFIED_AT["R-254", "voice"] = "D2 09:25"


@dataclass(frozen=True)
class Cut:
    # A fixed source lineage and the last committed ordinal at an isolated cut.
    # The ordinal is synthetic, never inferred from timestamps or SQL row IDs.
    lineage: str
    through: int
    outstanding: frozenset
    disposal: tuple
    final: str | None


CUTS = {
    "pending": Cut("pilot-1", 14, frozenset({"voice"}), (), None),
    "complete": Cut(
        "pilot-1", 18, frozenset(), (("old", "D1 09:15"), ("mid", "D2 09:10")), "D2 09:25"
    ),
}


class Isolate(Exception):
    """The candidate cannot be used. Only a non-sensitive reason is returned."""


def require(ok, reason):
    if not ok:
        raise Isolate(reason)


def validate(records, authority, presented_cut):
    require(authority is not None, "no-fresh-authority")
    require(presented_cut == (authority.lineage, authority.through), "wrong-cut")
    by_position = {}
    for seq, ref, event, at, generation in records:
        row = (seq, ref, event, at)
        require(ref in EXITS and EXITS[ref][1] == generation, "wrong-generation")
        require(by_position.setdefault(seq, row) == row, "conflicting-position")
    require(set(by_position) == set(range(1, authority.through + 1)), "range-gap")
    ordered = [by_position[n] for n in sorted(by_position)]
    exits = {ref: (seq, at) for seq, ref, event, at in ordered if event == "closed"}
    require(exits == {r: (v[2], v[3]) for r, v in EXITS.items()}, "exit-index")
    require(len({(r, event) for _, r, event, _ in ordered}) == len(ordered), "duplicate-event")
    for ref, (_, _, start, _) in EXITS.items():
        ops = [(seq, event, at) for seq, r, event, at in ordered if r == ref]
        require(ops[0][0] == start, "before-exit")
        verified = {event.split("/", 1)[1] for _, event, _ in ops if event.startswith("erased/")}
        due = authority.outstanding if ref == sim.REF else set()
        require(verified == DESTINATIONS - due, "processor-scope")
        # A name and job count cannot prove that the current result was used.
        for _, event, at in ops:
            if event.startswith("erased/"):
                require(at == VERIFIED_AT[ref, event.split("/", 1)[1]], "stale-processor-proof")
    transitions = [(e, t) for _, r, e, t in ordered if r == sim.REF and e in {"released", "purged"}]
    require(transitions == [("released", "D0 10:00"), ("purged", "D0 10:05")], "hold-history")
    disposal = {(r, e, t) for _, r, e, t in ordered if e.startswith("disposed/")}
    require(
        disposal == {(sim.REF, "disposed/" + b, t) for b, t in authority.disposal},
        "backup-disposition",
    )
    finals = [(seq, r, t) for seq, r, e, t in ordered if e == "final"]
    require(
        finals == ([(authority.through, sim.REF, authority.final)] if authority.final else []),
        "final-history",
    )
    require(
        [(r, t) for _, r, e, t in ordered if e == "restore-checked"] == [(sim.REF, "D0 09:05")],
        "history-incomplete",
    )
    return ordered


def verify_copy(db, ordered, cut, scopes):
    ordinary, held, applied, jobs = sim.state(db)
    require(scopes == SCOPES, "store-unverified")
    require(applied == ordered, "applied-journal")
    require(
        not any(owner in {v[0] for v in EXITS.values()} for owner, _ in ordinary), "residual-record"
    )
    require(ordinary == SAFE_OTHERS, "unrelated-loss")
    require(held == [], "purged-copy-returned")
    required = sorted(
        (ref, p, f"{ref}/{p}/1", int(ref != sim.REF or p not in cut.outstanding))
        for ref in EXITS
        for p in DESTINATIONS
    )
    require(jobs == required, "job-identity-or-state")
    require(
        set(sim.pending(db))
        == set(cut.outstanding) | ({"old", "mid"} - {b for b, _ in cut.disposal}),
        "obligations",
    )


def baseline(phase):
    db, copies, _, job = sim.seed_exit("voice")
    with db:
        for event, at in (
            ("restore-checked", "D0 09:05"),
            ("released", "D0 10:00"),
            ("purged", "D0 10:05"),
        ):
            sim.apply(db, sim.REF, event, at)
    if phase == "complete":
        for proof, at in (("old", "D1 09:15"), ("mid", "D2 09:10"), ("processor", "D2 09:25")):
            sim.complete_step(db, copies, proof, job, at)
        # A later sanitized snapshot, not a new copy of an expired backup.
        snapshot = sim.copy_db(db)
    else:
        snapshot = copies.pop("mid")
        with snapshot:
            snapshot.execute("INSERT INTO ordinary VALUES ('A','observation')")
        copies.pop("old").close()
    # Add a fictional generation field to the prior model's event format.
    rows = [(*row, {"R-prior": 2, "R-254": 3}[row[1]]) for row in sim.state(db)[2]]
    receipt = sim.status(db, sim.HOLDER)
    db.close()
    saved = json.loads(Path(__file__).with_name("cap-254-rehearsal.json").read_text())
    at = "D0 10:06" if phase == "pending" else "D2 09:26"
    visible = next(x for x in saved["timeline"] if x["at"] == at)
    sim.check(
        receipt == {k: v for k, v in visible.items() if k not in {"at", "event"}},
        "saved receipt drift",
    )
    return snapshot, rows, receipt


def attempt(
    snapshot,
    records,
    receipt,
    authority,
    *,
    presented_cut,
    omit_store=False,
    edit=None,
    advance=False,
):
    # The cached receipt stays fixed throughout. It supplies no recovery input.
    db = None
    equal = None
    try:
        ordered = validate(records, authority, presented_cut)
        db = sim.copy_db(snapshot)
        sim.replay(db, ordered)
        first = sim.state(db)
        sim.replay(db, ordered)
        require(sim.state(db) == first, "non-idempotent")
        verify_copy(db, ordered, authority, SCOPES)
        # Inject changes after the initial check but before the final read.
        if edit:
            with db:
                db.execute(edit)
        equal = sim.status(db, sim.HOLDER) == receipt
        latest = replace(authority, through=authority.through + 1) if advance else authority
        require(latest == authority, "cut-advanced")
        verify_copy(db, ordered, authority, SCOPES - {"media"} if omit_store else SCOPES)
        require(equal, "member-status-drift")
        return "copy-checked", equal
    except Isolate as problem:
        return str(problem), equal
    finally:
        if db is not None:
            db.close()


def run_phase(phase):
    source, log, receipt = baseline(phase)
    authority = CUTS[phase]
    header = ("pilot-1", len(log))
    cases = []

    def run(
        name,
        expected,
        records=log,
        cut=authority,
        presented=header,
        *,
        visible=False,
        base=source,
        **options,
    ):
        outcome, equal = attempt(base, records, receipt, cut, presented_cut=presented, **options)
        sim.check(outcome == expected, f"{phase}/{name}: {outcome} vs {expected}")
        # Separate defects visible on a fresh read from those a fresh receipt misses.
        sim.check((equal is False) == visible, f"unexpected receipt visibility in {name}")
        return outcome, equal

    def named(name, expected, *args, **kwargs):
        code, equal = run(name, expected, *args, **kwargs)
        cases.append({"case": name, "decision": code, "recomputed_receipt_equal": equal})

    def change(position, *, ref=None, event=None, at=None):
        seq, r, action, time, generation = log[position - 1]
        return (
            log[: position - 1]
            + [(seq, ref or r, event or action, at or time, generation)]
            + log[position:]
        )

    try:
        named("intact", "copy-checked")
        named("reordered-delivery", "copy-checked", list(reversed(log)))
        named("identical-redelivery", "copy-checked", log + [log[6]])

        # Sweep every durable position, including the other account and the tail.
        sweeps = []
        for label, expected in (
            ("missing", "range-gap"),
            ("old-generation", "wrong-generation"),
            ("duplicate-instead-of-missing", "range-gap"),
        ):
            rejected = 0
            for i, row in enumerate(log):
                altered = list(log)
                if label == "missing":
                    del altered[i]
                elif label == "old-generation":
                    altered[i] = (*row[:-1], row[-1] - 1)
                else:
                    altered[i] = log[i - 1]
                run(f"{label}-{i+1}", expected, altered)
                rejected += 1
            sweeps.append(
                {
                    "fault": label,
                    "positions": [1, len(log)],
                    "isolated": rejected,
                    "decision": expected,
                }
            )

        named("missing-entire-other-exit", "range-gap", log[6:])
        named("missing-current-exit-history", "range-gap", log[:6])
        named("no-independent-cut", "no-fresh-authority", cut=None)
        named(
            "stale-input-and-local-header", "wrong-cut", log[:-1], presented=("pilot-1", len(log) - 1)
        )
        named(
            "same-stale-pair-without-independent-source",
            "no-fresh-authority",
            log[:-1],
            cut=None,
            presented=("pilot-1", len(log) - 1),
        )
        named("other-lineage-same-size", "wrong-cut", presented=("pilot-0", len(log)))
        named(
            "same-position-conflicting-results",
            "conflicting-position",
            log + [change(8, event="erased/voice")[7]],
        )
        named("older-request-at-same-position", "exit-index", change(7, at="D0 08:58"))
        named(
            "outdated-processor-result", "processor-scope", change(8, event="accepted/notifications")
        )
        named("old-processor-confirmation", "stale-processor-proof", change(8, at="D0 09:01"))
        named("stale-hold-release", "hold-history", change(13, at="D0 09:20"))
        named("release-without-purge", "hold-history", change(14, event="purge-scheduled"))
        if phase == "pending":
            named("wrong-four-verified", "processor-scope", change(8, event="erased/voice"))
            # A pre-exit snapshot has no local completion records to disagree
            # with a stale timestamp. Only independent evidence can catch it.
            early = sim.fixtures()
            try:
                named("intact-from-pre-exit", "copy-checked", base=early)
                named(
                    "proof-predates-exit",
                    "stale-processor-proof",
                    change(8, at="D0 08:40"),
                    base=early,
                )
                named(
                    "stale-proof-after-exit",
                    "stale-processor-proof",
                    change(8, at="D0 09:01"),
                    base=early,
                )
            finally:
                early.close()
        else:
            named("expired-without-disposal", "backup-disposition", change(15, event="due/old"))
            named("old-disposal-for-new-copy", "backup-disposition", change(16, at="D1 09:15"))
            named("stale-final-time", "final-history", change(18, at="D2 09:20"))

        # The next cases all pass the first replay check. The last read must
        # invalidate that result even when every member-facing field still agrees.
        named("new-exit-before-switch", "cut-advanced", advance=True)
        named("media-unavailable", "store-unverified", omit_store=True)
        named(
            "lost-other-tombstone",
            "applied-journal",
            edit="DELETE FROM journal WHERE ref='R-prior' AND event='closed'",
        )
        named(
            "lost-purge-record",
            "applied-journal",
            edit="DELETE FROM journal WHERE ref='R-254' AND event='purged'",
        )
        named(
            "stale-release-record",
            "applied-journal",
            edit="UPDATE journal SET instant='D0 09:20' WHERE event='released'",
        )
        named(
            "old-voice-job",
            "job-identity-or-state",
            edit="UPDATE jobs SET job='old-voice' WHERE ref='R-254' AND destination='voice'",
        )
        named(
            "missing-verified-photo-job",
            "job-identity-or-state",
            edit="DELETE FROM jobs WHERE ref='R-254' AND destination='photos'",
        )
        named("unrelated-profile-lost", "unrelated-loss", edit="DELETE FROM ordinary WHERE owner='B'")
        for kind in ("session-2", "queued-out", "observation", "thumbnail", "grant-reply"):
            named(
                "returned-" + kind,
                "residual-record",
                edit=f"INSERT INTO ordinary VALUES ('A','{kind}')",
            )
        named(
            "returned-restricted-item",
            "purged-copy-returned",
            visible=True,
            edit="INSERT INTO evidence VALUES ('selected','held')",
        )
        if phase == "complete":
            named(
                "stale-disposal-record",
                "applied-journal",
                edit="UPDATE journal SET instant='D0 09:00' WHERE event='disposed/old'",
            )
            named(
                "lost-disposal-record",
                "applied-journal",
                visible=True,
                edit="DELETE FROM journal WHERE event='disposed/old'",
            )

        after = sum(
            c["recomputed_receipt_equal"] is True and c["decision"] != "copy-checked" for c in cases
        )
        return {
            "receipt": receipt,
            "source_positions": len(log),
            "clean_controls": sum(c["decision"] == "copy-checked" for c in cases),
            "isolated": sum(s["isolated"] for s in sweeps)
            + sum(c["decision"] != "copy-checked" for c in cases),
            "isolated_with_identical_recomputed_status": after,
            "isolated_with_changed_recomputed_status": sum(
                c["recomputed_receipt_equal"] is False for c in cases
            ),
            "position_sweeps": sweeps,
            "named_cases": cases,
        }
    finally:
        source.close()


if __name__ == "__main__":
    print(
        json.dumps(
            {
                "scope": "Fictional SQLite exercise only. No application run or approval.",
                "assumption": "An independent current cut and external facts are simulated.",
                "reading": "Null means stopped before receipt recomputation. Copy-checked never authorizes service.",
                **{phase: run_phase(phase) for phase in CUTS},
            },
            indent=2,
        )
    )
