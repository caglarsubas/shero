"""Offline F1 replay with the 06:16 responder still absent at lunch."""

import json
from collections import Counter, defaultdict
from contextlib import redirect_stdout
from io import StringIO
from pathlib import Path

import f1_after_release as post
import f1_coverage as wed
import f1_reserve as reserve
import f1_thursday as thu
from f1_drill import (
    DAY,
    DC,
    FEB_END,
    HOUR,
    Q,
    extra_cover,
    instant,
    price_checks,
    replay,
)
from f1_rehearsal import M, WED, minutes, slot, stop_times


def check_existing(jobs, day):
    """Try a new assignment and every one-shift extension without moving another duty."""
    start, end = instant(day, 12, 15), instant(day, 13, 15)
    assert len(jobs) == 19
    for shifts in jobs.values():
        if any(a - Q < end and b > start - Q for a, b in shifts):
            continue
        assert post.limits(shifts + [(start, end)]) is None
        for i, (a, b) in enumerate(shifts):
            proposed = (min(a, start), max(b, end))
            assert post.limits(shifts[:i] + [proposed] + shifts[i + 1 :]) is None


def group(blocks, a, b):
    """Preserve each paid briefing. Price the gap within a joined assignment as standby."""
    if not blocks or a - Q - blocks[-1][1] >= wed.REST:
        return blocks + [(a, b)], 0
    start, end = blocks[-1]
    if a - Q < end or b - start > 12 * HOUR:
        return None
    return blocks[:-1] + [(start, b)], (a - Q - end) / HOUR


def price_regrouping(jobs, day):
    """Enumerate the fixed T blocks up to relabeling of the five relief responders."""
    s = instant(day, 12, 15)
    tasks = sorted(
        [
            (a, b)
            for who, intervals in jobs.items()
            if who.startswith("T")
            for a, b in intervals
            if s - 3 * DAY <= a < s + 2 * DAY
        ]
        + [(s, s + HOUR)]
    )
    assert len(tasks) == 10
    totals = Counter()

    def place(index, assignments, price):
        if index == len(tasks):
            totals[price] += 1
            return
        for i in range(min(5, len(assignments) + 1)):
            old = assignments[i] if i < len(assignments) else []
            merged = group(old, *tasks[index])
            if merged:
                intervals, standby = merged
                place(
                    index + 1,
                    assignments[:i] + [intervals] + assignments[i + 1 :],
                    price + 8 * standby,
                )

    place(0, [], 50)
    assert min(totals) == 142
    return sorted(totals)


def schedule(jobs, windows, initial, full, tech, plan):
    active = {t: set(people) for t, people in initial.items()}
    duties = {who: list(periods) for who, periods in jobs.items()}
    extra = {}
    for d in thu.THURSDAYS:
        noon = instant(d, 12, 15)
        if plan == "original":
            extra[d] = None
            continue
        if plan == "regroup":
            morning, evening = instant(d - DAY, 4, 15), instant(d, 20, 15)
            who = windows[morning]
            assert who == windows[evening]
            for start, replacement in [
                (morning, windows[noon - DAY]),
                (evening, windows[noon]),
            ]:
                block = (start, start + 2 * HOUR)
                duties[who].remove(block)
                duties[replacement].append(block)
                for t in wed.quarters(*block):
                    assert active[t] == {who}
                    active[t] = {replacement}
        else:
            assert plan == "new"
            who = "T6"
        extra[d] = who
        duties.setdefault(who, []).append((noon, noon + HOUR))
        for t in wed.quarters(noon, noon + HOUR):
            assert who not in active[t]
            active[t].add(who)

    standby = 0
    occupied = defaultdict(set)
    for who, periods in duties.items():
        blocks = []
        for a, b in sorted(periods):
            blocks, gap = group(blocks, a, b)
            standby += gap
        assert post.limits(blocks)
        if who.startswith("T"):
            for a, b in blocks:
                for t in wed.quarters(a - Q, b):
                    assert who not in occupied[t]
                    occupied[t].add(who)
    assert standby == (34.5 if plan == "regroup" else 0)
    assert len(duties) == 19 + (plan == "new")
    for t, crew in full.items():
        assert active[t] <= occupied[t]
        assert occupied[t].isdisjoint(crew.staff.values()) and occupied[t].isdisjoint(
            tech[t]
        )
        assert len(active[t]) >= len(initial[t])
        assert len(crew.responders() | active[t]) >= 3
    return active, extra, standby


def lunch(day, full, active, lost, additional, *, delay=0, defer=False, absent="BR"):
    """Hold the morning loss through shift end. Count each urgent owner for 15 minutes."""
    at = instant(day, 12, 31)
    crew = slot(full, at)
    excluded = {lost} | {crew.staff[k] for k in absent}
    short = 0
    claims = {}
    for t in minutes(at, instant(day, 13, 15)):
        q = t.replace(minute=t.minute // 15 * 15)
        avail = (full[q].responders(defer=defer) | active[q]) - excluded
        if additional and (delay is None or t < at + delay * M):
            avail.discard(additional)
        short += len(avail) < 2
        if t <= at + 5 * M:
            for owner in sorted(avail - set(claims)):
                if len(claims) < 2:
                    claims[owner] = t
        for owner, start in claims.items():
            if t < start + Q:
                assert owner in avail
    actions = {owner: start + 3 * M for owner, start in claims.items()}
    return dict(
        actions=actions,
        by_1236=sum(t <= at + 5 * M for t in actions.values()),
        below_two_min=short,
        report_due=at + HOUR,
        appeal_due=at + DAY,
    )


def handback(day, full, active, owner, other, cases):
    received, end = instant(day, 12, 31), instant(day, 13, 15)
    reviews = [received + Q, received + 2 * Q]
    assert all(
        {owner, other} <= active[t.replace(minute=t.minute // 15 * 15)] for t in reviews
    )
    offer, accept = reviews[-1] + M, reviews[-1] + 3 * M
    due = min(end, offer + 5 * M, cases["report_due"])
    lead = slot(full, offer).staff["L"]
    assert slot(full, offer).away != "L" and accept < due < end
    assert owner not in active[end] and other in active[end]
    assert lead in full[end].responders() and lead not in {owner, other}
    return dict(
        report_owner=owner,
        appeal_owner=other,
        open_reviews=reviews,
        offer=offer,
        recipient=lead,
        assumed_acceptance=accept,
        accept_by=due,
        if_unanswered=stop_times(due),
        sender_ends=end,
    )


def analyze():
    previous = post.analyze()
    assert json.loads(json.dumps(previous, default=wed.local)) == json.loads(
        Path(__file__).with_name("f1-after-release.json").read_text(encoding="utf-8")
    )
    with redirect_stdout(StringIO()):
        feb, _, price = replay(FEB_END, {0, 1, 2}, True)
        windows = extra_cover(feb, price, price_checks(feb, price))
        full, _, _ = replay(
            wed.CUTOFF.astimezone(DC).date() - DAY, {0, 1, 2}, True, elapsed=True
        )
    jobs = post.assignments(full, windows)
    initial, tech, _, _, _ = wed.schedule(full, windows, True, True, True)
    base = json.loads(Path(__file__).with_name("f1-coverage.json").read_text())[
        "options"
    ]["wednesday_and_thursday"]
    for day in thu.THURSDAYS:
        check_existing(jobs, day)
        candidates = price_regrouping(jobs, day)
    controls = wed.unchanged(full, windows, feb)
    results = {}
    for plan in ("original", "new", "regroup"):
        active, extra, standby = schedule(jobs, windows, initial, full, tech, plan)
        current = dict(windows)
        for t in windows:
            if windows[t] not in active[t]:
                (current[t],) = active[t]
        assert wed.unchanged(full, current, feb) == controls
        weeks = []
        for day in thu.THURSDAYS:
            before = day - DAY
            assert wed.incident(full, active, tech, before) == wed.incident(
                full, initial, tech, before
            )
            start, noon = instant(day, 6, 16), instant(day, 12)
            lost = windows[instant(day, 4, 15)]
            reserve_id = slot(full, start).staff["R"]
            assert all(
                slot(full, t).staff["R"] == reserve_id != lost
                for t in minutes(start, noon)
            )
            assert full[noon].staff["R"] != reserve_id
            events = reserve.morning(day)
            assert events["loss_after_release"]["uncovered_min"]["fixed_96"] == 0
            assert events["both_unavailable"]["uncovered_min"]["fixed_96"] == 345
            who = extra[day]
            if who:
                assert who not in active[noon] and who not in active[noon + 5 * Q]
                assert all(
                    who in active[t] for t in wed.quarters(noon + Q, noon + 5 * Q)
                )
            samples = {
                missing or "none": lunch(day, full, active, lost, who, absent=missing)
                for missing in ("", "B", "BR")
            }
            assert [row["by_1236"] for row in samples.values()] == [2, 2, 1 + bool(who)]
            worst = samples["BR"]
            assert worst["below_two_min"] == (0 if who else 29)
            expected = {windows[noon + Q]} | ({who} if who else set())
            assert set(worst["actions"]) == expected
            assert all(t == instant(day, 12, 34) for t in worst["actions"].values())
            deferred = lunch(day, full, active, lost, who, delay=None, defer=True)
            assert deferred["by_1236"] == 2
            assert set(deferred["actions"]) == {
                full[noon].staff["L"],
                windows[noon + Q],
            }
            variants = {}
            transfer = None
            if who:
                for late in (2, 3, 5, None):
                    trial = lunch(day, full, active, lost, who, delay=late)
                    assert trial["by_1236"] == (2 if late == 2 else 1)
                    assert trial["below_two_min"] == (29 if late is None else late)
                    variants[str(late) if late is not None else "denied"] = trial
                assert full[noon + 4 * Q].away != "L"
                assert who in active[noon + 4 * Q] and who not in active[noon + 5 * Q]
                transfer = handback(day, full, active, who, windows[noon + Q], worst)
            if before == WED:
                example = dict(
                    losses=samples,
                    handback=transfer,
                    break_deferred_without_spare=deferred,
                    delay_from_receipt_min=variants,
                )
            weeks.append(
                dict(
                    thursday=day.isoformat(),
                    lost=lost,
                    retained_to_noon=reserve_id,
                    wed_0415=current[instant(before, 4, 15)],
                    thu_2015=current[instant(day, 20, 15)],
                    lunch_responder=windows[noon + Q],
                    new_owner=who,
                    by_deadline=worst["by_1236"],
                )
            )
        paid = 3.75 if plan != "original" else 0
        added = standby * 8 + paid * 40
        results[plan] = dict(
            headcount=38 + (plan == "new"),
            additional_weekly=added / 3,
            total_thursday=96 + added / 3,
            extra_standby_h=standby,
            feb_hours=base["feb_hours"] + paid + standby,
            feb_paid_usd=base["feb_paid_checks_usd"] + added,
            through_mar28_usd=base["through_mar28_paid_checks_usd"] + added,
            weeks=weeks,
            feb18=example,
        )
    held = {
        activated: base["feb_paid_checks_usd"] + 3 * (40 / 4 + 8) + activated * (40 - 8)
        for activated in range(4)
    }
    assert held[3] == results["new"]["feb_paid_usd"]
    return dict(
        status="Fictional roster and elapsed times only. No human approval.",
        fixed_T_block_price_increases=candidates,
        options=results,
        feb_with_T6_by_activated_weeks=held,
        loss=stop_times(instant(WED + DAY, 6, 16)),
        planned_break_guard=stop_times(instant(WED + DAY, 12, 15)),
        urgent_response=stop_times(instant(WED + DAY, 12, 31)),
        prior_controls_reproduced=True,
    )


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Run with assertions enabled")
    print(json.dumps(analyze(), indent=2, default=wed.local))
