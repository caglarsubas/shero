"""Fictional sponsor exercise. Run python3 -B sponsored.py. No member or provider inputs."""

from collections import Counter, defaultdict
from contextlib import redirect_stdout
from datetime import date, timedelta
from io import StringIO

import shared as plan

MINUTE = timedelta(minutes=1)
PRECHECK = plan.OFFER - plan.Q
LUNCH = plan.OFFER + 18 * plan.HOUR + 31 * MINUTE
SUNDAY = plan.instant(date(2027, 2, 28), 19) + MINUTE
PREMIUM = plan.DUTY - plan.STANDBY


def display(t):
    return t.astimezone(plan.DC).strftime("%b %d %H:%M")


def qindex(t):
    return (t - plan.BEGIN) // plan.Q


def break_cover():
    seats = defaultdict(dict)
    for s in plan.roster(False):
        for q in range(s.start, s.end):
            seats[q][s.role] = s.person
    assert len(seats) == 4220
    assert len({p for row in seats.values() for p in row.values()}) == 33
    end, load = {}, Counter()
    for i in range(9):
        start = plan.OPEN + 8 * i * plan.HOUR + 17 * plan.Q
        person = f"T{1 + i % 5}"
        if person in end:
            assert start - plan.Q - end[person] >= 127 * plan.Q
        end[person] = start + 2 * plan.HOUR
        load[person] += 9  # Eight duty quarters plus the incoming briefing.
        print(person, display(start), "to", display(end[person]))
        for q in range(qindex(start), qindex(end[person])):
            assert "T" not in seats[q]
            seats[q]["T"] = person
    assert len(end) == 5 and max(load.values()) == 18

    # Each full shift has two actual half-hour safety breaks, with handoffs.
    assigned, uncovered, decisions = 0, Counter(), 0
    for q, row in seats.items():
        assert len(set(row.values())) == len(row)
        elapsed = q - qindex(plan.OPEN)
        on_break = 0 <= elapsed < 9 * 32 and elapsed % 32 in (18, 19, 22, 23)
        if "T" in row:
            assigned += 1
        if on_break:
            remaining = "B" if elapsed % 32 < 20 else "L"
            assert len({row[remaining], row["R"], row["T"]}) == 3
            uncovered[row["T"]] += 1
            decisions += int(
                qindex(plan.OFFER) <= q < qindex(plan.OFFER + 48 * plan.HOUR)
            )
    assert (assigned, sum(uncovered.values()), decisions) == (72, 36, 24)
    assert sorted(uncovered.values()) == [4, 8, 8, 8, 8]
    extra = sum(load.values()) * plan.DUTY // 4
    assert extra == 810
    print(
        "Hours without spare before / after: 9 / 0. Missing T1 would reopen",
        uncovered["T1"] / 4,
    )
    return seats, extra


def conflicts(seats):
    # Another program needs its own safety responder and engineer for two hours.
    others = {"other-safety", "other-engineer"}
    assert others.isdisjoint(p for row in seats.values() for p in row.values())
    for q in range(qindex(PRECHECK) - 1, qindex(PRECHECK) + 8):
        assert others.isdisjoint(seats[q].values())
        assert "T" not in seats[q]
    parallel = len(others) * 9 * plan.DUTY // 4
    for protected in (True, False):
        # Failed alternative also delays relief. No automatic substitution.
        unavailable = set() if protected else set("BER")
        short = sum(
            len((set(seats[q]) & set("LBR")) - unavailable) < 2
            for q in range(qindex(PRECHECK), qindex(PRECHECK) + 8)
        )
        release = short == 0 and "E" not in unavailable
        assert short == (0 if protected else 8) and release == protected
        print(
            "Protected",
            protected,
            "quarters short",
            short,
            "never offered",
            5 - 4 * release,
            "Shero cash",
            plan.BASE + 4 * release,
        )

    # Two unrelated urgent arrivals need separate owners for the first 15 minutes.
    # Count only people available throughout, subject to valid case assignment.
    noon = seats[qindex(LUNCH)]
    assert noon["T"] == "T1"
    for minute in range(15):
        q = qindex(LUNCH + minute * MINUTE)
        assert q % 32 in (18, 19)  # lead is away
        assert all(seats[q][r] == noon[r] for r in "BRT")
    for lost, expected in [("", 3), ("B", 2), ("BR", 1)]:
        owners = {noon[r] for r in "BRT" if r not in lost}
        assert len(owners) == expected
        print(
            "Unavailable",
            lost or "none",
            "qualified slots",
            len(owners),
            "cases short",
            max(0, 2 - len(owners)),
        )
    # A missed handoff prevents relying on the March team.
    boundary = plan.instant(date(2027, 3, 1), 0)
    assert seats[qindex(boundary) - 1]["L"] != seats[qindex(boundary)]["L"]
    handoff = boundary - plan.Q
    print(
        "March handoff must be accepted by",
        display(handoff + 5 * MINUTE),
        "or earlier if due",
    )
    for t in (PRECHECK, LUNCH, SUNDAY):
        print(
            display(t),
            "plus 2, 5, 60 minutes:",
            *(display(t + i * MINUTE) for i in (2, 5, 60)),
        )

    # Only convert roles already on standby. Each one-hour block is a pricing
    # assumption. It does not resolve a case or reset any clock.
    activation = 0
    for start, roles in ((LUNCH, "ED"), (SUNDAY, "LBOED")):
        for m in range(60):
            t = start + m * MINUTE
            row = seats[qindex(t)]
            assert all(row[r] == seats[qindex(start)][r] for r in roles)
            if start == SUNDAY:
                assert t.astimezone(plan.DC).hour >= 19 and t > plan.CLOSE
            else:
                assert set(roles) == {"E", "D"} and plan.OPEN <= t < plan.CLOSE
        activation += len(roles) * PREMIUM
    assert (activation, parallel) == (224, 180)
    return activation, parallel


def budget(monthly, extra, activation, parallel):
    sponsor = sum(monthly.values()) + extra
    dc = sponsor + activation
    assert (sponsor, dc, dc + parallel) == (93898, 94122, 94302)
    assert monthly[2] + extra + activation == 48950 and monthly[3] == 45172
    print("DC planned / stressed / including other program", sponsor, dc, dc + parallel)
    for label, fee in [
        ("sponsored", 0),
        ("callouts only", activation),
        ("relief only", extra),
        ("both", extra + activation),
        ("14 callout hours", 14 * PREMIUM),
    ]:
        total = plan.CASH + fee
        print(label, "Shero total", total, "remaining", plan.LIMIT - total)

    # Retain the usual two hours of rework. Reserve another two per escalated case.
    operating = 7 * 30 + 60 + 120 + 120 + 60
    oversight = 7 * 15 + 45
    base = operating + oversight
    peak = base + 4 * 18 + 120
    assert (base, peak) == (720, 912)
    assert peak + 2 * 120 <= 1200 < peak + 3 * 120
    assert peak + 360 - 90 <= 1200 and base + 120 + 90 <= 1200
    for label, mins in [
        ("wave 1", base + 4 * 18),
        ("ordinary launch", peak),
        ("two incidents", peak + 240),
        ("three incidents", peak + 360),
        ("three, defer 90 min of source analysis", peak + 360 - 90),
        ("follow-up with one incident", base + 120),
        ("follow-up plus deferred work", base + 120 + 90),
    ]:
        print(label, f"{mins // 60}h {mins % 60:02d}m", "minutes left", 1200 - mins)


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Run with assertions enabled")
    # Keep the earlier self-funded scenario's cash gap out of this sponsor ledger.
    with redirect_stdout(StringIO()):
        monthly, _ = plan.verify(False)
    print("Aligned DC roster before extra relief and callouts", sum(monthly.values()))
    seats, extra = break_cover()
    activation, parallel = conflicts(seats)
    budget(monthly, extra, activation, parallel)
