"""Offline F1 roster and incident arithmetic. Only reads the two fictional Markdown rosters."""

from collections import Counter
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo


DC = ZoneInfo("America/New_York")
START = date(2027, 2, 8)
FEB_END = date(2027, 2, 28)
DAY, HOUR, Q = timedelta(days=1), timedelta(hours=1), timedelta(minutes=15)
HERE = Path(__file__).resolve().parent
LEAN = (HERE / "f1-lean.md").read_text(encoding="utf-8")
REFERENCE = (HERE / "f1-roster.md").read_text(encoding="utf-8").replace("*", "")


def instant(day, hour=0, minute=0):
    """Use DC for the schedule, UTC for elapsed time, including March 14."""
    return datetime.combine(day, time(hour, minute), DC).astimezone(timezone.utc)


def teams(i, lean):
    """Continue the February pattern across the boundary without resetting the crews."""
    day = START + i * DAY
    support = f"S{1 + i % 2}"
    if lean:
        core = ["ABCDE"[(3 * i + j) % 5] for j in range(3)]
        reserves = [f"K{1 + i % 2}", f"K{3 + i % 2}"]
        if day <= FEB_END:
            cell = (
                f"{day.day} · {' / '.join(core)} · {' / '.join(reserves)} · {support}"
            )
            assert f" {cell} |" in LEAN, day
    else:
        core = [f"{letter}{1 + (i + j) % 2}" for j, letter in enumerate("NDE")]
        reserves = core
        if day <= FEB_END:
            weekday = ("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")[day.weekday()]
            label = (
                f"{weekday} {day.day}"
                if 7 <= i < 14
                else f"{weekday} {8 + i % 7}, {22 + i % 7}"
            )
            assert f"| {label} | {' | '.join(core)} | {support} |" in REFERENCE, day
    return core, reserves, support


@dataclass
class Slot:
    staff: dict
    duty: bool
    away: str

    def responders(self, absent=(), defer=False):
        """Upper bound on usable responders. Relief still needs authorization."""
        return {self.staff[k] for k in "LBR" if defer or k != self.away} - set(absent)


def replay(last, weeks, lean, *, elapsed=False):
    people, weekly, grid, seats = {}, Counter(), {}, {}
    duty = standby = brief = 0  # Person-quarters, including paid breaks.
    shortest = 10 * DAY
    cutoff = instant(last + DAY)

    def assign(team, roles, start, end, week):
        nonlocal shortest, brief
        assert start < end <= cutoff
        for role in roles:
            alias = team if role == "S" else f"{team}-{role}"
            if alias in people:
                gap = start - Q - people[alias]
                assert gap >= timedelta(), (alias, start)
                shortest = min(shortest, gap)
            people[alias] = end
            weekly[alias, week] += (end - start) // Q + 1
            brief += 1
            t = start
            while t < end:
                row = seats.setdefault(t, {})
                assert role not in row
                row[role] = alias
                t += Q

    for i in range((last - START).days + 1):
        day, week = START + i * DAY, i // 7
        core, reserves, support = teams(i, lean)
        midnight = instant(day + DAY)
        # Fixed elapsed shifts move one local hour later after spring-forward.
        # Support and service windows stay on the local DC clock.
        for roster, roles in [(core, "LBO"), (reserves, "RXED")]:
            length = 24 // len(roster)
            for j, team in enumerate(roster):
                if elapsed:
                    start = instant(START) + i * DAY + j * length * HOUR
                    end = min(start + length * HOUR, cutoff)
                else:
                    start = instant(day, length * j)
                    end = (
                        midnight
                        if j == len(roster) - 1
                        else instant(day, length * (j + 1))
                    )
                assign(team, roles, start, end, week)
        assign(support, "S", instant(day, 16), instant(day, 19), week)
        t = instant(day)
        while t < midnight:
            clock = t.astimezone(DC)
            hour = clock.hour
            regular = 16 <= hour < 19
            shift = day.weekday() * 3 + hour // 8
            # Tuesday 16:00 through Friday 16:00 is nine full shifts.
            full = week in weeks and 5 <= shift < 14
            active = full or regular
            staff = seats[t]
            assert set(staff) == set("LBORXED" + ("S" if regular else ""))
            assert len(set(staff.values())) == len(staff)
            # One hour per substitution including 15 minutes on both sides.
            q = (hour % 8) * 4 + clock.minute // 15
            covering = full and 17 <= q < 29
            away = "LBO"[(q - 17) // 4] if covering and q % 4 in (2, 3) else ""
            slot = Slot(staff, active, away)
            assert len(slot.responders()) >= 2
            assert len({staff["O"], staff["X"]} - slot.responders()) == 2
            grid[t] = slot
            paid = 3 * active + regular + covering
            duty += paid
            standby += len(staff) - paid
            t += Q

    decisions = set()
    for week in weeks:
        release = instant(START + (week * 7 + 2) * DAY, 18)
        assert all(grid[release + q * Q].duty for q in range(-96, 192))
        decisions.update(release + q * Q for q in range(192))
    breaks = sum(bool(s.away) for s in grid.values()) / 2
    occupied = {t for t, s in grid.items() if len(s.responders()) == 2}
    assert breaks == 27 * len(weeks)
    assert len(occupied) == 36 * len(weeks)
    assert len(occupied & decisions) == 24 * len(weeks)
    assert sum(weekly.values()) == duty + standby + brief
    assert len(people) == (33 if lean else 44)
    assert max(weekly.values()) / 4 == (49 if lean else 33)
    spring = int(last >= date(2027, 3, 14))
    assert len(grid) == 96 * ((last - START).days + 1) - spring * 4
    assert shortest / HOUR == (31.75 if lean else 39.75) - (0 if elapsed else spring)
    hours = (duty / 4, standby / 4, brief / 4)
    cost = ((duty + brief) * 40 + standby * 8) // 4
    print(
        f"{'Elapsed' if elapsed else 'Local'} · {len(people)} people through {last}, batch weeks {len(weeks)}, {len(grid)} slots,"
        f" duty/standby/briefing {hours}, ${cost:,}, min rest {shortest / HOUR} h,"
        f" {len(occupied) / 4} h without spare safety cover ({len(occupied & decisions) / 4} h in decisions)"
    )
    return grid, hours, cost


def price_checks(grid, labor):
    """Reprice 15 minutes for three core staff on standby at a separate start."""
    charges = Counter()
    for t, slot in grid.items():
        if slot.duty or t + Q not in grid:
            continue
        current, incoming = slot.staff, grid[t + Q].staff
        if current["L"] != incoming["L"]:
            continue  # Incoming core briefing already priced.
        if "S" in incoming and "S" not in current:
            charges["opening"] += 1
        elif current["R"] != incoming["R"]:
            charges["reserve"] += 1
    total = labor + sum(charges.values()) * 3 * (40 - 8) // 4
    print(f"Additional checks {dict(charges)}, labor with checks ${total:,}")
    return total


def extra_cover(grid, labor, paid_checks):
    """Optional February variant. A separate responder stands by during both safety transfers."""
    shifts, prior_end, backup = Counter(), {}, {}
    windows = [t for t, s in grid.items() if s.away == "L" and grid[t - Q].away != "L"]
    for i, break_start in enumerate(windows):
        who = f"T{1 + i % 5}"
        start = break_start - Q
        if who in prior_end:
            assert start - Q - prior_end[who] >= 31.75 * HOUR
        prior_end[who] = start + 8 * Q
        shifts[who] += 1
        for q in range(8):
            t = start + q * Q
            assert t not in backup and who not in grid[t].staff.values()
            assert grid[t].duty
            backup[t] = who
    assert sorted(shifts.values()) == [5, 5, 5, 6, 6]
    assert min(backup) == instant(date(2027, 2, 9), 20, 15)
    lunch = instant(date(2027, 2, 17), 12, 30)
    assert backup[lunch] == "T2"
    with_spare = grid[lunch].responders({"D-B"}) | {backup[lunch]}
    assert with_spare == {"K4-R", "T2"}
    assert with_spare - {"K4-R"} == {"T2"}
    for t, s in grid.items():
        if len(s.responders()) == 2:
            assert len(s.responders() | {backup[t]}) == 3
    standby, prep = len(backup) / 4, len(windows) / 4
    waiting = labor + standby * 8 + prep * 40
    active = labor + (standby + prep) * 40
    assert (standby, prep, waiting, active) == (54, 6.75, 62010, 63738)
    surcharge = paid_checks - labor
    assert (waiting + surcharge, active + surcharge) == (62298, 64026)
    print(
        f"Optional 38 people, {standby} extra hours plus {prep} prep:"
        f" ${waiting:,.0f} on standby or ${active:,.0f} on duty."
        f" With separate checks ${waiting + surcharge:,.0f} or ${active + surcharge:,.0f}."
    )
    return backup


def incidents(original, extended, lean):
    def at(hour, minute=0):
        return instant(date(2027, 2, 17), hour, minute)

    noon = original[at(12)]
    assert noon.staff["R"] == ("K4-R" if lean else "D1-R")
    assert (noon.staff["R"] != original[at(11, 45)].staff["R"]) == lean
    lunch = [original[at(12, m)] for m in (30, 45)]
    # No reserve during the lead's planned break. Recheck with the break deferred.
    for slot in lunch:
        assert slot.away == "L"
        missing = {slot.staff["R"]}
        assert len(slot.responders(missing)) == 1
        assert len(slot.responders(missing, defer=True)) == 2
        assert slot.responders({slot.staff["B"]}) == missing
        assert not slot.responders({slot.staff["B"], slot.staff["R"]})
    loss = at(17, 45)
    missing = {original[loss].staff[k] for k in "BR"}
    short = [
        loss + q * Q
        for q in range(8)
        if len(original[loss + q * Q].responders(missing)) < 2
    ]
    assert len(short) == 8 and at(18) in short
    assert len(original[at(19, 45)].responders({original[loss].staff["B"]})) == 2
    assert instant(date(2027, 3, 1)) not in original
    if lean:
        assert original[at(11, 45)].staff["R"] == "K2-R"
        assert [noon.staff[k] for k in "LBO"] == ["D-L", "D-B", "D-O"]
        assert missing == {"E-B", "K4-R"}
        assert original[at(23, 45)].staff["L"] == "E-L"
        assert original[at(23, 45)].staff["E"] == "K4-E"
        assert original[at(0) + DAY].staff["L"] == "A-L"
        assert extended[instant(FEB_END, 23, 45)].staff["L"] == "C-L"
        assert extended[instant(FEB_END, 23, 45)].staff["R"] == "K3-R"
        assert teams(21, True) == (["D", "E", "A"], ["K2", "K4"], "S2")
        next_shift = extended[instant(FEB_END + DAY)]
        assert (next_shift.staff["L"], next_shift.staff["R"]) == ("D-L", "K2-R")
    print(
        "Relief missing during lead break: 1 possible responder, 2 if deferred."
        " Lose both backup and substitute during lead break: 0. Delayed relief: 8 short slots."
    )


def clocks():
    for start, expected in [
        (instant(date(2027, 2, 17), 23, 58), ["00:00", "00:03", "00:58"]),
        (instant(date(2027, 3, 14), 1, 59), ["03:01", "03:04", "03:59"]),
    ]:
        actual = [
            (start + timedelta(minutes=n)).astimezone(DC).strftime("%H:%M")
            for n in (2, 5, 60)
        ]
        assert actual == expected
        print(start.astimezone(DC).isoformat(), "plus 2, 5 and 60 minutes", actual)
    for feb, march in [(16, 23), (21, 28)]:
        assert instant(date(2027, 2, feb), 16) + 35 * DAY == instant(
            date(2027, 3, march), 17
        )


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Run with assertions enabled")
    for lean in (False, True):
        feb, base, labor = replay(FEB_END, {0, 1, 2}, lean)
        assert base == (900, 2691, 94.5 if lean else 115.5)
        assert labor == (61308 if lean else 62148)
        feb_priced = price_checks(feb, labor)
        assert feb_priced == (61596 if lean else 62148)
        if lean:
            extra_cover(feb, labor, feb_priced)
        reduced, small, price = replay(date(2027, 3, 23), {1}, lean)
        assert small == (744, 6773, 198 if lean else 242)
        assert price == (91864 if lean else 93624)
        full, extended, cost = replay(date(2027, 3, 28), {0, 1, 2}, lean)
        assert extended == (1236, 7136, 220.5 if lean else 269.5)
        assert cost - labor == (54040 if lean else 55160)
        for calendar, end in [(reduced, 23), (full, 28)]:
            boundary = instant(date(2027, 3, end) + DAY)
            assert boundary - Q in calendar and boundary not in calendar
        for end, weeks, baseline, priced in [
            (23, {1}, price, 93088 if lean else 93864),
            (28, {0, 1, 2}, cost, 116668 if lean else 117668),
        ]:
            fixed, _, estimate = replay(date(2027, 3, end), weeks, lean, elapsed=True)
            assert estimate == baseline and price_checks(fixed, estimate) == priced
            change = date(2027, 3, 14)
            assert (
                fixed[instant(change, 8)].staff["L"]
                == fixed[instant(change)].staff["L"]
            )
            assert (
                fixed[instant(change, 9)].staff["L"]
                != fixed[instant(change)].staff["L"]
            )
            before, after = fixed[instant(change, 16, 45)], fixed[instant(change, 17)]
            assert before.duty and after.duty and before.staff["S"] == after.staff["S"]
            assert all(before.staff[k] != after.staff[k] for k in "LBO")
            if lean:
                assert (
                    fixed[instant(change, 12, 45)].staff["R"]
                    != fixed[instant(change, 13)].staff["R"]
                )
        incidents(feb, full, lean)
    clocks()
    print(
        "Schedule arithmetic only. Staff, response, access, dispatch and restart unverified."
    )
