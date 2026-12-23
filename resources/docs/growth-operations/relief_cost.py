"""Synthetic DC pricing. Solve for the largest invoice across every single no-show."""

from contextlib import redirect_stdout
from dataclasses import replace
from fractions import Fraction as F
from io import StringIO

import independent as team
import relief

Q, H, DAY = team.Q, team.HOUR, team.DAY
DUTY, IDLE = team.plan.DUTY, team.plan.STANDBY
BASE, LIMIT = team.plan.CASH, team.plan.LIMIT
CHECK = F(Q * DUTY, H)
RESPONSE = 2 * (DUTY - IDLE)
STEP, LENGTH = 8 * H, relief.SPAN


def money(value):
    return f"${float(value):,.2f}"


def compare_invoices(n, worked, minutes, cutoff):
    """Amounts in dollars. A protected booking is paid once, even if activated."""
    assert worked == 208
    prepaid = BASE + CHECK * n
    # End an unused booking only on successful verification. Price every
    # quarter-hour minimum hold, including the prior nonrefundable ten hours.
    conditional = {
        q: max(
            prepaid + n * q * F(IDLE, 4),
            prepaid + worked + RESPONSE + (n - 1) * q * F(IDLE, 4),
        )
        for q in range(41)
    }
    assert min(conditional, key=conditional.get) == 0
    assert conditional[40] == (1216 if n == 3 else 1486)
    assert conditional[0] - worked == (848 if n == 3 else 878)
    max_hold = max(q for q, v in conditional.items() if v <= LIMIT)
    assert max_hold == (36 if n == 3 else 11)
    print(
        "Ten-hour holds / check only / longest affordable unused hold (min)",
        money(conditional[40]),
        money(conditional[0]),
        max_hold * Q,
        money(conditional[max_hold]),
    )
    # No physical release after check-in. Deduct a sponsored shift ONLY if
    # funding is attached to work actually delivered, displacing all $208.
    # In this variant the final idle tail can end upon verified succession.
    last = minutes - LENGTH
    rows = []
    for absent in [None, *range(n)]:
        active = LENGTH if absent is not None else 0
        call = RESPONSE if active else 0
        regular = (
            prepaid + F((minutes - active) * IDLE, H) + bool(active) * worked + call
        )
        hold_end = minutes if absent == n - 1 else cutoff
        assert hold_end >= last and (
            absent is None or hold_end >= absent * STEP + LENGTH
        )
        portable = prepaid + F((hold_end - active) * IDLE, H) + call
        rows.append((regular, portable))
    high = [max(x) for x in zip(*rows, strict=True)]
    assert high == ([1184, 976] if n == 3 else [1406, 1198])
    # A last-slot failure forces a full paid chain through every prior
    # slot. Check the worst invoice against that lower bound independently.
    assert high[1] == prepaid + (n - 1) * STEP * IDLE // H + RESPONSE
    assert rows[0][1] == (948 if n == 3 else 1170)
    assert rows[1][1] == (932 if n == 3 else 1154)
    assert high[0] - LIMIT == (-16 if n == 3 else 206)
    print(
        "Continuous at $8, regular / funded seat, no loss, earlier loss, last loss",
        [[money(v) for v in rows[i]] for i in (0, 1, -1)],
    )
    # Find the maximum full-duration price of standby that is never used.
    # No sponsor credit. Preserve full $40 / $8 duty and standby when used.
    idle_hours = F(minutes - LENGTH, H)
    cap = min(
        (LIMIT - prepaid) * H / minutes,
        (LIMIT - prepaid - worked - RESPONSE) / idle_hours,
    )
    assert cap == (9 if n == 3 else F(285, 100))
    assert prepaid + worked + RESPONSE + idle_hours * cap == LIMIT
    print(
        "Idle hours if triggered / max rate / total at illustrative $2.50",
        int(idle_hours),
        money(cap),
        money(conditional[0] + idle_hours * F(5, 2)),
    )
    # Price every minute of one delayed loss through the booked tail. This
    # only checks paid capacity, not detection, authorization or transfer.
    rate = F(5, 2)
    amounts = []
    for age in range(LENGTH):
        remaining = LENGTH - age
        duty = max(0, 120 - age) + min(120, remaining)
        payment = F(duty * DUTY + (remaining - duty) * IDLE, H)
        amounts.append(prepaid + RESPONSE + payment + rate * F(minutes - remaining, H))
    assert max(amounts) == conditional[0] + idle_hours * rate <= LIMIT
    assert prepaid + rate * F(minutes, H) < max(amounts)
    # If the worker disappears after the start, the sponsor can cover only
    # remaining work. Price one response and all standby through acceptance.
    interrupted = [
        prepaid
        + RESPONSE
        + F(IDLE * ((minutes if i == n - 1 else cutoff) - LENGTH + age), H)
        for i in range(n)
        for age in range(1, min(LENGTH, cutoff - i * STEP))
    ]
    assert max(interrupted) == (1012 if n == 3 else 1234) - F(IDLE, H)
    print(
        "No failure, billed through last tail / worst later dropout",
        money(rows[0][0]),
        money(max(interrupted)),
    )
    # Stronger fee test with sponsor portability. Keep all 26/50 hours even
    # after a successful transfer. Budget every idle minute AND one callout,
    # so the bound still holds if the later failure is detected at the end.
    safe_rate = F((LIMIT - prepaid - RESPONSE) * H, minutes)
    if n == 6:
        assert safe_rate == F(644, 100)
    quote = F(640, 100)
    full = prepaid + RESPONSE + quote * F(minutes, H)
    activated = prepaid + RESPONSE + quote * idle_hours
    assert max(activated, prepaid + quote * F(minutes, H)) <= full <= LIMIT
    print(
        "Protected at $6.40 with portable funding, no-show / upper bound",
        money(activated),
        money(full),
    )


def verify_window(days):
    jobs = list(team.rotation())
    end = team.CUT + days * DAY
    targets = sorted(
        [
            j
            for j in jobs
            if j.role == "R" and team.CUT <= j.start - Q and j.start < end
        ],
        key=lambda j: j.start,
    )
    n = len(targets)
    assert n == 3 * days and targets[0].start == relief.START
    extras = [relief.booking(jobs, j) for j in targets]
    # Preserve the separate support/admin distinction. Check rest against
    # the longer assignment and capacity against support hours only.
    scheduled = [
        replace(j, end=j.end + H)
        if days == 2 and j.role == "S" and j.start == DAY + 240
        else j
        for j in jobs
    ]
    relief.verify_bookings(scheduled + extras, 35 + n)
    # Each alternate works until the next finishes briefing. Keep the final
    # one for the entire 10h if activated, even after the modeled transfer.
    chain = [
        replace(j, end=extras[i + 1].start) if i + 1 < n else j
        for i, j in enumerate(extras)
    ]
    relief.verify_bookings(scheduled + chain, 35 + n)
    lo, hi = chain[0].start, chain[-1].end
    print(days * 24, "hours | first through last standby (hours)", (hi - lo) // H)
    assert hi - lo == (n - 1) * STEP + LENGTH
    # A single extra is necessary and sufficient in every minute of the
    # union of potential lost assignments. Briefing never counts as cover.
    for t in range(lo, hi):
        assert any(j.start <= t < j.end for j in targets)
        assert sum(j.start <= t < j.end for j in chain) == 1
    for i, miss in enumerate(targets):
        split = [
            replace(j, start=max(miss.start, j.start), end=min(miss.end, j.end))
            for j in chain
            if j.start < miss.end and j.end > miss.start
        ]
        assert len(split) == (1 if i == n - 1 else 2)
        assert sum(j.end - j.start for j in split) == LENGTH
        if len(split) > 1:
            assert split[0].end == split[1].start == miss.start + STEP
            assert all(
                split[1].duty(t) for t in range(split[1].start - Q, split[1].start)
            )
        for t in range(miss.start, miss.end):
            (replacement,) = [j for j in split if j.start <= t < j.end]
            assert replacement.duty(t) == miss.duty(t)
        # At the 2nd break block the incoming substitute covers the cases
        # and the scheduled arrival stays spare. No one fills both roles.
        actual = split + [j for j in jobs if j != miss]
        with redirect_stdout(StringIO()):
            team.coverage(team.slice_jobs(actual, team.CUT, end), end)
            assert relief.replay(jobs, miss, extras[i], end) == RESPONSE * H
        duty, standby, charge = team.payroll(split, miss.start, miss.end)
        # Incoming briefings are already paid as part of the N fixed checks.
        assert duty == 240 + (len(split) - 1) * Q and standby == 360
        worked = F(charge, H) - (len(split) - 1) * CHECK
        assert worked == 208
    # Test a loss one minute after successful check-in on the first shift.
    # There is no recall. The two core responders remain on the roster.
    survivors = [(j.start, j.end) for j in jobs if j.role == "R" and j != targets[0]]
    survivors.append((lo, lo + 1))
    short = relief.exposure(survivors)
    assert short == (360, 239)
    assert relief.exposure(survivors + [(a.start, a.end) for a in chain]) == (0, 0)
    print(
        "Verified single no-shows",
        n,
        "x 2. One-minute late loss after release, no reserve / short in break blocks",
        short,
    )
    compare_invoices(n, worked, hi - lo, end - lo)
    workload = 912 + 2 * 120 + 120 + (days - 1) * 60 + 15 - 90 - (days - 1) * 60
    assert workload == 1197
    print("Founder minutes / headroom", workload, 1200 - workload)


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Run with assertions enabled")
    for days in (1, 2):
        verify_window(days)
