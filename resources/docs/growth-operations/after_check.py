"""Five fictional members. One relief loss after a good check. No external inputs."""

from collections import Counter
from dataclasses import dataclass, replace
from fractions import Fraction as F

import independent as team
import relief
from relief_cost import BASE, CHECK, DAY, DUTY, H, LIMIT, Q, RESPONSE, money

# Whole minutes from Thu Feb 18 noon DC. Intervals include start, exclude finish.
OLD = relief.START  # Thu 16:15
EARLY = Q  # Thu 12:15 with separate noon briefing
QUOTE = F(640, 100)
FIRM = F(580, 100)


@dataclass(frozen=True)
class Result:
    detected: int
    ready: int
    gap: int
    owner_gap: int
    missed: int
    case: str


def due_after(t):
    return t + (team.ALERT - t) % Q


def failure(j, t, delay, *, silent=True, first=EARLY, interval=Q):
    """One scheduled R slot is lost. A planned break without cover is held."""
    assert j.start < t < j.end and t > team.CUT
    # Last two hours: the older relief holds each case through the handback.
    # If the loss precedes a break, do not transfer a case to an absent person.
    case, back = "", None
    for name, offset in (("report", 495), ("appeal", 555)):
        if j.start + offset <= t < j.start + offset + 45:
            case, back = name, j.start + offset + 45
    detected = t + (-t) % interval if silent else t
    if back:
        # A missed review or required handback offer is itself a failure.
        # A pending offer still requires the recipient's explicit acceptance.
        detected = min(detected, due_after(t))
        if t <= back - 5:
            detected = min(detected, back - 5)
    ready = max(first, detected + delay)
    gap = max(0, min(j.end, ready) - t)
    # Count only a verified takeover. For case gap assume actual acceptance at
    # the earlier of verified recovery and the planned return. Never time out
    # a transfer into success. Denied authority is a separate failed test.
    owner_end = min(back, ready) if back else t
    missed = len(range(due_after(t), owner_end, Q))
    assert 0 <= owner_end - t <= gap and 0 <= detected - t < Q and missed <= 1
    return Result(detected, ready, gap, owner_end - t, missed, case)


def roster(days):
    end = team.CUT + days * DAY
    jobs = list(team.rotation())
    members = sorted(
        [j for j in team.slice_jobs(jobs, team.CUT, end) if j.role == "R"],
        key=lambda j: j.start,
    )
    assert members[0].start < team.CUT and len(members) == 3 * days + 1
    upcoming = members[1:]
    extras = [relief.booking(jobs, j) for j in upcoming]
    chain = [
        replace(
            j,
            start=EARLY if i == 0 else j.start,
            end=extras[i + 1].start if i + 1 < len(extras) else j.end,
        )
        for i, j in enumerate(extras)
    ]
    extended = [
        replace(j, end=j.end + H)
        if days == 2 and j.role == "S" and j.start == DAY + 240
        else j
        for j in jobs
    ]
    relief.verify_bookings(extended + chain, 35 + len(chain))
    assert chain[0].end - chain[0].start == 12 * H
    # Alternate check at 16:00 occurs in the existing assignment. No second
    # duty or assumed recall. Ignore incoming briefings as coverage.
    tail = chain[-1].end
    assert tail - end == 330 and tail - EARLY == (30 if days == 1 else 54) * H
    for t in range(team.CUT, tail):
        assigned = [j.name for j in chain if j.start <= t < j.end]
        assert len(assigned) == 1
        assert not any(j.name in assigned and j.start - Q <= t < j.end for j in jobs)
    assert all(
        not (a.start < b.end and b.start < a.end)
        for i, a in enumerate(chain)
        for b in chain[i + 1 :]
    )
    # Every loss is keyed to a shift, since R6 returns on Saturday.
    events = [
        (j, t)
        for j in members
        for t in range(max(team.CUT, j.start) + 1, min(j.end, end))
    ]
    assert len(events) == (1796 if days == 1 else 3593)
    assert sum(j.start < team.CUT for j, t in events) == 329
    return end, tail, events


def coverage(events, end):
    rounds = range(team.ALERT + Q, end, Q)
    assert all(t in rounds for t in team.DUE_AT)
    print(
        "Review rounds",
        len(rounds),
        "unresolved at transfer",
        *(team.duration(end - d) for d in team.DUE_AT),
    )
    for silent, delay in [(False, 0), (False, 2), (True, 2), (True, 5)]:
        results = [failure(j, t, delay, silent=silent) for j, t in events]
        # No relief owns a case at the two original deadlines.
        assert not any(
            r.case and t <= d < t + r.owner_gap
            for ((j, t), r) in zip(events, results, strict=True)
            for d in team.DUE_AT
        )
        maxima = (max(r.gap for r in results), max(r.owner_gap for r in results))
        assert maxima == ((14 + delay, 13 + delay) if silent else (delay, delay))
        missed = Counter(r.case for r in results if r.missed)
        days = (end - team.CUT) // DAY
        per_case = 96 if silent else 18 if delay else 0
        assert missed["report"] == missed["appeal"] == per_case * days
        print(
            "Silent" if silent else "Known",
            delay,
            "min; max slot / case min",
            maxima,
            "losses missing one review",
            dict(missed),
        )
    frequent = [failure(j, t, 2, interval=5) for j, t in events]
    # A 16:36 loss lies between reviews, giving 4m to detection plus 2m.
    assert max(r.gap for r in frequent) == max(r.owner_gap for r in frequent) == 6
    assert sum(r.missed for r in frequent) == 84 * days
    print(
        "Five-minute checks, two-minute verification, missed reviews",
        sum(r.missed for r in frequent),
    )
    before = [(j, t) for j, t in events if j.start < team.CUT]
    assert max(failure(j, t, 0, silent=False, first=OLD).gap for j, t in before) == 209
    for t in (46, 256, 376, 752, 812, 851):
        j = next(
            j for j, k in events if k == t and j.start == (-225 if t == 46 else 255)
        )
        r = failure(j, t, 2)
        print("Thu noon +", t, r)
        if t in (752, 812):
            assert (r.detected - t, r.owner_gap, r.missed) == (13, 15, 1)
            assert not failure(j, t, 2, silent=False).missed
        elif t == 851:
            # Pending handback at 02:11. Assume a real acceptance at 02:15.
            assert r.case == "appeal" and r.owner_gap == 4 and r.missed == 0
            # A pending transfer that nobody accepts cannot be treated as a
            # completed handback. Test no reassignment through 02:16.
            assert j.end - 5 < t < j.end and due_after(t) == j.end + 1
            assert list(range(due_after(t), j.end + 2, Q)) == [856]
    # If the shared alternate never gains access, a 16:16 loss leaves all
    # the middle six hours unprotected, plus 239 minutes short in the blocks.
    assert relief.exposure([(-225, 375), (255, 256), (735, 1335)]) == (360, 239)


def pricing(days, end, tail, events):
    # Transferable funding only follows time actually worked by the substitute.
    # Keep the additional 16:00-16:15 check fully paid even if already active.
    fixed = BASE + 3 * days * CHECK + RESPONSE

    def bill(rate, minutes, early):
        return (
            fixed + (CHECK if early else 0) + rate * F(minutes - (Q if early else 0), H)
        )

    def idle(j, r, release):
        # Last relief loss retains full final assignment. If earlier, bill to
        # verified succession only in the explicit release sensitivity.
        through = end if release and j.end <= end else tail
        used = max(0, j.end - r.ready)
        duplicate = max(0, min(j.end, OLD) - max(r.ready, OLD - Q))
        return through - EARLY - used + duplicate

    assert tail - end == 330
    assert bill(QUOTE, tail - EARLY, True) == (F("1048.40") if days == 1 else 1232)
    full = bill(F(8), tail - EARLY, True)
    limit = bill(FIRM, tail - EARLY, True)
    assert limit == (F("1030.55") if days == 1 else F("1199.75"))
    print("Old 16:15 start at 6.40", money(bill(QUOTE, tail - OLD, False)))
    print(
        "Early full bounds 8 / 6.40 / 5.80",
        money(full),
        money(bill(QUOTE, tail - EARLY, True)),
        money(limit),
    )
    for delay in (2, 5):
        values = [(j, failure(j, t, delay)) for j, t in events]
        whole = max(idle(j, r, False) for j, r in values)
        released = max(idle(j, r, True) for j, r in values)
        assert whole == tail - EARLY
        assert released == end - EARLY + delay
        print(
            delay,
            "min, verified release, 8 / 6.40",
            money(bill(F(8), released, True)),
            money(bill(QUOTE, released, True)),
        )
    max_rate = F((LIMIT - fixed - CHECK) * H, tail - EARLY - Q)
    print("Max per idle hour, rounded down", money(F(max_rate * 100 // 1, 100)))
    if days == 2:
        assert bill(F("5.81"), tail - EARLY, True) > LIMIT
    # No funding transfer: reserve the entire missing ten-hour shift, four
    # hours of duty and six on standby. Replacing even a portion costs more
    # than the illustration's $2.50 idle fee. This is a conservative ceiling.
    uncredited = 4 * DUTY + 6 * team.plan.STANDBY
    without_credit = bill(F(5, 2), tail - EARLY - 10 * H, True) + uncredited
    assert without_credit == (F("1115.375") if days == 1 else F("1205.375"))
    print(
        "Without transferable funds, $2.50 full replacement ceiling",
        money(without_credit),
    )
    assert bill(QUOTE, end - EARLY + 30, True) <= LIMIT
    if days == 2:
        assert bill(QUOTE, end - EARLY + 30, True) == LIMIT
        assert bill(QUOTE, end - EARLY + 31, True) > LIMIT
    raw = 912 + 240 + 120 + (days - 1) * 60 + 15
    final = raw - 90 - (days - 1) * 60
    assert final == 1197 and final + 15 == 1212
    print("Founder before and after", team.duration(raw), team.duration(final))


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Run with assertions enabled")
    for days in (1, 2):
        end, tail, events = roster(days)
        print(days * 24, "hours | shift-minute losses", len(events))
        coverage(events, end)
        pricing(days, end, tail, events)
