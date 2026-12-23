"""Offline funding and staff loss during the fictional five-member exercise."""

from contextlib import redirect_stdout
from io import StringIO
from itertools import accumulate

from sponsored import LUNCH, MINUTE, PREMIUM, SUNDAY, break_cover, display, plan, qindex

MID = LUNCH + 29 * MINUTE  # Feb 18, 13:00 DC
MARCH = plan.instant(plan.FEB + plan.DAY, 0)
UNIT = plan.DUTY * 15  # one incoming briefing, in dollar-minutes


def ledger(seats):
    """Preserve the complete response schedule after a stop. Bill briefings at shift start."""
    incoming = []
    for i in range(plan.N):
        prev = seats.get(i - 1, {})
        incoming.append(
            {role for role, person in seats[i].items() if prev.get(role) != person}
        )
    incoming.append(set())
    assert sum(map(len, incoming)) == 792 + 9

    rates = []
    for i in range(plan.N):
        row = seats[i]
        t = plan.BEGIN + i * plan.Q
        active = "S" in row or plan.OPEN <= t < plan.CLOSE
        check = incoming[i + 1] and not incoming[i + 1].intersection(plan.CORE)
        duty = set(row).intersection("ST")
        if active or check:
            duty.update(plan.CORE)
        if plan.OPEN <= t < plan.CLOSE - 3 * plan.HOUR:
            away = plan.BREAKS.get(i % 32)
            if away:
                duty.add("X" if away == "O" else "R")
        assert duty <= row.keys()
        for m in range(15):
            minute = t + m * MINUTE
            now = duty.copy()
            for start, roles in [(LUNCH, "ED"), (SUNDAY, "LBOED")]:
                if start <= minute < start + plan.HOUR:
                    assert not now.intersection(roles)
                    now.update(roles)
            rate = len(row) * plan.STANDBY + len(now) * PREMIUM
            rates.append(rate + (len(incoming[i]) * UNIT if m == 0 else 0))

    cumulative = list(accumulate(rates, initial=0))
    assert cumulative[-1] == 94122 * 60 and cumulative[qindex(MARCH) * 15] == 48950 * 60
    return cumulative, incoming


def transfer(seats, totals, incoming, cut, cash):
    """Replace the outgoing host at cut. Use the same role schedule with fresh people."""
    q = qindex(cut)
    start = q * 15
    extra = len(seats[q].keys() - incoming[q]) * UNIT
    # New people joining off-cycle need the same 15-minute overlap. A regular
    # shift change already includes that expense, including the March boundary.
    people = {p for i in range(q, plan.N) for p in seats[i].values()}
    assert len(people) == {plan.OFFER: 38, MID: 37, MARCH: 33}[cut]
    assert len(seats[q]) == (7 if cut == MARCH else 8)
    first_day = totals[start + 1440] - totals[start] + extra
    balance = totals[-1] - totals[start] + extra
    room = (plan.LIMIT - cash) * 60
    max_minutes = next(
        m - 1
        for m in range(1, 1441)
        if totals[start + m] - totals[start] + extra > room
    )
    assert first_day > room and balance > first_day
    print(
        display(cut),
        "initial roles",
        "".join(sorted(seats[q])),
        "remaining people",
        len(people),
    )
    print(
        f"  funding only through Mar 23 ${(balance - extra) / 60:,.2f} | new briefing ${extra / 60:,.2f}"
    )
    print(
        f"  replacement first 24h ${first_day / 60:,.2f} | gap ${(first_day - room) / 60:,.2f}"
    )
    print(
        f"  replacement through Mar 23 ${balance / 60:,.2f} | gap ${(balance - room) / 60:,.2f}"
    )
    print("  theoretical whole minutes with remaining cash", max_minutes)
    if cut == MID:
        for until in (
            LUNCH + plan.HOUR,
            MID + plan.HOUR,
            MID + 2 * plan.HOUR,
            LUNCH + plan.DAY,
        ):
            price = totals[(until - plan.BEGIN) // MINUTE] - totals[start] + extra
            print(
                f"  through {display(until)} costs ${price / 60:,.2f} including briefing"
            )
        assert len(seats[q]) == 8 and extra == 80 * 60
        assert seats[q]["T"] == "T1"
        # Retain all scheduled coverage even when release is paused.
        assert max_minutes == 92
        assert first_day == 4619 * 60 + 4 and balance == 69029 * 60 + 4
        assert balance - extra + totals[start] == 94122 * 60
    if cut == plan.OFFER:
        assert first_day == 4650 * 60 and balance == 72564 * 60
    if cut == MARCH:
        assert extra == 0 and balance == 45172 * 60 and first_day == 1956 * 60


def cases():
    # Each arrival needs an independent owner for the first 15 minutes.
    # Planned transfer after urgent work has been handled, before access expiry.
    # First 15-minute review at 12:46. Allow one minute before offering both transfers.
    offer = LUNCH + 16 * MINUTE
    accept_by = min(offer + 5 * MINUTE, MID)
    assert offer >= MID - plan.Q and accept_by < MID
    print("Case handoff", display(offer), "accept by", display(accept_by))
    due = (LUNCH + plan.HOUR, LUNCH + plan.DAY)
    for wait in (4, 5, 6):
        accept = offer + wait * MINUTE
        permitted = accept <= accept_by
        assert permitted == (wait <= 5)
        # A missed transfer triggers escalation, never reassignment on timeout.
        for deadline in due:
            for minute in range(16):
                t = MID - plan.Q + minute * MINUTE
                outgoing = t < MID and (not permitted or t < accept)
                incoming = permitted and t >= accept
                assert outgoing + incoming == int(t < MID or permitted)
                assert t < deadline
    # Hard loss at 12:45. No case reader until the replacement is authorized.
    lost = MID - plan.Q
    for delay in (0, 15, 60):
        back = lost + delay * MINUTE
        late = max(0, (back - (LUNCH + plan.HOUR)) // MINUTE)
        missed = sum(lost <= LUNCH + i * plan.Q < back for i in range(1, 5))
        assert missed == {0: 0, 15: 1, 60: 4}[delay]
        print(
            "Reader gap in minutes",
            delay,
            "missed review rounds",
            missed,
            "urgent deadline already missed by",
            late,
        )
        if delay == 60:
            assert late == 14
    print(
        "Original report due",
        display(LUNCH + plan.HOUR),
        "appeal due",
        display(LUNCH + plan.DAY),
    )


def workload():
    routine = 9 * 60 + 30 + 7 * 15 + 45
    batch = routine + 4 * 18 + 120
    withdrawal = 120
    stressed = batch + 2 * 120 + withdrawal
    later = routine + 120
    defer = 90
    hours = {
        "pre-release only": batch + withdrawal,
        "mid-case demand": stressed,
        "mid-case after deferral": stressed - defer,
        "following week": later + defer,
        "late loss only": later + withdrawal,
    }
    for label, mins in hours.items():
        print(
            label, f"{mins // 60}h{mins % 60:02d}", "founder minutes left", 1200 - mins
        )
    assert (
        stressed - 1200 == 72
        and max(stressed - defer, later + defer, later + withdrawal) <= 1200
    )


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Run with assertions enabled")
    with redirect_stdout(StringIO()):
        seats, _ = break_cover()
    totals, incoming = ledger(seats)
    for cut, cash in ((plan.OFFER, plan.BASE), (MID, plan.CASH), (MARCH, plan.CASH)):
        transfer(seats, totals, incoming, cut, cash)
    cases()
    workload()
