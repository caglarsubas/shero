"""Five fictional DC members. No real accounts, services or payments. Run with python3 -B."""

from contextlib import redirect_stdout
from collections import Counter
from io import StringIO

from continuity import DAY, HOUR, usd
from withdrawal import (
    LUNCH,
    MID,
    MINUTE,
    UNIT,
    break_cover,
    display,
    ledger,
    plan,
    qindex,
)

LOSS = MID - plan.Q
DUE = (LUNCH + plan.HOUR, LUNCH + plan.DAY)
RESERVE = {1: 4650, 2: 9156}


def duration(minutes):
    return f"{minutes // HOUR}h {minutes % HOUR:02d}m"


def exposure(days, seats):
    back = LOSS + days * plan.DAY
    start, stop = qindex(LOSS), qindex(back)
    active = sum(
        plan.OPEN <= plan.BEGIN + q * plan.Q < plan.CLOSE for q in range(start, stop)
    )
    people = {p for q in range(start, stop) for p in seats[q].values()}
    assert (active, len(people)) == {1: (96, 29), 2: (121, 37)}[days]
    assert set(seats[start]) == set("LBORXDET")
    assert start % 32 == 19 and plan.BREAKS[start % 32] == "L"
    assert all(len(set(seats[q].values())) == len(seats[q]) for q in range(start, stop))
    # Both cases are unresolved. Count one review round covering both every
    # 15 minutes from original recognition, including reviews after deadlines.
    rounds = [LUNCH + i * plan.Q for i in range(1, days * 96 + 1)]
    assert rounds[0] == LOSS + MINUTE and rounds[-1] < back <= rounds[-1] + plan.Q
    delay = [(back - t) // MINUTE for t in DUE]
    assert delay == [days * DAY - 46, (days - 1) * DAY + 14]
    print(
        display(back),
        "hours on duty / on call lost",
        active / 4,
        (stop - start - active) / 4,
        "distinct bridge staff",
        len(people),
        "overdue",
        *(duration(n) for n in delay),
    )
    # A reserve pays only available people. Test first-minute continuity, late
    # access, only one day of guaranteed staffing, and no continuity staff.
    for label, ready, until in [
        ("Money only", back, back),
        ("One day only", LOSS, min(LOSS + plan.DAY, back)),
        ("Independent cover", LOSS, back),
        ("Two-minute authorization lag", LOSS + 2 * MINUTE, back),
    ]:
        missing = [t for t in rounds if not ready <= t < until]
        uncovered = (ready - LOSS + back - until) // MINUTE
        at_deadline = sum(ready <= d < until for d in DUE)
        print(
            label,
            "gap",
            duration(uncovered),
            "missed rounds",
            len(missing),
            "deadlines with cover",
            at_deadline,
        )
        assert (uncovered, len(missing), at_deadline) == {
            "Money only": (days * DAY, days * 96, 0),
            "One day only": ((days - 1) * DAY, (days - 1) * 96, 2),
            "Independent cover": (0, 0, 2),
            "Two-minute authorization lag": (2, 1, 2),
        }[label]
    if days == 1:
        assert back - plan.Q < DUE[1] < back
    return start, stop


def sustained(seats, incoming, start, stop):
    """Both cases persist. Extend duty from Friday 19:00 to Saturday 16:00."""
    first = qindex(plan.CLOSE)
    end = first + 21 * 4
    assert first % 32 == 12 and end % 32 == 0
    # Continue the same five-person relief rotation, including the briefing.
    extra = {}
    for i in range(9, 12):
        q = qindex(plan.OPEN) + i * 32 + 17
        person = f"T{1 + i % 5}"
        previous = max(k for k, row in seats.items() if row.get("T") == person)
        assert q - 1 - (previous + 1) >= 127
        for k in range(q - 1, q + 8):
            assert k not in extra and person not in seats[k].values()
            extra[k] = person
    # Convert on-call seats at the premium only. Deduct the already funded
    # Saturday 11:45 check of all three core staff before a reserve change.
    counts = [Counter(), Counter()]
    for q in range(first, end):
        row = seats[q]
        count = counts[int(q >= stop)]
        scheduled = incoming[q + 1] and not incoming[q + 1].intersection(plan.CORE)
        if not scheduled:
            count["core"] += 3
        if plan.BREAKS.get(q % 32):
            count["relief"] += 1
        if q in extra:
            count["spare"] += 1
        if q % 32 in (18, 19, 22, 23):
            available = "B" if q % 32 < 20 else "L"
            assert len({row[available], row["R"], extra[q]}) == 3
    assert counts[0] + counts[1] == Counter(core=249, relief=36, spare=27)
    distinct = {p for q in range(start, stop) for p in seats[q].values()}
    distinct.update(p for q, p in extra.items() if start <= q < stop)
    assert len(distinct) == (29 if stop < first else 38)

    def cost(c):
        return 15 * (
            (c["core"] + c["relief"]) * (plan.DUTY - plan.STANDBY)
            + c["spare"] * plan.DUTY
        )

    print(
        "Extended duty before / after switch (quarters)",
        counts,
        "people",
        len(distinct),
    )
    return cost(counts[0]), cost(counts[1]), UNIT if stop in extra else 0


def price(days, seats, costs, incoming, start, stop):
    # All values are dollar-minutes. A second rotation is already in place
    # before LOSS. Charge it once before loss, then only the surviving roster.
    before = costs[start * 15]
    covered = costs[stop * 15] - before
    transfer = len(seats[stop].keys() - incoming[stop]) * UNIT
    later = costs[-1] - costs[stop * 15]
    transition = covered + transfer
    # Allow an extra hour of administrative work for the second day's delay.
    ordinary = 15 * HOUR + 12
    demand = ordinary + 2 * 120 + 120 + (days - 1) * HOUR
    rescheduled = demand - 90
    delegated = max(0, rescheduled - 20 * HOUR)
    extra = plan.DUTY * HOUR if delegated else 0
    founder = rescheduled - (HOUR if delegated else 0)
    assert founder == 19 * HOUR + 42 and rescheduled == (1182 if days == 1 else 1242)
    print(
        "Founder: demand / after deferral / after funded help",
        *(duration(n) for n in (demand, rescheduled, founder)),
    )
    need = transition + extra
    room = (plan.LIMIT - plan.CASH) * HOUR
    print(
        "Continuing payroll / incoming briefing / transfer total / later shifts",
        *(usd(n) for n in (covered, transfer, transition, later)),
    )
    print(
        "Admin / draw incl. admin / reserve left / exceeds day-one reserve",
        *(
            usd(n)
            for n in (
                extra,
                need,
                RESERVE[days] * HOUR - need,
                max(0, need - RESERVE[1] * HOUR),
            )
        ),
    )
    print(
        "Baseline Shero if charged: total / over cap / prior reserve incl. admin",
        *(
            usd(n)
            for n in (
                plan.CASH * HOUR + need,
                need - room,
                RESERVE[days] * HOUR + extra,
            )
        ),
    )
    print(
        "Illustrative duplicate coverage before loss / all DC labor through Mar 23",
        usd(before),
        usd(before * 2 + need + later),
    )
    assert before * 2 + need + later == costs[-1] + before + transfer + extra
    assert before == 25100 * HOUR + 56
    assert transition == (4635 if days == 1 else 7033) * HOUR + 4
    assert (transfer, later) == (
        (80 * HOUR, 64466 * HOUR) if days == 1 else (70 * HOUR, 62058 * HOUR)
    )
    assert room < need <= RESERVE[days] * HOUR
    early, late, extra_transfer = sustained(seats, incoming, start, stop)
    bridge = need + early + extra_transfer
    remaining = later + late
    assert early + late == 2550 * HOUR
    assert transfer + extra_transfer == 80 * HOUR
    assert bridge == (4635 if days == 1 else 9181) * HOUR + 4
    assert remaining == (67016 if days == 1 else 62510) * HOUR
    assert before * 2 + bridge + remaining == costs[-1] + before + 2630 * HOUR + extra
    print(
        "Unresolved: payroll / draw incl. transfer and admin / later / total labor",
        *(
            usd(v)
            for v in (
                covered + early,
                bridge,
                remaining,
                before * 2 + bridge + remaining,
            )
        ),
    )
    print(
        "Unresolved: Shero if charged / over cap / prior reserve shortfall",
        *(
            usd(v)
            for v in (
                bridge + plan.CASH * HOUR,
                bridge - room,
                max(bridge - RESERVE[days] * HOUR, 0),
            )
        ),
    )


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Run with assertions enabled")
    with redirect_stdout(StringIO()):
        plan.verify(False)
        seats, _ = break_cover()
    costs, incoming = ledger(seats)
    print(
        "Loss",
        display(LOSS),
        "next review",
        display(LUNCH + plan.Q),
        "report / appeal due",
        *(display(t) for t in DUE),
    )
    for days in (1, 2):
        start, stop = exposure(days, seats)
        price(days, seats, costs, incoming, start, stop)
