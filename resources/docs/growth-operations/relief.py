"""Fictional relief no-show after loss of the primary DC host. No external inputs."""

from collections import Counter, defaultdict
from contextlib import redirect_stdout
from dataclasses import replace
from io import StringIO
from itertools import pairwise

import independent as team
from independent import (
    ALERT,
    BEGIN,
    CUT,
    DAY,
    DUE_AT,
    HOUR,
    Q,
    REST,
    WEEK,
    duration,
    plan,
    usd,
)

# All times are minutes from Thursday noon. All charges are dollar-minutes.
BRIEF = 240
START = BRIEF + Q
SPAN = 10 * HOUR
GAP = (START + 120, START + 480)
HOLD = Q * plan.DUTY + SPAN * plan.STANDBY
PREMIUM = plan.DUTY - plan.STANDBY


def verify_bookings(jobs, count):
    """Check actual availability with all retained people AND paid alternates."""
    by_person, weekly = defaultdict(list), Counter()
    for j in jobs:
        by_person[j.name].append(j)
        assert j.end - j.start <= 12 * HOUR
        weekly[j.name, (j.start - BEGIN) // WEEK] += j.end - j.start + Q
    assert len(by_person) == count and max(weekly.values()) <= 49 * HOUR
    for shifts in by_person.values():
        for a, b in pairwise(sorted(shifts, key=lambda j: j.start)):
            assert b.start - Q - a.end >= REST


def exposure(intervals):
    """Measure separate defects. A briefing never supplies relief."""
    empty, short = [], []
    for t in range(START, START + SPAN):
        available = sum(a <= t < b for a, b in intervals)
        if GAP[0] <= t < GAP[1]:
            if available < 1:
                empty.append(t)
        elif available < 2:
            short.append(t)
    return len(empty), len(short)


def compare(jobs):
    # Remove Thursday R1. Preserve both overlapping 2h blocks as well as
    # 6h on protected standby between them, including the midnight briefing.
    before, after = sorted(
        (j.start, j.end)
        for j in jobs
        if j.role == "R"
        and j.start != START
        and j.start < START + SPAN
        and j.end > START
    )
    assert (before, after) == ((-225, 375), (735, 1335))
    neighbors = [before, after]
    trials = {
        "Absent": (neighbors, (360, 240)),
        "Only the six hours": (neighbors + [GAP], (0, 240)),
        "Both neighbors at 12h": (
            [(before[0], before[0] + 720), (after[1] - 720, after[1])],
            (120, 240),
        ),
        "Briefing five minutes late": (neighbors + [(START + 5, START + SPAN)], (0, 5)),
        "Released at midnight": (neighbors + [(START, 720)], (15, 120)),
        "Released at 00:15": (neighbors + [(START, 735)], (0, 120)),
        "Full ten hours": (neighbors + [(START, START + SPAN)], (0, 0)),
    }
    for label, (intervals, expected) in trials.items():
        gaps = exposure(intervals)
        assert gaps == expected
        print(label, "minutes short in standby / break blocks", *gaps)
    # Test every earlier whole-minute release, holding the replacement start fixed.
    assert [
        t
        for t in range(START, START + SPAN + 1)
        if exposure(neighbors + [(START, t)]) == (0, 0)
    ] == [855]
    assert sum(GAP[0] <= t < GAP[1] for t in range(ALERT + Q, 855, Q)) == 24


def booking(jobs, original):
    """No one else can take the assignment on top of existing shifts and rest."""
    people = {j.name for j in jobs}
    blocked = {
        j.name
        for j in jobs
        if j.start - Q < original.end + REST and j.end + REST > original.start - Q
    }
    assert len(people) == 35 and people == blocked
    return replace(original, name=f"extra-{original.start}")


def replay(jobs, original, alternate, end):
    work = [j for j in jobs if j != original] + [alternate]
    window = team.slice_jobs(work, CUT, end)
    # Keep the same minute-level cases, handbacks and scheduled breaks.
    details = StringIO()
    with redirect_stdout(details):
        team.coverage(window, end)
    assert original not in window
    rounds = list(range(ALERT + Q, end, Q))
    assert len(rounds) == (end - CUT) // Q and set(DUE_AT) <= set(rounds)
    assert rounds[-1] == end - 14
    if original.start == START:
        assert len({j.name for j in window}) == (26 if end == CUT + DAY else 35)
        # R6 covers the evening breaks. The substitute covers both overnight,
        # including each handback, with R2 available throughout.
        for t in range(START, START + SPAN):
            relief = sorted(
                (j for j in window if j.role == "R" and j.start <= t < j.end),
                key=lambda j: j.start,
            )
            assert alternate in relief
            if t < GAP[0]:
                assert relief[0].name == "R6" and relief[1] == alternate
            elif t < GAP[1]:
                assert relief == [alternate]
            else:
                assert relief[0] == alternate and relief[1].name == "R2"
        # The replacement takes one case at a time during the second block.
        for start in (750, 810):
            assert all(alternate.duty(t) for t in range(start - Q, start + 45))
            assert [t for t in rounds if start <= t < start + 45] == [
                start + 1,
                start + 16,
                start + 31,
            ]
        assert 856 in rounds  # Next review 02:16.
        print(details.getvalue().splitlines()[0])
        gaps = exposure([(j.start, j.end) for j in window if j.role == "R"])
        assert gaps == (0, 0)
        print("Replacement replay, standby / break block gap minutes", *gaps)
    # One additional hour for the independent Developer and delegate, who
    # were on standby at the failed briefing. Never pay their base rate twice.
    check = original.start - Q
    for t in range(check, check + HOUR):
        responders = [j for j in window if j.role in "ED" and j.start <= t < j.end]
        assert len(responders) == 2 and all(not j.duty(t) for j in responders)
    return 2 * HOUR * PREMIUM


def run(jobs, days):
    end = CUT + days * DAY
    window = team.slice_jobs(jobs, CUT, end)
    targets = sorted(
        [j for j in window if j.role == "R" and j.start - Q >= CUT],
        key=lambda j: j.start,
    )
    assert len(targets) == 3 * days and targets[0].start == START
    extras = [booking(jobs, j) for j in targets]
    extended = [
        replace(j, end=j.end + HOUR)
        if days == 2 and j.role == "S" and j.start == DAY + 240
        else j
        for j in jobs
    ]
    verify_bookings(extended + extras[:1], 36)
    verify_bookings(extended + extras, 35 + len(extras))
    assert team.floor(extras) == len(extras)
    assert team.floor(window + extras[:1]) == (27 if days == 1 else 36)
    # Purchase each reserved slot in full even when it crosses final handover.
    # Replace the absent person for coverage only. No absence credit for payroll.
    for missed, extra in zip(targets, extras, strict=True):
        # The Friday admin hour blocks the worker for rest purposes only.
        # It supplies no queue coverage after 19:00.
        callout = replay(jobs, missed, extra, end)
        paid = team.payroll([extra], extra.start - Q, extra.end)
        assert paid == (255, 360, 218 * HOUR)
        assert callout == 64 * HOUR and HOLD == 90 * HOUR
    print(
        days * 24,
        "hours: single-absence replays",
        len(targets),
        "late if still open",
        *(duration(end - t) for t in DUE_AT),
    )
    # Reconcile the previous time and cash model before adding the failure.
    with redirect_stdout(StringIO()):
        base = team.scenario(jobs, days)
    admin = (days - 1) * HOUR
    assert (
        base
        == team.payroll(window, CUT, end)[2] + 8 * Q * plan.DUTY + admin * plan.DUTY
    )
    raw = 15 * HOUR + 12 + 2 * 120 + 120 + admin + 15
    adjusted = raw - 90 - admin
    assert adjusted == 1197 and adjusted + 15 - 20 * HOUR == 12
    print(
        "Founder before / after / spare",
        duration(raw),
        duration(adjusted),
        duration(1200 - adjusted),
    )
    prior = team.slice_jobs(jobs, BEGIN, CUT)
    readiness = team.payroll(prior, min(j.start - Q for j in prior), CUT)[2]
    cash = plan.CASH * HOUR
    reserve = (4650 if days == 1 else 9156) * HOUR
    threshold = (plan.LIMIT * HOUR - cash - paid[2] - callout) // (len(targets) - 1)
    assert threshold == (4920 if days == 1 else 1968)
    print("If base sponsored, ceiling per unused booking", usd(threshold))
    for name, amount in [
        ("Replacement only", paid[2]),
        ("One booking incl. callout", paid[2] + callout),
        ("Guard all starts, one used", paid[2] + callout + (len(targets) - 1) * HOLD),
    ]:
        need = base + amount
        total = cash + need
        print(
            name,
            "extra / post-loss / total / over cap / reserve short / incl. readiness / only extra charged",
            *(
                usd(x)
                for x in (
                    amount,
                    need,
                    total,
                    total - plan.LIMIT * HOUR,
                    need - reserve,
                    total + readiness,
                    cash + amount,
                )
            ),
        )
    assert base + paid[2] + callout == (4921 if days == 1 else 9447) * HOUR + 36


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Run with assertions enabled")
    jobs = list(team.rotation())
    compare(jobs)
    for days in (1, 2):
        run(jobs, days)
