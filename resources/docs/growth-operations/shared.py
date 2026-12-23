"""Fictional 44-day F1 comparison. Run python3 -B shared.py. No input files or network."""

from collections import Counter, defaultdict
from dataclasses import dataclass
from datetime import timedelta
from fractions import Fraction
from itertools import pairwise
from math import ceil

from minimum import (
    BASE,
    DAY,
    DC,
    DUTY,
    END,
    FEB,
    HOUR,
    LIMIT,
    OFFER,
    STANDBY,
    START,
    instant,
)

Q = timedelta(minutes=15)
BEGIN = instant(START, 0)
STOP = instant(END + DAY, 0)
N = (STOP - BEGIN) // Q
CORE, RESERVE = "LBO", "RXDE"
CASH = BASE + 2 * 2
OPEN = OFFER - 26 * HOUR
CLOSE = OFFER + 49 * HOUR
BREAKS = {q: role for i, role in enumerate(CORE) for q in range(17 + 4 * i, 21 + 4 * i)}


@dataclass(frozen=True)
class Shift:
    role: str
    person: str
    start: int
    end: int


def roster(stagger):
    # Elapsed hours preserve rest at spring-forward. Clip edge shifts to the pilot.
    for i, q in enumerate(range(0, N, 32)):
        for role in CORE:
            yield Shift(role, f"{role}{i % 5}", q, min(q + 32, N))
    for i, q in enumerate(range(0, N, 48)):
        for role in "E" if stagger else RESERVE:
            yield Shift(role, f"{role}{i % 4}", q, min(q + 48, N))
    if stagger:
        # One reserve change every four hours. Earlier starts cover the first morning.
        for i in range(-2, ceil(N / 16)):
            q = i * 16
            yield Shift("RXD"[i % 3], f"P{i % 11}", max(0, q), min(q + 48, N))
    for i in range((END - START).days + 1):
        q = (instant(START + i * DAY, 16) - BEGIN) // Q
        yield Shift("S", f"S{i % 2}", q, q + 12)


def verify(stagger):
    shifts = list(roster(stagger))
    by_person, seats, briefing = defaultdict(list), defaultdict(dict), defaultdict(list)
    weekly = Counter()
    for s in shifts:
        by_person[s.person].append(s)
        # Assign the incoming briefing to the shift week, as in F1.
        week = ((BEGIN + s.start * Q).astimezone(DC).date() - START).days // 7
        weekly[s.person, week] += s.end - s.start + 1
        briefing[s.start - 1].append(s)
        for q in range(s.start, s.end):
            assert s.role not in seats[q]
            seats[q][s.role] = s.person
    rest = min(
        b.start - 1 - a.end
        for jobs in by_person.values()
        for a, b in pairwise(sorted(jobs, key=lambda s: s.start))
    )
    assert rest >= 127 and max(weekly.values()) <= 49 * 4
    assert max(v for (p, _), v in weekly.items() if p[0] in CORE) <= 165
    assert len(by_person) == (32 if stagger else 33)
    # A shift prevents a second booking during its briefing, duty and recovery.
    # Work with start times, so block the 32 hours following each shift.
    blocked = Counter(q for s in shifts for q in range(s.start, min(N, s.end + 128)))
    assert max(blocked.values()) == len(by_person)
    count, costs, peaks = Counter(), Counter(), Counter()
    ext_standby = Counter()
    for q in range(-1, N):
        t = BEGIN + q * Q
        people = list(seats[q].values()) + [s.person for s in briefing[q]]
        assert len(people) == len(set(people))  # includes relief and overlap
        peaks["overlap"] = max(peaks["overlap"], len(people))
        month = 2 if t.astimezone(DC).date() <= FEB else 3
        count["brief"] += len(briefing[q])
        start_month = (t + Q).astimezone(DC).month
        costs[start_month] += len(briefing[q]) * DUTY // 4
        if q == -1:
            continue
        local = t.astimezone(DC)
        support = 16 <= local.hour < 19
        active = support or OPEN <= t < CLOSE
        if active:
            count["checkins"] += 1
        assert set(seats[q]) == set(CORE + RESERVE + ("S" if support else ""))
        if OFFER - 24 * HOUR <= t < OFFER + 48 * HOUR:
            assert active
            count["protected"] += 1
        # Full 8h duty shifts only. One hour per relief includes both transfers.
        away = BREAKS.get(q % 32) if OPEN <= t < CLOSE - 3 * HOUR else None
        duty = set(CORE) if active else set()
        if support:
            duty.add("S")
        if away:
            sub = "X" if away == "O" else "R"
            duty.add(sub)
            count["relief"] += 1
            effective = (set(CORE) - {away}) | {sub}
            assert len({seats[q][role] for role in effective}) == 3
            if away in "LB" and q % 32 in (18, 19, 22, 23):
                count["no_spare"] += 1
                if OFFER <= t < OFFER + 48 * HOUR:
                    count["no_spare_open"] += 1
            if t == OFFER - timedelta(hours=5, minutes=30):
                # During lead relief, losing the backup leaves only one responder.
                assert away == "L" and len(effective & set("LR")) == 1
        if t == OFFER - Q:
            # A supplier collision is an absence. A reserve is not automatically assigned.
            occupied_elsewhere = {seats[q]["B"]}
            assert len({seats[q][r] for r in CORE} - occupied_elsewhere) == 2
            assert seats[q]["R"] not in occupied_elsewhere
        # Charge checks on standby explicitly when no incoming core briefing covers them.
        incoming = {s.role for s in briefing[q]}
        if not active and incoming and not incoming.intersection(CORE):
            duty.update(CORE)
            count["opening" if "S" in incoming else "reserve"] += 1
        standby = len(seats[q]) - len(duty)
        count["duty"] += len(duty)
        count["standby"] += standby
        assert "E" not in duty
        ext_standby[month] += (standby - 1) * STANDBY // 4
        costs[month] += (len(duty) * DUTY + standby * STANDBY) // 4
    assert count["protected"] == 288 and count["relief"] == 108
    assert count["no_spare"] == 36 and count["no_spare_open"] == 24
    assert count["checkins"] == 780 and count["opening"] == 10
    assert count["brief"] == len(shifts)
    duty, standby, brief = (Fraction(count[k], 4) for k in ("duty", "standby", "brief"))
    labor = sum(costs.values())
    checks = (count["opening"] + count["reserve"]) * 3 * (DUTY - STANDBY) // 4
    assert labor == DUTY * (duty + brief) + STANDBY * standby
    assert labor - checks - (20 if stagger else 0) == 91864
    print(
        len(by_person),
        "people, peak incl. handovers",
        peaks["overlap"],
        "min rest",
        rest / 4,
        "peak weekly",
        max(weekly.values()) / 4,
    )
    print(
        "Duty / standby / briefing",
        float(duty),
        float(standby),
        float(brief),
        "extra checks (opening, reserve)",
        count["opening"],
        count["reserve"],
    )
    print(
        "Feb / Mar",
        costs[2],
        costs[3],
        "labor",
        labor,
        "cash gap",
        labor + CASH - LIMIT,
    )
    return costs, ext_standby


def extra_relief():
    # Nine full duty shifts. A fifth extra person protects the modeled rest floor.
    until = {}
    starts = [OPEN + (8 * i) * HOUR + 17 * Q for i in range(9)]
    for i, t in enumerate(starts):
        person = i % 5
        if person in until:
            assert t - Q - until[person] >= 127 * Q
        until[person] = t + 2 * HOUR
        assert until[person] <= CLOSE
    standby = len(starts) * (2 * STANDBY + DUTY // 4)
    active = len(starts) * (2 * DUTY + DUTY // 4)
    assert (standby, active) == (234, 810)
    print("Optional five-person extra relief, standby / active", standby, active)


def compare(stagger):
    costs, ext_standby = verify(stagger)
    labor = sum(costs.values())
    tech = N * STANDBY // 4 + ceil(N / 48) * DUTY // 4
    external_idle = sum(ext_standby.values())
    paid = labor - tech - external_idle
    print(
        "Developer cost",
        tech,
        "external active + briefing",
        paid,
        "external idle",
        external_idle,
    )
    for share in (Fraction(1, 10), 0):
        invoice = paid + share * external_idle
        gap = CASH + tech + invoice - LIMIT
        feb_gap = CASH + costs[2] - (1 - share) * ext_standby[2] - LIMIT
        print(
            "Share of external standby",
            float(share),
            "invoice",
            float(invoice),
            "gap incl. engineering",
            float(gap),
            "Feb-only gap",
            float(feb_gap),
        )
        if share:
            assert gap == Fraction(541786 if stagger else 517478, 10)
            # An extra two vendor hours at duty rates, replacing discounted standby.
            print("Two-hour callout gap", float(gap + 2 * (DUTY - share * STANDBY)))


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Run with assertions enabled")
    # Average occupied or resting over an interior 24h cycle. Includes incoming briefing.
    bound = 3 * Fraction(40, 8) + 4 * Fraction(44, 12) + Fraction(35, 24)
    assert bound == Fraction(249, 8) and ceil(bound) == 32
    # Unstaggered, 33 mutually incompatible starts in a single 36h span.
    clique = [s for s in roster(False) if 12 * 4 <= s.start <= 48 * 4]
    assert len(clique) == 33 and min(s.end + 128 for s in clique) > 48 * 4
    compare(False)
    compare(True)
    extra_relief()
    # Hypothetical host pays the roster except one minute per core role at each check.
    # This is an invoice assumption only. All scheduled assignments stay intact.
    checks = 780 * 3 * DUTY // 60
    assert checks == 1560 and CASH + checks - LIMIT == 1114
    print("Host-backed check fee", checks, "gap", CASH + checks - LIMIT)
    peak = 762 + 7 * 15 + 45
    assert peak == 912 and peak < 20 * 60
    print(
        "Peak founder minutes",
        peak,
        "max fee",
        LIMIT - CASH,
        "per day",
        (LIMIT - CASH) / 44,
    )
