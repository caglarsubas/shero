"""Offline rehearsal of independent DC coverage. Integer minutes from Thu noon."""

from collections import Counter, defaultdict
from dataclasses import dataclass
from itertools import pairwise

from no_notice import DAY, DUE, HOUR, LOSS, LUNCH, MINUTE, duration, plan, usd

Q = 15
REST = 31 * HOUR + 45
NOON = LOSS - 45 * MINUTE
CUT = (LOSS - NOON) // MINUTE
ALERT = (LUNCH - NOON) // MINUTE
DUE_AT = tuple((t - NOON) // MINUTE for t in DUE)
BEGIN = (plan.BEGIN - NOON) // MINUTE
WEEK = 7 * DAY
assert (ALERT, CUT, DUE_AT) == (31, 45, (91, 1471))


@dataclass(frozen=True)
class Job:
    role: str
    name: str
    start: int
    end: int

    def duty(self, t):
        age = t - self.start
        assert -Q <= age < self.end - self.start
        if age < 0 or self.role in "LBOS":
            return True
        # R works both 2h break blocks. X covers one operator break plus
        # handovers. E, D and R activate together on the initial alert.
        if self.role == "R" and (age < 120 or age >= 480):
            return True
        if self.role == "X":
            return 375 <= t % 480 < 435
        return self.role in "RED" and ALERT <= t < ALERT + HOUR


def rotation():
    # Minutes from noon, repeat interval, length, number of distinct people.
    for role, offset, step, length, size in [
        ("L", 0, 480, 480, 5),
        ("B", 0, 480, 480, 5),
        ("O", 0, 480, 480, 5),
        ("X", 0, 720, 720, 4),
        ("E", 0, 720, 720, 4),
        ("D", 0, 720, 720, 4),
        ("R", 255, 480, 600, 6),
        ("S", 240, DAY, 180, 2),
    ]:
        for i in range(-45, 46):
            start = offset + i * step
            yield Job(role, f"{role}{1 + i % size}", start, start + length)


def verify_rest(jobs):
    staff = defaultdict(list)
    hours = Counter()
    for j in jobs:
        staff[j.name].append(j)
        hours[j.name, (j.start - BEGIN) // WEEK] += j.end - j.start + Q
        assert j.end - j.start <= 12 * HOUR
    shortest = min(
        b.start - Q - a.end for shifts in staff.values() for a, b in pairwise(shifts)
    )
    assert shortest >= REST and len(staff) == 35
    assert max(hours.values()) == 49 * HOUR
    assert max(m for (p, _), m in hours.items() if p[0] in "LBO") <= 41 * HOUR + 15
    print(
        "Pool, rest, highest week",
        len(staff),
        duration(shortest),
        duration(max(hours.values())),
    )


def slice_jobs(jobs, start, end):
    return [j for j in jobs if j.start < end and j.end > start]


def floor(window):
    # A person on shift or still taking 31h45 rest cannot start the next
    # briefing. Simultaneous blocked intervals give a lower bound even with
    # cross-training. Distinct IDs supply the constructive upper bound.
    events = Counter()
    for j in window:
        events[j.start - Q] += 1
        events[j.end + REST] -= 1
    peak = busy = 0
    for t in sorted(events):
        busy += events[t]
        peak = max(peak, busy)
    assert busy == 0
    return peak


def all_starts(jobs, days):
    # Ten days repeat every staff ID, start time and relief assignment.
    candidates = slice_jobs(jobs, 0, 12 * DAY)
    sizes = Counter()
    for t in range(10 * DAY):
        window = slice_jobs(candidates, t, t + days * DAY)
        sizes[len({j.name for j in window})] += 1
    print("Distinct people across 14,400 minute starts", sorted(sizes.items()))
    assert (min(sizes), max(sizes)) == ((20, 28) if days == 1 else (35, 35))
    # A mid-break loss also overlaps two ordinary support shifts in 24h.
    worst = slice_jobs(jobs, 270, 270 + days * DAY)
    assert floor(worst) == max(sizes)


def payroll(window, start, end):
    # Charge each paid minute, including briefings. Exclude the departing host.
    duty = standby = 0
    for j in window:
        for t in range(max(start, j.start - Q), min(end, j.end)):
            if j.duty(t):
                duty += 1
            else:
                standby += 1
    return duty, standby, duty * plan.DUTY + standby * plan.STANDBY


def coverage(window, end):
    present = defaultdict(list)
    for j in window:
        for t in range(max(CUT - Q, j.start - Q), min(end, j.end)):
            present[t].append(j)
    pair = None
    transfers = breaks = rounds = 0
    peak = 0
    # Check the same two staff are present at receipt, loss and first review.
    for r in "LB":
        assert any(
            j.role == r and j.start <= ALERT and j.end > ALERT + Q for j in window
        )
    for t in range(CUT, end):
        age = t % 480
        row = present[t]
        peak = max(peak, len(row))
        assert len(row) == len({j.name for j in row})
        active = {j.role: j for j in row if j.start <= t and j.role != "R"}
        relief = sorted(
            [j for j in row if j.start <= t and j.role == "R"], key=lambda j: j.start
        )
        assert len(relief) == 1 + (255 <= age < 375)
        assert set(active) == set("LBOXED" + ("S" if 240 <= t % DAY < 420 else ""))
        if t == CUT:
            assert len(row) == 7 and sum(j.duty(t) for j in row) == 6
            assert {j.role for j in row if j.duty(t)} == set("LBORED")
        # Relief takes the lead and backup cases sequentially through each
        # 15-minute handback. The second relief person is never a case owner.
        a, b, o = (active[r] for r in "LBO")
        if 270 <= age < 315:
            a = relief[0]
        if 330 <= age < 375:
            b = relief[0]
        if 390 <= age < 435:
            o = active["X"]
        assert len({a, b, o}) == 3 and all(j.duty(t) for j in (a, b, o))
        for who, start in zip("LBO", (270, 330, 390)):
            if start <= age < start + 30:
                assert active[who] not in {a, b, o}
        # One trained reserve survives both the breaks and their handbacks.
        assert any(r not in (a, b) for r in relief)
        if 255 <= age < 375:
            assert all(j.duty(t) for j in relief)
            assert relief[1] not in {a, b}
        breaks += age in (270, 330, 390)
        if pair:
            for old, new in zip(pair, (a, b)):
                if old != new:
                    transfers += 1
                    # Brief or return for the full overlap. Offer at -5, accept
                    # by transfer. A review due in the overlap stays with old.
                    assert all(
                        old in present[m]
                        and new in present[m]
                        and old.duty(m)
                        and new.duty(m)
                        for m in range(t - Q, t)
                    )
                    assert not any(t - 5 <= d < t for d in DUE_AT)
        pair = (a, b)
        rounds += (t - ALERT) % Q == 0
    days = (end - CUT) // DAY
    assert (breaks, rounds, transfers, peak) == (days * 9, days * 96, days * 18, 13)
    assert all(CUT < d < end for d in DUE_AT)
    print(
        "Peak incl. briefing, breaks, internal case transfers, two-case rounds",
        peak,
        breaks,
        transfers,
        rounds,
    )
    # Host-owned cases with both incoming credentials delayed vs preassigned
    # independent owners. These count opportunities, never resolutions.
    for gap, misses in [(0, 0), (2, 1), (end - CUT, days * 96)]:
        lost = sum(t < CUT + gap for t in range(ALERT + Q, end, Q))
        assert lost == misses
    last_review = max(range(ALERT + Q, end, Q))
    assert len(present[end - 1]) == 7 and end - Q < last_review < end - 5
    assert last_review + Q == end + 1
    # A delayed final handoff requires continued coverage by the same team.
    assert all(j.end >= end + Q for j in present[end - 1])
    print("If unresolved, late at handover", *[duration(end - d) for d in DUE_AT])


def denied_relief(jobs):
    # Deny the Thu 16:00 briefing. The incumbent cannot be extended by
    # assumption. Count the uncovered reserve, with the two core staff intact.
    pool = [j for j in jobs if j.role == "R" and j.start != 255]
    missing = [
        t for t in range(240, 736) if not any(j.start <= t < j.end for j in pool)
    ]
    assert missing == list(range(375, 735))
    assert sum(j.start <= CUT < j.end and j.role in "LB" for j in jobs) == 2
    substitute = Job("R", "external", 255, 855)
    assert substitute.name not in {j.name for j in jobs}
    assert all(
        sum(j.start <= t < j.end for j in pool + [substitute])
        == 1 + (255 <= t % 480 < 375)
        for t in range(255, 855)
    )
    hold = Q * plan.DUTY + 600 * plan.STANDBY
    active = payroll([substitute], 240, 855)[2]
    assert (hold, active) == (90 * HOUR, 218 * HOUR)
    print(
        "Denied relief: Thu 18:15 to Fri 00:15 without reserve", duration(len(missing))
    )
    print(
        "One extra relief person for that failure, held / used", usd(hold), usd(active)
    )


def scenario(jobs, days):
    end = CUT + days * DAY
    window = slice_jobs(jobs, CUT, end)
    workers = {j.name for j in window}
    assert len(workers) == floor(window) == (26 if days == 1 else 35)
    print(
        days * 24,
        "hours, minimum",
        len(workers),
        sorted(Counter(p[0] for p in workers).items()),
    )
    coverage(window, end)
    all_starts(jobs, days)
    duty, standby, pay = payroll(window, CUT, end)
    # Standby rates convert to duty once on alert. Charge the successor's
    # existing eight noon roles for a 15-minute briefing in both scenarios.
    transfer = 8 * Q * plan.DUTY
    admin = (days - 1) * HOUR
    raw = 15 * HOUR + 12 + 2 * 120 + 120 + admin
    if admin:
        # Friday support can do back office only AFTER the support window.
        support = next(j for j in window if j.role == "S" and j.start == DAY + 240)
        assert support.end == DAY + 420 and support.end + admin < end
        extended = Job("S", support.name, support.start, support.end + admin)
        amended = [extended if j == support else j for j in jobs]
        verify_rest(amended)
        assert floor(slice_jobs(amended, CUT, end)) == 35
    assert raw - 90 - admin == 19 * HOUR + 42
    need = pay + transfer + admin * plan.DUTY
    assert duty + standby == days * (181 * HOUR + 45)
    assert pay == 4486 * days * HOUR + (DUE_AT[0] - CUT) * 3 * (
        plan.DUTY - plan.STANDBY
    )
    print(
        "Founder, deferred, assisted",
        *(duration(t) for t in (raw, raw - 90, raw - 90 - admin)),
    )
    print(
        "Duty incl. briefs, standby, pay", duration(duty), duration(standby), usd(pay)
    )
    delta = need - (4650 if days == 1 else 9156) * HOUR
    assert delta == (-624 if days == 1 else 576)
    print(
        "Bridge / with $754 / over cap / prior reserve",
        *(
            usd(v)
            for v in (
                need,
                need + plan.CASH * HOUR,
                need - (plan.LIMIT - plan.CASH) * HOUR,
            )
        ),
        usd(abs(delta)),
        "short" if delta > 0 else "left",
    )
    return need


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Run with assertions enabled")
    jobs = list(rotation())
    verify_rest(jobs)
    denied_relief(jobs)
    # Charge in-progress shifts in full from their first briefings on Feb 7.
    prior = slice_jobs(jobs, BEGIN, CUT)
    readiness = payroll(prior, min(j.start - Q for j in prior), CUT)[2]
    assert readiness == 47958 * HOUR + 24
    print("Independent preparation before loss", usd(readiness))
    for days in (1, 2):
        need = scenario(jobs, days)
        print(
            "Preparation + bridge + $754 / over cap",
            usd(readiness + need + plan.CASH * HOUR),
            usd(readiness + need + (plan.CASH - plan.LIMIT) * HOUR),
        )
