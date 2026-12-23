"""Compare protected payroll and one funded host change. Synthetic, offline DC calendar."""

from contextlib import redirect_stdout
from io import StringIO

from withdrawal import (
    LUNCH,
    MARCH,
    MID,
    MINUTE,
    UNIT,
    break_cover,
    display,
    ledger,
    plan,
)

# Cost units are dollar-minutes, converted to USD only for display.
HOUR = 60
DAY = 24 * HOUR


def usd(amount):
    return f"${amount / HOUR:,.2f}"


def reserve_windows(seats):
    paid, incoming = ledger(seats)
    end = len(paid) - 1
    assert end == 63300 and paid[end] == 94122 * HOUR

    def fee(minute):
        # A scheduled incoming shift already includes briefing. For a change
        # between starts, every continuing position needs a new paid overlap.
        q, offset = divmod(minute, 15)
        if minute == end:
            return 0
        count = len(seats[q]) - (len(incoming[q]) if offset == 0 else 0)
        return count * UNIT

    def minute_of(t):
        return (t - plan.BEGIN) // MINUTE

    # Charge each shift once. Standby before activation is priced separately.
    assert max(fee(i) for i in range(end)) == 80 * HOUR
    assert max(paid[-1] - paid[i] + fee(i) for i in range(end)) == paid[-1]
    for t, cash in [
        (plan.BEGIN, plan.CASH),  # planned nonstaff envelope including both attempts
        (plan.OFFER, plan.BASE),
        (MID, plan.CASH),
        (MARCH, plan.CASH),
    ]:
        start = minute_of(t)
        remaining = paid[-1] - paid[start]
        backup = remaining + fee(start)
        room = (plan.LIMIT - cash) * HOUR
        print(
            display(t),
            "same team / new team / respective gaps if charged to Shero",
            *(usd(v) for v in (remaining, backup, remaining - room, backup - room)),
        )
        assert paid[start] + backup == paid[-1] + fee(start)

    for days, base, combined in [(1, 4570, 4650), (2, 9076, 9156)]:
        n = days * DAY
        starts = range(end - n + 1)
        payroll = max(paid[i + n] - paid[i] for i in starts)
        peak = max(starts, key=lambda i: paid[i + n] - paid[i] + fee(i + n))
        need = paid[peak + n] - paid[peak] + fee(peak + n)
        assert payroll == base * HOUR and need == combined * HOUR
        print(
            days * 24,
            "hours,",
            len(starts),
            "starts, payroll / with transfer",
            usd(payroll),
            usd(need),
            "first peak",
            display(plan.BEGIN + peak * MINUTE),
            "gap after $754 nonstaff",
            usd(need - (plan.LIMIT - plan.CASH) * HOUR),
        )
        # A delay ending beyond Mar 23 requires an extension outside this ledger.
        assert need > (plan.LIMIT - plan.CASH) * HOUR
    i = minute_of(MID)
    bridge = paid[i + DAY] - paid[i] + fee(i + DAY)
    rest = paid[-1] - paid[i + DAY]
    assert bridge == 4619 * HOUR + 4 and rest == 64410 * HOUR
    assert bridge + rest == paid[-1] - paid[i] + fee(i + DAY)
    print("Thursday plus 24h / later backup", usd(bridge), usd(rest))

    # Illustrative only: all secondary seats billed on standby
    # for the no-activation run, plus briefing. Extra checks are excluded.
    staff_quarters = sum(map(len, seats.values()))
    briefings = sum(map(len, incoming))
    idle = (staff_quarters * plan.STANDBY + briefings * plan.DUTY) * 15
    assert (staff_quarters, briefings, idle) == (30140, 801, 68290 * HOUR)
    print("Full parallel standby sensitivity", usd(idle))


def handover():
    # With 15 minutes of overlap, derive maximum time for activation and
    # access checks after notification. Zero notice needs independent cover.
    for cutoff, notice in [(plan.OFFER, 15), (MID, 30), (MARCH, 15)]:
        alert = cutoff - notice * MINUTE
        ready_by = cutoff - plan.Q
        slack = (ready_by - alert) // MINUTE
        assert slack == (15 if cutoff == MID else 0)
        print(
            "Notice",
            display(alert),
            "ready by",
            display(ready_by),
            "setup minutes",
            slack,
        )
    # A late fallback cannot cure an earlier missed deadline.
    report = LUNCH + plan.HOUR
    appeal = LUNCH + plan.DAY
    assert report < appeal < MID + plan.DAY - plan.Q
    print(
        "Primary still owns both deadlines during a 24-hour bridge",
        display(report),
        display(appeal),
    )


def founder():
    # Base includes daily coordination, six wait checks, follow-up, administration
    # and rework. Both models keep the existing 15 min/day + 45 min oversight.
    routine = 570 + 7 * 15 + 45
    ordinary = routine + 4 * 18 + 120
    stressed = ordinary + 2 * 120
    deferred = 90
    assert stressed == 19 * HOUR + 12
    print("Ordinary week / with two escalations", ordinary, stressed)
    for option, extra in [
        ("payroll", 60),
        ("host switch incl. funding", 120),
        ("extra hour", 180),
    ]:
        total = stressed + extra
        print(
            option,
            "demand / over 20h / after deferral (minutes)",
            total,
            total - 1200,
            total - deferred,
        )
        assert (total - deferred <= 1200) == (extra <= 120)
    assert routine + 120 + deferred == 930


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Run with assertions enabled")
    with redirect_stdout(StringIO()):
        roster, _ = break_cover()
    reserve_windows(roster)
    handover()
    founder()
