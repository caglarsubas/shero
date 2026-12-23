"""Synthetic F1 coverage comparison. Reads only the local fictional rehearsal and rosters."""

import json
from collections import Counter, defaultdict
from contextlib import redirect_stdout
from datetime import date, datetime
from io import StringIO
from itertools import pairwise
from pathlib import Path

import f1_rehearsal as old
from f1_drill import (
    DAY,
    DC,
    FEB_END,
    HOUR,
    Q,
    START,
    extra_cover,
    instant,
    price_checks,
    replay,
)
from f1_rehearsal import M, WED, minutes, slot


BEGIN = instant(START)
END = instant(FEB_END + DAY)
CUTOFF = instant(date(2027, 3, 29))
WEDNESDAYS = [WED + i * 7 * DAY for i in (-1, 0, 1)]
REST = 31.75 * HOUR
ENGINEERS = ("K4-E", "K2-E", "K1-E", "K3-E")
# Elapsed hours from Monday. The Wednesday morning shift ends at 20:00.
STARTS = (0, 12, 24, 32, 44, 56, 65.5, 76, 88, 100, 108, 120, 132, 144, 156, 168)


def quarters(a, b):
    assert not (b - a) % Q
    return (a + i * Q for i in range((b - a) // Q))


def blocks(windows):
    return [
        (s, s + 2 * HOUR, name) for s, name in windows.items() if s - Q not in windows
    ]


def candidates(windows, day):
    """Shortest possible extension of each existing T assignment, retaining all its old hours."""
    early, late = instant(day, 12, 15), instant(day, 20)
    duty = blocks(windows)
    assert len(duty) == 27
    # A separate assignment for one of the five would breach rest or overlap.
    for who in set(windows.values()):
        assert any(
            a - Q < late + REST and b + REST > early - Q for a, b, p in duty if p == who
        )
    winners = []
    for s, e, who in duty:
        if who == windows[early]:
            continue  # Cannot count the responder already covering the break twice.
        start, end = min(s, early), max(e, late)
        if end - start > 12 * HOUR:
            continue
        others = [(a, b) for a, b, p in duty if p == who and a != s]
        if all(b + REST <= start - Q or end + REST <= a - Q for a, b in others):
            winners.append((who, s, (end - start - (e - s)) / HOUR))
    assert len(winners) == 1 and winners[0][1] == instant(day, 20, 15)
    return winners[0]


def schedule(grid, windows, protect, engineering, thursday):
    """Build occupied quarters, including briefings, without reusing off-duty or standby seats."""
    called, technical, ready = defaultdict(set), defaultdict(set), defaultdict(set)
    jobs, weekly = defaultdict(list), Counter()
    hours = Counter()
    for t, s in grid.items():
        for role, who in s.staff.items():
            if role != "E":
                called[t].add(who)

    def book(who, start, end, active, prep=()):
        assert BEGIN <= start < end <= CUTOFF and end - start <= 12 * HOUR
        week = (start.astimezone(DC).date() - START).days // 7
        weekly[who, week] += (end - start) / HOUR + 0.25
        jobs[who].append((start - Q, end))
        if start > BEGIN and not grid[start - Q].duty:
            # No additional off-hours checks outside an already paid change.
            assert any(grid[start].staff[k] != grid[start - Q].staff[k] for k in "LR")
        for t in quarters(start - Q, end):
            assert who not in called[t], (who, t)
            called[t].add(who)
            paid = t < start or t in prep or any(a <= t < b for a, b in active)
            if start < END:
                hours["duty" if paid else "standby"] += 0.25
            if t >= start:
                if who in ENGINEERS:
                    technical[t].add(who)
                elif paid and t not in prep:
                    ready[t].add(who)

    for s, e, who in blocks(windows):
        day = s.astimezone(DC).date()
        if protect and day in WEDNESDAYS and s == instant(day, 20, 15):
            assert (who, s, 8) == candidates(windows, day)
            start = instant(day, 12, 15)
            book(
                who,
                start,
                e,
                [(start, start + HOUR), (instant(day, 17, 30), e)],
                prep=(instant(day, 17, 15), instant(day, 20)),
            )
        elif thursday and day - DAY in WEDNESDAYS and s == instant(day, 4, 15):
            end = instant(day, 13, 15)
            book(
                who,
                s,
                end,
                [(s, e), (instant(day, 12, 15), end)],
                prep=(instant(day, 12),),
            )
        else:
            book(who, s, e, [(s, e)])

    if engineering:
        # An extra standalone shift would conflict with each engineer's old rota.
        for day in WEDNESDAYS:
            begin, end = instant(day, 17, 15), instant(day, 20)
            assert set(ENGINEERS) == {
                grid[t].staff["E"] for t in quarters(begin - REST, end + REST + Q)
            }
        index = 0
        for week in range(3):
            monday = BEGIN + 7 * week * DAY
            for hour, next_hour in pairwise(STARTS):
                start = monday + hour * HOUR
                end = monday + (68 if hour == 56 else next_hour) * HOUR
                active = [(start, monday + 68 * HOUR)] if hour == 65.5 else []
                book(ENGINEERS[index % 4], start, end, active)
                index += 1
        assert index == 45 and index == 3 * 15
        start = END
        while start < CUTOFF:
            end = min(CUTOFF, start + 12 * HOUR)
            book(ENGINEERS[index % 4], start, end, [])
            start, index = end, index + 1
    else:
        for t in quarters(BEGIN, CUTOFF):
            if t == BEGIN or grid[t - Q].staff["E"] != grid[t].staff["E"]:
                book(grid[t].staff["E"], t, min(t + 12 * HOUR, CUTOFF), [])

    rest = min(
        b[0] - a[1]
        for intervals in jobs.values()
        for a, b in pairwise(sorted(intervals))
    )
    assert rest >= REST and max(weekly.values()) <= 49
    assert len(set().union(*called.values())) == 38
    assert len(grid) == 4700 and all(technical[t] for t in grid)
    assert all(who in ready[t] for t, who in windows.items())
    assert sum(len(v) - 1 for v in technical.values()) == (30 if engineering else 0)
    for t, s in grid.items():
        assert ready[t].isdisjoint(s.staff.values()) and ready[t].isdisjoint(
            technical[t]
        )
        assert len(s.responders() | ready[t]) >= 3
    assert len({t for t in grid if t < END}) == 2016
    return ready, technical, hours, rest / HOUR, max(weekly.values())


def incident(grid, ready, technical, day, *, block=None, late=None):
    """Remove the same roles for every release week. Count actual minutes below two."""
    lunch = instant(day, 12, 31)
    check = instant(day, 17, 45)
    local = slot(grid, lunch).staff
    evening = slot(grid, check).staff
    if day == WED:
        assert [local[k] for k in "LBR"] == ["D-L", "D-B", "K4-R"]
        assert evening["B"] == "E-B" and "K4-E" in technical[check]

    def responders(t, missing):
        q = t.replace(minute=t.minute // 15 * 15)
        extras = ready[q] - ({block} if block and (late is None or t < late) else set())
        return slot(grid, t).responders(missing) | extras

    lunch_counts = Counter()
    owner = None
    for t in minutes(lunch, instant(day, 13, 15)):
        lost = {local["B"]}
        if t >= lunch + 2 * M:
            lost.add(local["R"])
        available = responders(t, lost)
        lunch_counts[len(available)] += 1
        if lunch + 3 * M <= t < lunch + 9 * M:
            # Retain the original lunch responder for the full six-minute workload.
            if owner is None:
                (owner,) = ready[instant(day, 13, 15)]
            assert owner in available
    assert sum(lunch_counts.values()) == 44
    offset = lunch - old.START
    cases = {
        key: {k: v + offset if isinstance(v, datetime) else v for k, v in case.items()}
        for key, case in old.routine_cases(old.RECEIPT).items()
    }

    release_counts = Counter()
    engineer_missing = 0
    for t in minutes(check, check + 2 * HOUR):
        q = t.replace(minute=t.minute // 15 * 15)
        available = responders(t, {evening["B"], evening["R"]})
        release_counts[len(available)] += 1
        # Model the other client taking the engineer assigned at 17:15.
        engineer_missing += not (technical[q] - technical[check - 2 * Q])
    assert sum(release_counts.values()) == 120
    # Test the scheduled 48 h, assuming return at 19:45. Count active seats only.
    short_quarters = 0
    for t in quarters(check + Q, check + Q + 48 * HOUR):
        s = grid[t]
        assert s.duty
        active = {s.staff[k] for k in "LB" if k != s.away} | ready[t]
        if block and (late is None or t < late):
            active.discard(block)
        if s.away in ("L", "B"):
            active.add(s.staff["R"])
        if t < check + 2 * HOUR:
            active -= {evening["B"], evening["R"]}
        operator = s.staff["X" if s.away == "O" else "O"]
        assert operator not in active
        if t >= check + 2 * HOUR:
            assert len(active) >= 2
        short_quarters += len(active) < 2
    pair = {evening["L"]} | ready[check]
    alternate = technical[check] - technical[check - 2 * Q]
    return dict(
        lunch_below_two=lunch_counts[0] + lunch_counts[1],
        lunch_nobody=lunch_counts[0],
        release_below_two=release_counts[0] + release_counts[1],
        release_nobody=release_counts[0],
        minutes_without_engineer_if_diverted=engineer_missing,
        at_check_after_losses=sorted(pair),
        engineer_after_diversion=sorted(alternate),
        short_quarters_in_48h_from_1800=short_quarters,
        missed_even_with_cover=gate(pair, technical[check], True, True, True),
        missed_with_diversion=gate(pair, alternate, True, True, True),
        preassigned_no_miss_all_checks=gate(pair, alternate, False, True, True),
        routine_owner=owner,
        routine_cases=cases,
    )


def urgent_pair(grid, ready, day, lost):
    start = instant(day, 12, 31)
    people = []
    for t in minutes(start, start + Q):
        q = t.replace(minute=t.minute // 15 * 15)
        crew = grid[q]
        assert crew.away == "L"
        people.append(crew.responders({crew.staff[k] for k in lost}) | ready[q])
    owners = sorted(set.intersection(*people))[:2]
    # Separate cases each hold one qualified owner for 15 minutes.
    return dict(
        owners=owners,
        by_deadline=len(owners),
        due=start + 5 * M,
        action_at=start + 3 * M,
        report_due=start + HOUR,
        appeal_due=start + DAY,
    )


def gate(confirmed, technical, missed, transferred, remaining_checks):
    """A planned substitution must precede the failure. Never authorize a send here."""
    if missed or len(set(confirmed)) < 2 or not technical or not transferred:
        return "STOP / SKIP"
    return "REVIEW ONLY" if remaining_checks else "HOLD"


def unchanged(grid, windows, feb):
    t = instant(WED, 23, 58)
    return dict(
        noon=old.noon(grid, windows),
        midnight_report=old.urgent(grid, windows, t),
        late_transfer=old.urgent(grid, windows, t, late=True),
        midnight_appeal=old.urgent(grid, windows, t, appeal=True),
        sunday=old.sunday(grid, windows),
        spring=old.urgent(grid, windows, instant(old.SPRING, 1, 59)),
        missing_successor=old.march_transfer(feb),
        extended_roster=old.march_transfer(grid),
        restart=old.restart_challenges(),
    )


def analyze():
    before = old.run()
    reference = before["results"]["38 duty"]
    assert json.loads(json.dumps(before, default=local)) == json.loads(
        Path(__file__).with_name("f1-rehearsal.json").read_text(encoding="utf-8")
    )
    with redirect_stdout(StringIO()):
        feb, _, base = replay(FEB_END, {0, 1, 2}, True)
        windows = extra_cover(feb, base, price_checks(feb, base))
        grid, _, _ = replay(
            CUTOFF.astimezone(DC).date() - DAY, {0, 1, 2}, True, elapsed=True
        )
    controls = unchanged(grid, windows, feb)
    assert all(value == reference[k] for k, value in controls.items())
    assert controls["late_transfer"]["late_min"] == 2
    assert set(controls["restart"].values()) == {"HOLD"}
    options = {}
    rota = []
    for label, protect, engineering, thursday in [
        ("original", False, False, False),
        ("responder", True, False, False),
        ("wednesday", True, True, False),
        ("wednesday_and_thursday", True, True, True),
    ]:
        ready, tech, hours, rest, peak = schedule(
            grid, windows, protect, engineering, thursday
        )
        if not protect:
            baseline = hours.copy()
        more = hours - baseline
        delta = 40 * more["duty"] + 8 * more["standby"]
        assert delta == (192 * protect + 110 * engineering + 96 * thursday) * 3
        for d in WEDNESDAYS:
            lunch = instant(d, 12, 30)
            release = instant(d, 17, 45)
            cover = candidates(windows, d)[0]
            result = incident(grid, ready, tech, d)
            assert result["lunch_below_two"] == (0 if protect else 27)
            assert result["release_below_two"] == (0 if protect else 120)
            assert result["short_quarters_in_48h_from_1800"] == (0 if protect else 7)
            assert (
                result["missed_even_with_cover"]
                == result["missed_with_diversion"]
                == "STOP / SKIP"
            )
            assert result["preassigned_no_miss_all_checks"] == (
                "REVIEW ONLY" if protect and engineering else "STOP / SKIP"
            )
            assert result["minutes_without_engineer_if_diverted"] == (
                0 if engineering else 120
            )
            assert result["lunch_nobody"] == result["release_nobody"] == 0
            problems = {
                lost or "none": urgent_pair(grid, ready, d + DAY, lost)
                for lost in ("", "B", "BR")
            }
            assert [row["by_deadline"] for row in problems.values()] == [
                2,
                2,
                1 + thursday,
            ]
            if not protect:
                assert all(
                    problems[k]["by_deadline"]
                    == reference["feb18_urgent_pair"][k]["on_time"]
                    for k in problems
                )
            else:
                # Both handover intervals must be staffed. No credit for being on standby.
                assert cover in ready[lunch - Q] and cover in ready[instant(d, 13)]
                assert all(
                    cover in ready[t] for t in quarters(release - Q, release + 9 * Q)
                )
                assert cover not in ready[release - 2 * Q]
                assert cover not in ready[instant(d, 16)]
                assert (
                    cover not in ready[instant(d, 20)]
                    and cover in ready[instant(d, 20, 15)]
                )
            if engineering:
                assert all(
                    len(tech[t]) == 2 for t in quarters(release - Q, release + 9 * Q)
                )
            if thursday:
                rota.append(
                    dict(
                        wednesday=d.isoformat(),
                        existing=windows[lunch],
                        extended=cover,
                        incumbent=next(iter(tech[release - 2 * Q])),
                        second_engineer=next(
                            iter(tech[release] - tech[release - 2 * Q])
                        ),
                        thursday_existing=windows[lunch + DAY],
                        thursday_extended=windows[instant(d + DAY, 4, 15)],
                    )
                )
            if d == WED:
                assert result["routine_cases"] == reference["double_loss"]["cases"]
                record = dict(
                    feb_hours=reference["feb_hours"] + sum(more.values()),
                    extra_duty_and_prep_h=more["duty"],
                    extra_standby_h=more["standby"],
                    added_weekly_usd=delta / 3,
                    feb_paid_checks_usd=reference["feb_checked"] + delta,
                    feb_bundled_usd=reference["feb_bundled"] + delta,
                    through_mar28_paid_checks_usd=reference["through_mar28_checked"]
                    + delta,
                    shortest_rest_changed_roles_h=rest,
                    peak_week_h=peak,
                    wednesday=result,
                    thursday=problems,
                    stop_lunch=old.stop_times(old.START, old.START + 2 * M),
                    stop_release=old.stop_times(release),
                )
        options[label] = record
    # Use the same person losses and schedule in all adverse variants.
    denied = incident(grid, ready, tech, WED, block="T3")
    assert denied["lunch_below_two"] == 27 and denied["release_below_two"] == 120
    lunch_late = incident(grid, ready, tech, WED, block="T3", late=instant(WED, 12, 35))
    release_late = incident(
        grid, ready, tech, WED, block="T3", late=instant(WED, 17, 47)
    )
    assert lunch_late["lunch_below_two"] == release_late["release_below_two"] == 2
    no_return = instant(WED, 20)
    stranded = grid[no_return].responders({"E-B", "K4-R"}) | ready[no_return]
    assert stranded == {"E-L"}
    ok = {"E-L", "T3"}
    challenges = dict(
        failed_access_lunch_min=denied["lunch_below_two"],
        failed_access_release_min=denied["release_below_two"],
        late_at_lunch_min=lunch_late["lunch_below_two"],
        late_at_release_min=release_late["release_below_two"],
        neither_returns_by_handback=gate(stranded, tech[no_return], False, False, True),
        one_person_twice=gate(["E-L", "E-L"], True, False, True, True),
        both_engineers_lost=gate(ok, False, False, True, True),
        incomplete_transfer=gate(ok, True, False, False, True),
        outstanding_checks=gate(ok, True, False, True, False),
        planned_and_verified=gate(ok, True, False, True, True),
    )
    assert (
        challenges["one_person_twice"]
        == challenges["both_engineers_lost"]
        == challenges["incomplete_transfer"]
        == "STOP / SKIP"
    )
    assert challenges["planned_and_verified"] == "REVIEW ONLY"
    assert challenges["outstanding_checks"] == "HOLD"
    return dict(
        status="Synthetic coverage only. No staff, service, delivery or approval tested.",
        weeks=rota,
        options=options,
        negative_and_planned_controls=challenges,
        unchanged_incidents=controls,
    )


def local(t):
    return t.astimezone(DC).isoformat()


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Run with assertions enabled")
    print(json.dumps(analyze(), indent=2, default=local))
