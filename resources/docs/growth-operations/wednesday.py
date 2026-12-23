"""Offline DC planning exercise. Run with python3 -B wednesday.py. No member inputs."""

from datetime import UTC, date, datetime, time, timedelta
from statistics import median
from zoneinfo import ZoneInfo

DC = ZoneInfo("America/New_York")
START = date(2027, 2, 8)
HOUR = timedelta(hours=1)


def instant(day, hour):
    return datetime.combine(day, time(hour), DC).astimezone(UTC)


def coverage(monday, cutoff, *, friday=False, follow_up=False):
    """Count elapsed hours once across daily access and the multi-day block."""
    t = instant(monday, 0)
    opening = instant(monday + timedelta(days=1), 16)
    closing = instant(monday + timedelta(days=6 if friday else 4), 19)
    open_hours = closed_hours = 0
    while t < cutoff:
        local = t.astimezone(DC)
        if 16 <= local.hour < 19 or (not follow_up and opening <= t < closing):
            open_hours += 1
        else:
            closed_hours += 1
        t += HOUR
    return 3 * open_hours, 3 * closed_hours


def simulate(codes=5, minutes=18, missed=2, *, recovery=None):
    # Fictional labels only. Each row represents one successful release day.
    # First pair stays together, the rest expire and reconfirm on Monday.
    assert codes in (5, 7)
    assert recovery is None or (recovery in ("friday", "extend") and missed == 2)
    rounds = [
        [(1, 2), (3, 4), (5, 6), (7, 8)],
        [(9, 10), (11, 12), (13, 14), (15, 16)],
        [(18, 19), (3, 5), (4, 6), (7, 11) if codes == 5 else (21, 22)],
        [(7, 12), (8, 11), (13, 15), (14, 16)],
        [(15, 4), (16, 3), (5, 8), (6, 13)],
        [(13, 16), (14, 5), (6, 11), (3, 8)],
    ]
    # Seventeen qualify from wave one. Two do not qualify in wave two.
    first = {i: instant(date(2027, 2, 9), 16) for i in range(1, 9)}
    first.update({i: instant(date(2027, 2, 10), 16) for i in range(9, 18)})
    first.update({18 + i: instant(date(2027, 2, 16), 16) for i in range(codes - 2)})
    isolated = {17, 20}
    delivered, last_check = {}, {}
    occupied, used_pairs = set(), set()
    costs = 750
    rows = []
    successful = 0
    for week in range(1, 8 if recovery else 7):
        monday = START + timedelta(weeks=week - 1)
        friday = recovery == "friday" and week == missed
        follow_up = recovery == "friday" and week == 7
        release = instant(monday + timedelta(days=4 if friday else 2), 18)
        entered = {i for i, start in first.items() if start <= release}
        available = entered - occupied
        # All first-review thresholds fall on Tue/Wed. A returning member
        # comes back Monday without a prior appointment. Count work due,
        # assuming the previous checks occurred exactly when due.
        due = []
        for i in available:
            trigger = max(first[i] + 336 * HOUR, instant(monday, 16))
            if i in last_check:
                trigger = max(trigger, last_check[i] + 168 * HOUR)
            if trigger <= release:
                due.append(i)
                last_check[i] = trigger
        unserved_checks = len(set(due) - delivered.keys())
        skip = follow_up or (week == missed and not friday)
        pairs = [] if skip else rounds[successful]
        served = {i for pair in pairs for i in pair}
        assert len(served) == 2 * len(pairs) <= 10
        assert served <= available - isolated
        assert all(first[i] <= release - 24 * HOUR for i in served)
        keys = {tuple(sorted(pair)) for pair in pairs}
        assert keys.isdisjoint(used_pairs)
        used_pairs.update(keys)
        new = served - delivered.keys()
        for i in served:
            delivered.setdefault(i, release)
            last_check.pop(i, None)
        if pairs:
            occupied.update(pairs[0])
            successful += 1
        waiting = entered - delivered.keys()
        ages = [(release - first[i]) / HOUR for i in waiting]
        waits = [(delivered.get(i, release) - first[i]) / HOUR for i in entered]
        attempt_cost = 2 * len(pairs)
        costs += attempt_cost
        intake = {1: 25, 2: codes}.get(week, 0)
        # Full-week reserve including the missed batch and at least six reviews.
        batch_minutes = 0 if follow_up else (240 if friday else 120)
        fixed_minutes = batch_minutes + 7 * 30 + 60 + 120 + 120
        founder = (fixed_minutes + intake * minutes + max(6, len(due)) * 10) / 60
        cutoff = instant(monday + timedelta(days=7), 0)
        if not recovery:
            cutoff = min(cutoff, instant(date(2027, 3, 17), 18))
        duty, call = coverage(monday, cutoff, friday=friday, follow_up=follow_up)
        date_field = "snapshot" if recovery else "wed"
        rows.append(
            dict(
                **{date_field: release.astimezone(DC).date().isoformat()},
                entrants=len(entered),
                pairs=len(pairs),
                resolved=len(used_pairs) - len(pairs),
                new=len(new),
                repeats=len(served) - len(new),
                unserved=len(waiting),
                returning=len(available - waiting - served),
                isolated=len(isolated & waiting),
                median_h=median(ages),
                max_h=max(ages),
                over14=sum(h >= 336 for h in ages),
                all_median_h=median(waits),
                all_max_h=max(waits),
                ever14=sum(h >= 336 for h in waits),
                unserved_checks=unserved_checks,
                reviews=len(due),
                founder=round(founder, 2),
                duty=duty,
                call=call,
                added=attempt_cost,
                cash=costs,
                infrastructure=140 + 2 * len(used_pairs),
            )
        )
    return rows


if __name__ == "__main__":
    for label, args in [
        ("Combined stress", {}),
        ("Same waves, no outage", {"missed": None}),
        ("Seven codes, same outage", {"codes": 7}),
        ("Original intake speed, same outage", {"minutes": 12}),
    ]:
        print(label)
        report = simulate(**args)
        print(*report[0], sep="\t")
        for row in report:
            print(*row.values(), sep="\t")
