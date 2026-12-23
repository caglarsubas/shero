"""Offline F1 rota test. A released responder cannot be recalled or counted."""

import json
from collections import Counter, defaultdict
from contextlib import redirect_stdout
from io import StringIO
from itertools import pairwise, product
from pathlib import Path

import f1_coverage as wed
import f1_reserve as prior
import f1_thursday as thu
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
from f1_rehearsal import M, WED, minutes, stop_times


def assignments(full, windows):
    """Safety-qualified shifts only. Store actual starts, with a separate paid quarter before each."""
    jobs = defaultdict(list)
    for role in "LBR":
        for a in wed.quarters(wed.BEGIN, wed.CUTOFF):
            person = full[a].staff[role]
            if a != wed.BEGIN and person == full[a - Q].staff[role]:
                continue
            length = 12 if role == "R" else 8
            jobs[person].append((a, min(wed.CUTOFF, a + length * HOUR)))
    for a, b, person in thu.existing_assignments(windows):
        day = a.astimezone(DC).date()
        if day in thu.THURSDAYS and a == instant(day, 4, 15):
            b = instant(day, 13, 15)
        jobs[person].append((a, b))
    assert len(jobs) == 19
    return jobs


def limits(intervals):
    week = Counter()
    for a, b in intervals:
        if b - a > 12 * HOUR:
            return None
        week[(a.astimezone(DC).date() - START).days // 7] += (b - a + Q) / HOUR
    rest = min(c - Q - b for (_, b), (c, _) in pairwise(sorted(intervals)))
    peak = max(week.values())
    if rest < wed.REST or peak > 49:
        return None
    return rest / HOUR, peak


def search(jobs, day, released, replacement):
    """Preserve prior jobs. Test a separate assignment or an extension of one adjoining job."""
    begin, end = instant(day, 6, 15), instant(day, 12)
    winners = []
    for person, shifts in jobs.items():
        if person in (released, replacement):
            continue
        # A concurrent core duty or reserve cannot cover a second role.
        if any(a - Q < end and b > begin - Q for a, b in shifts):
            continue
        assert limits(shifts + [(begin, end)]) is None
        for i, (a, b) in enumerate(shifts):
            joined = (min(a, begin), max(b, end))
            if limits(shifts[:i] + [joined] + shifts[i + 1 :]):
                winners.append((person, i, a, b, joined))
    assert len(winners) == 1
    person, i, a, b, joined = winners[0]
    assert a - Q == end and b == instant(day, 14, 15)
    previous_end = jobs[person][i - 1][1]
    assert begin - Q - previous_end == wed.REST
    assert (
        limits(
            jobs[person][: i - 1]
            + [(jobs[person][i - 1][0], previous_end + M), joined]
            + jobs[person][i + 1 :]
        )
        is None
    )
    jobs[person][i] = joined
    return person, previous_end


def test_losses(day, full, short, ready, tech, jobs, extra):
    begin, noon = instant(day, 6, 15), instant(day, 12)
    released = full[begin].staff["R"]
    incoming = short[begin].staff["R"]
    assert len({released, incoming, extra}) == 3
    assert extra not in ready[begin - Q] and ready[noon] == set()
    assert ready[noon + Q] == {incoming, extra}
    available = {}
    for q in wed.quarters(begin - Q, noon):
        assert extra not in set(short[q].staff.values()) | tech[q] | ready[q]
        assert short[q].duty
        # Require an actual booked interval. Neither preparation nor the
        # continuing lead and backup can be used as standby.
        available[q] = {
            who
            for who in (released, incoming, extra)
            if any(a <= q < b for a, b in jobs[who])
        }
        assert (extra in available[q]) == (q >= begin)
    assert extra not in full[noon].staff.values()
    assert all(
        available[q] == {released, incoming, extra} for q in wed.quarters(begin, noon)
    )
    early_pool = {
        t: available[t.replace(minute=t.minute // 15 * 15)] - {released}
        for t in minutes(begin, noon)
    }
    # Stop rules and prior failures are unchanged. On a failed transfer the
    # original assignment stands. No absence discount for either standby.
    events = prior.morning(day)
    outcomes = {}
    for name, event in events.items():
        early = event["release_at_0615"]
        bad = set()
        if not event["outgoing_usable"]:
            bad.add(released)
        if not early:
            bad.add(incoming)
        gaps = 0
        for t in minutes(begin, noon):
            if name == "loss_after_release" and t >= begin + M:
                bad.add(incoming)
            pool = early_pool[t] if early else early_pool[t] | {released}
            usable = pool - bad
            if name == "loss_after_release" and t >= begin + M:
                assert usable == {extra}
            gaps += not usable
        assert gaps == 0
        outcomes[name] = dict(
            early_release=early,
            reserve_gap_min=gaps,
            conditional_gap_min=event["uncovered_min"]["conditional"],
            fixed_96_gap_min=event["uncovered_min"]["fixed_96"],
            thursday_usd=event["added_usd"] + 56,
            response=event["response"],
        )
    assert outcomes["loss_after_release"]["conditional_gap_min"] == 344
    assert outcomes["both_unavailable"]["fixed_96_gap_min"] == 345
    # Test denial of the additional assignment before release and a correlated loss after it.
    blocked = prior.decision(day, final_check=False)
    assert blocked["paid_to"] == noon and not blocked["release_at_0615"]
    assert prior.exposure(day, noon, begin) == 0
    both_lost = sum(
        not (pool - {incoming, extra})
        for t, pool in early_pool.items()
        if t >= begin + M
    )
    assert both_lost == 344
    # Sweep the whole window for later single losses and a missed check.
    for loss in minutes(begin + M, noon):
        assert all(
            extra in pool - {incoming} for t, pool in early_pool.items() if t >= loss
        )
    assert prior.exposure(day, begin + Q, begin + M) == 330
    assert prior.exposure(day, noon, begin + M) == 0
    # If the operator delays release, distinguish a known loss before it
    # from losing a responder one minute after the delayed release.
    gaps = [prior.exposure(day, t, t + M) for t in wed.quarters(begin, noon)]
    assert gaps == list(range(344, 0, -15))
    return dict(
        prior_scenarios=outcomes,
        extra_denied_keep_to_noon=blocked["response"],
        both_lost_after_release_min=both_lost,
        single_loss_minutes_checked=len(early_pool) - 1,
        uncovered_single_losses=0,
        unconditional_0630_loss_0616_min=prior.exposure(day, begin + Q, begin + M),
        delayed_0630_loss_0631_min=gaps[1],
        loss_noticed_at_next_check=stop_times(begin + Q),
        last_early_release_gap_min=gaps[-1],
    )


def analyze():
    previous = prior.analyze()
    assert json.loads(json.dumps(previous, default=wed.local)) == json.loads(
        Path(__file__).with_name("f1-reserve.json").read_text(encoding="utf-8")
    )
    with redirect_stdout(StringIO()):
        feb, _, price = replay(FEB_END, {0, 1, 2}, True)
        windows = extra_cover(feb, price, price_checks(feb, price))
        full, _, _ = replay(
            wed.CUTOFF.astimezone(DC).date() - DAY, {0, 1, 2}, True, elapsed=True
        )
    ready, tech, _, _, _ = wed.schedule(full, windows, True, True, True)
    short, _ = thu.transfer(full, windows, ready)
    jobs = assignments(full, windows)
    plans = []
    for day in thu.THURSDAYS:
        begin = instant(day, 6, 15)
        outgoing = full[begin].staff["R"]
        incoming = short[begin].staff["R"]
        extra, previous_end = search(jobs, day, outgoing, incoming)
        assert extra == windows[instant(day, 12, 15)]
        trials = test_losses(day, full, short, ready, tech, jobs, extra)
        lunch = prior.noon_controls(full, short, ready, day)
        if day == WED + DAY:
            assert lunch == previous["feb18"]["lunch"]
            sample = dict(morning=trials, lunch=lunch)
        plans.append(
            dict(
                thursday=day.isoformat(),
                released=outgoing,
                lost=incoming,
                remaining=extra,
                previous_end=previous_end,
                brief_at=begin - Q,
                standby_from=begin,
                standby_to=instant(day, 12),
                shift_end=instant(day, 14, 15),
            )
        )
    # Start with every overnight reserve retained, then check all eight early-release patterns.
    original = wed.unchanged(full, windows, feb)
    costs = {}
    added_duty = 3 * Q / HOUR
    added_standby = sum((p["standby_to"] - p["standby_from"]) / HOUR for p in plans)
    surcharge = 40 * added_duty + 8 * added_standby
    assert (added_duty, added_standby, surcharge) == (0.75, 17.25, 168)
    for flags in product((False, True), repeat=3):
        h = prior.calendar(full, short, ready, tech, windows, feb, flags, original)
        all_shifts = {person: list(shifts) for person, shifts in jobs.items()}
        for p, keep in zip(plans, flags):
            if not keep:
                intervals = all_shifts[p["released"]]
                i = next(
                    i for i, (_, b) in enumerate(intervals) if b == p["standby_to"]
                )
                intervals[i] = (intervals[i][0], p["standby_from"])
        checks = [limits(s) for s in all_shifts.values()]
        assert (
            all(checks)
            and min(r for r, _ in checks) == 31.75
            and max(w for _, w in checks) == 49
        )
        n = sum(flags)
        base = previous["by_thursdays_retained"][n]
        assert h == n * 5.75
        row = dict(
            feb_hours=base["feb_hours"] + added_duty + added_standby,
            feb_paid_checks_usd=base["feb_paid_checks_usd"] + surcharge,
            above_fixed_96_usd=base["feb_paid_checks_usd"]
            + surcharge
            - previous["by_thursdays_retained"][3]["feb_paid_checks_usd"],
            through_mar28_usd=base["through_mar28_usd"] + surcharge,
        )
        assert row == costs.setdefault(n, row)
    return dict(
        status="Synthetic only. No release, personnel, billing or access verified.",
        calendars=8,
        unchanged_checks=previous["checks"],
        protected_shifts=plans,
        by_thursdays_retained=costs,
        feb18=sample,
    )


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Run with assertions enabled")
    print(json.dumps(analyze(), indent=2, default=wed.local))
