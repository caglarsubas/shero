"""Offline DC roster exercise. Compare Thursday relief against the saved F1 replay."""

import json
from contextlib import redirect_stdout
from dataclasses import replace
from io import StringIO
from pathlib import Path

import f1_coverage as wed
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


THURSDAYS = [d + DAY for d in wed.WEDNESDAYS]


def existing_assignments(windows):
    for a, b, who in wed.blocks(windows):
        d = a.astimezone(DC).date()
        if d in wed.WEDNESDAYS and a == instant(d, 20, 15):
            a = instant(d, 12, 15)
        yield a, b, who


def search(windows, d):
    """Hold every existing T duty, every scheduled break and the Wednesday plan fixed."""
    jobs = list(existing_assignments(windows))
    start, end = instant(d, 12, 15), instant(d, 13, 15)
    people = set(windows.values())
    assert len(jobs) == 27 and len(people) == 5

    def fits(person, a, b, omit=None):
        return b - a <= 12 * HOUR and all(
            y + wed.REST <= a - Q or b + wed.REST <= x - Q
            for x, y, p in jobs
            if p == person and x != omit
        )

    assert not any(fits(p, start, end) for p in people)
    feasible = []
    for a, b, who in jobs:
        if who == windows[start]:
            continue
        if fits(who, min(a, start), max(b, end), omit=a):
            feasible.append((who, a, b))
    morning = instant(d, 4, 15)
    assert feasible == [(windows[morning], morning, morning + 2 * HOUR)]
    person, _, first_end = feasible[0]
    # Keep the early double cover intact until 06:15. Retain the paid noon
    # recheck and the 15 minutes either side of the full lead break.
    activation = (end - (start - Q)) / HOUR
    waiting = (start - Q - first_end) / HOUR
    full = 40 * activation + 8 * waiting
    prices = {
        t: full - 8 * ((start - Q - t) / HOUR) for t in wed.quarters(first_end, start)
    }
    assert len(prices) == 24 and (min(prices.values()), max(prices.values())) == (
        50,
        96,
    )
    assert min(prices, key=prices.get) == first_end
    return person, activation, waiting, full, min(prices.values())


def transfer(grid, windows, ready):
    """Reuse one standby assignment. No extra responder is counted during that interval."""
    roster = grid.copy()
    plan = []
    for day in THURSDAYS:
        person, duty, saved, extension, net = search(windows, day)
        first_end, noon = instant(day, 6, 15), instant(day, 12)
        outgoing = grid[first_end].staff["R"]
        incoming = grid[noon].staff["R"]
        regular = windows[noon + Q]
        assert len({outgoing, incoming, person, regular}) == 4
        assert grid[first_end - Q].staff["R"] == outgoing
        assert all(
            person in ready[t] for t in wed.quarters(instant(day, 4, 15), first_end)
        )
        for t in wed.quarters(first_end, noon):
            old = grid[t]
            assert old.staff["R"] == outgoing and old.away not in ("L", "B")
            assert not ready[t] and old.duty and person not in old.staff.values()
            roster[t] = replace(old, staff={**old.staff, "R": person})
        assert roster[noon - Q].staff["R"] == person
        assert roster[noon].staff["R"] == incoming and not ready[noon]
        for t in wed.quarters(noon + Q, noon + 5 * Q):
            assert ready[t] == {person, regular}
        assert person not in ready[noon + 5 * Q]
        plan.append(
            dict(
                thursday=day.isoformat(),
                reserve_until_0615=outgoing,
                reserve_to_noon=person,
                reserve_from_noon=incoming,
                lunch_extra=regular,
                end_times_checked=24,
                additional_duty_h=duty,
                standby_reassigned_h=saved,
                extension_usd=extension,
                transfer_usd=net,
            )
        )
    return roster, plan


def compare(grid, roster, base_ready, ready, tech):
    """Check baseline seats at every interval and each break, including operator relief."""
    changed = breaks = offer_quarters = 0
    for t, crew in roster.items():
        old = grid[t]
        assert len(crew.staff) == len(set(crew.staff.values()))
        assert ready[t].isdisjoint(crew.staff.values()) and tech[t].isdisjoint(ready[t])
        assert base_ready[t] <= ready[t]
        assert crew.staff["R"] not in tech[t]
        if old != crew:
            changed += 1
            assert t.astimezone(DC).date() in THURSDAYS
            assert old.away not in ("L", "B") and old.duty and not ready[t]
        assert len(crew.responders()) >= 2
        if crew.away:
            breaks += 1
            assert crew.staff["X"] not in crew.responders() | ready[t]
            if crew.away in ("L", "B"):
                assert len(crew.responders() | ready[t]) >= 3
        if not crew.duty:
            continue
        # Only scheduled active responders count, never the on-call reserve.
        active = {crew.staff[k] for k in "LB" if k != crew.away} | ready[t]
        if crew.away in ("L", "B"):
            active.add(crew.staff["R"])
        assert len(active) >= 2
        assert crew.staff["X" if crew.away == "O" else "O"] not in active
        if any(
            instant(d, 18) <= t < instant(d, 18) + 48 * HOUR for d in wed.WEDNESDAYS
        ):
            offer_quarters += 1
    assert (len(roster), changed, breaks, offer_quarters) == (4700, 69, 162, 576)
    return dict(
        quarters=len(roster),
        reserve_changes_in_quarters=changed,
        full_breaks=breaks // 2,
        offer_quarters=offer_quarters,
    )


def stress(roster, ready, day, *, delay=0):
    """Remove backup and regular relief. Each case needs its own owner for 15 minutes."""
    arrival = instant(day, 12, 31)
    lead_back = instant(day, 13)
    first = slot(roster, arrival)
    absent = {first.staff[k] for k in "BR"}
    extra = roster[instant(day, 11, 45)].staff["R"]
    assert extra in ready[instant(day, 12, 30)] and extra not in absent
    claimed = {}
    short = 0
    for t in minutes(arrival, lead_back + Q):
        q = t.replace(minute=t.minute // 15 * 15)
        eligible = roster[q].responders(absent) | ready[q]
        if delay is None or t < arrival + delay * M:
            eligible.discard(extra)
        short += len(eligible) < 2
        for owner, when in claimed.items():
            if t < when + Q:
                assert owner in eligible
        # No sequential reassignment to rescue a missed parallel response.
        if t <= arrival + 5 * M:
            for who in sorted(eligible - set(claimed)):
                if len(claimed) < 2:
                    claimed[who] = t
    finished = {p: t + 3 * M for p, t in claimed.items()}
    return dict(
        below_two_min=short,
        first_actions=finished,
        on_time=sum(at <= arrival + 5 * M for at in finished.values()),
    )


def handovers(grid, roster, ready, d):
    """Independent losses. Do not assume the departing person will stay on call."""

    def at(h, m=0):
        return instant(d, h, m)

    morning, noon, expiry = at(6, 15), at(12), at(13, 15)
    t = roster[noon - Q].staff["R"]
    outgoing = grid[morning].staff["R"]
    assert t in ready[morning - Q] and t not in ready[morning]
    assert outgoing != t and roster[morning - Q].staff["R"] == outgoing
    assert roster[noon].staff["R"] != t
    # If T loses access and the old shift ended, the ordinary lead and
    # backup remain, but the new plan has no standby reserve until noon.
    gap = retained = 0
    for q in wed.quarters(morning, noon):
        gap += 15 * (roster[q].staff["R"] == t)
        retained += 15 * (grid[q].staff["R"] == t)
        assert len(roster[q].responders({t})) == 2
    assert (gap, retained) == (345, 0)
    # A missed or conflicted noon activation must not leave two credited owners.
    unavailable = {q: ready[q] - {t} for q in wed.quarters(noon + Q, expiry)}
    assert wed.urgent_pair(roster, unavailable, d, "BR")["by_deadline"] == 1
    report = at(12, 31)
    reviews = [report + Q, report + 2 * Q]
    assert all(t in ready[x.replace(minute=x.minute // 15 * 15)] for x in reviews)
    offer, accepted = at(13, 2), at(13, 4)
    due = min(offer + 5 * M, expiry, report + HOUR)
    assert reviews[-1] < offer < accepted < due
    assert roster[at(13)].away != "L" and t not in ready[expiry]
    return dict(
        morning_offer_missed=stop_times(at(6, 5)),
        no_replacement_reserve_min=gap,
        extension_missing_reserve_min=retained,
        failed_reactivation=stop_times(noon),
        urgent_stop=stop_times(report),
        pending_reviews=reviews,
        return_offer=offer,
        assumed_acceptance=accepted,
        accept_by=due,
        missed_return=stop_times(due),
    )


def analyze():
    baseline = wed.analyze()
    assert json.loads(json.dumps(baseline, default=wed.local)) == json.loads(
        Path(__file__).with_name("f1-coverage.json").read_text(encoding="utf-8")
    )
    with redirect_stdout(StringIO()):
        feb, _, price = replay(FEB_END, {0, 1, 2}, True)
        windows = extra_cover(feb, price, price_checks(feb, price))
        grid, _, _ = replay(
            wed.CUTOFF.astimezone(DC).date() - DAY, {0, 1, 2}, True, elapsed=True
        )
    base_ready, tech, hours, _, _ = wed.schedule(grid, windows, True, True, False)
    ready, tech2, full_hours, rest, peak = wed.schedule(grid, windows, True, True, True)
    assert tech == tech2
    roster, shifts = transfer(grid, windows, ready)
    checks = compare(grid, roster, base_ready, ready, tech)
    controls = wed.unchanged(roster, windows, feb)
    assert controls == baseline["unchanged_incidents"]
    recurring = []
    for d in wed.WEDNESDAYS:
        before = wed.incident(grid, base_ready, tech, d)
        after = wed.incident(roster, ready, tech, d)
        assert before == after
        results = {}
        for lost in ("", "B", "BR"):
            current = wed.urgent_pair(roster, ready, d + DAY, lost)
            assert current == wed.urgent_pair(grid, ready, d + DAY, lost)
            assert current["by_deadline"] == 2 and current["action_at"] < current["due"]
            assert wed.urgent_pair(grid, base_ready, d + DAY, lost)["by_deadline"] == (
                1 if lost == "BR" else 2
            )
            results[lost or "none"] = current
        scenarios = {
            str(delay) if delay is not None else "denied": stress(
                roster, ready, d + DAY, delay=delay
            )
            for delay in (0, 2, 3, None)
        }
        assert [(r["below_two_min"], r["on_time"]) for r in scenarios.values()] == [
            (0, 2),
            (2, 2),
            (3, 1),
            (29, 1),
        ]
        transfers = handovers(grid, roster, ready, d + DAY)
        if d == WED:
            assert after == baseline["options"]["wednesday"]["wednesday"]
            assert results == baseline["options"]["wednesday_and_thursday"]["thursday"]
            feb18 = dict(
                losses=results,
                extra_delay_from_receipt_min=scenarios,
                handovers=transfers,
            )
        recurring.append(
            dict(
                wednesday=d.isoformat(),
                same_wednesday_replay=before == after,
                owners=results["BR"]["owners"],
                on_time=results["BR"]["by_deadline"],
            )
        )
    protected = baseline["options"]["wednesday"]
    extension = baseline["options"]["wednesday_and_thursday"]
    saved = sum(row["standby_reassigned_h"] for row in shifts)
    extra = full_hours - hours
    assert extra["standby"] == saved == 17.25 and extra["duty"] == 3.75
    price = dict(
        added_per_week=shifts[0]["transfer_usd"],
        feb_hours=extension["feb_hours"] - saved,
        feb_paid_checks=extension["feb_paid_checks_usd"] - saved * 8,
        feb_bundled=extension["feb_bundled_usd"] - saved * 8,
        through_mar28=extension["through_mar28_paid_checks_usd"] - saved * 8,
        feb_saving=saved * 8,
    )
    assert (
        price["feb_paid_checks"]
        == protected["feb_paid_checks_usd"] + 40 * extra["duty"]
    )
    return dict(
        status="Fictional offline replay. Rates and all actions assumed. No approval.",
        checks=checks,
        shortest_rest_h=rest,
        peak_week_h=peak,
        cost_usd=price,
        shifts=shifts,
        weeks=recurring,
        feb18=feb18,
        same_other_incidents=controls == baseline["unchanged_incidents"],
    )


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Run with assertions enabled")
    print(json.dumps(analyze(), indent=2, default=wed.local))
