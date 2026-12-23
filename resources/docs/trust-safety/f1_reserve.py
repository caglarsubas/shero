"""Fictional F1 exercise. Only the local rosters and saved Thursday replay are inputs."""

import json
from contextlib import redirect_stdout
from io import StringIO
from itertools import product
from pathlib import Path

import f1_coverage as wed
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


def decision(
    day,
    *,
    accepted=4,
    first_check=True,
    final_check=True,
    current=True,
    operator=True,
    free_of_conflict=True,
    outgoing=True,
):
    """Proposed roster rule. A failed takeover never shortens the original assignment."""
    offer = instant(day, 6)
    boundary = offer + Q
    if not first_check:
        failure = offer
    elif accepted is None or accepted > 5:
        failure = offer + 5 * M
    elif not (final_check and current and operator and free_of_conflict and outgoing):
        failure = boundary
    else:
        failure = None
    return dict(
        release_at_0615=failure is None,
        paid_to=boundary if failure is None else instant(day, 12),
        response=stop_times(failure) if failure else None,
        outgoing_usable=outgoing,
    )


def exposure(day, until, loss, *, outgoing=True):
    """Minute-by-minute standby only. Core lead and backup are never the spare."""
    begin, end = instant(day, 6, 15), instant(day, 12)
    return sum(
        not ((outgoing and t < until) or (loss is None or t < loss))
        for t in minutes(begin, end)
    )


def morning(day):
    begin, end = instant(day, 6, 15), instant(day, 12)
    stops = list(wed.quarters(begin, end + Q))
    missing = [exposure(day, stop, begin) for stop in stops]
    assert missing == list(range(345, -1, -15))
    events = {}
    for name, args, loss, expected_gap in [
        ("accepted_by_0605", dict(accepted=5), None, (0, 0, 0)),
        ("rejected_at_0600", dict(first_check=False), begin, (345, 0, 0)),
        ("unanswered", dict(accepted=None), begin, (345, 0, 0)),
        ("late_0606", dict(accepted=6), begin, (345, 0, 0)),
        ("final_check_lost", dict(final_check=False), begin, (345, 0, 0)),
        ("stale_confirmation", dict(current=False), begin, (345, 0, 0)),
        ("operator_missing", dict(operator=False), begin, (345, 0, 0)),
        ("incoming_busy", dict(free_of_conflict=False), begin, (345, 0, 0)),
        (
            "both_unavailable",
            dict(final_check=False, outgoing=False),
            begin,
            (345, 345, 345),
        ),
        ("loss_after_release", {}, begin + M, (344, 344, 0)),
    ]:
        verdict = decision(day, **args)
        early = name in ("accepted_by_0605", "loss_after_release")
        assert verdict["release_at_0615"] == early
        gaps = [
            exposure(day, cutoff, loss, outgoing=verdict["outgoing_usable"])
            for cutoff in (begin, verdict["paid_to"], end)
        ]
        assert tuple(gaps) == expected_gap
        if name == "loss_after_release":
            verdict["response"] = stop_times(loss)
        events[name] = dict(
            **verdict,
            uncovered_min=dict(zip(("fixed_50", "conditional", "fixed_96"), gaps)),
            added_usd=50 + ((verdict["paid_to"] - begin) / HOUR) * 8,
        )
    assert events["late_0606"]["response"] == events["unanswered"]["response"]
    assert events["final_check_lost"]["response"]["verify_by"] == instant(day, 6, 17)
    # No binding assignment beyond 06:15 means no credit, even if pay was budgeted.
    assert exposure(day, end, begin, outgoing=False) == 345
    return events


def calendar(full, short, ready, tech, windows, feb, flags, original):
    """All combinations of keeping the original reserve on the three Thursdays."""
    roster = short.copy()
    retained = 0
    for d, keep in zip(thu.THURSDAYS, flags):
        result = decision(d, final_check=not keep)
        start, noon = instant(d, 6, 15), instant(d, 12)
        for q in wed.quarters(start, result["paid_to"]):
            roster[q] = full[q]
            retained += 1
        for q in wed.quarters(start, noon):
            reserve = roster[q].staff["R"]
            if keep:
                assert reserve == full[start].staff["R"] != short[start].staff["R"]
            else:
                assert reserve == short[start].staff["R"]
            assert not ready[q] and reserve not in tech[q]
            assert len(roster[q].responders()) == 3
        assert roster[noon].staff["R"] != roster[noon - Q].staff["R"]
        assert roster[noon].staff["R"] == full[noon].staff["R"]
        assert not ready[noon]  # Rechecking access is never active lunch cover.
    assert retained == sum(flags) * 23
    assert all(
        (row == short[t] or row == full[t])
        and (row == full[t] or t.astimezone(DC).date() in thu.THURSDAYS)
        for t, row in roster.items()
    )
    assert wed.unchanged(roster, windows, feb) == original
    for d in wed.WEDNESDAYS:
        result = wed.incident(roster, ready, tech, d)
        assert result == wed.incident(full, ready, tech, d)
        assert not any(
            result[k]
            for k in (
                "lunch_below_two",
                "release_below_two",
                "minutes_without_engineer_if_diverted",
                "short_quarters_in_48h_from_1800",
            )
        )
        assert result["missed_with_diversion"] == "STOP / SKIP"
        for lost in ("", "B", "BR"):
            double = wed.urgent_pair(roster, ready, d + DAY, lost)
            assert double == wed.urgent_pair(full, ready, d + DAY, lost)
            assert double["by_deadline"] == 2 and double["action_at"] == instant(
                d + DAY, 12, 34
            )
    return retained / 4


def noon_controls(full, short, ready, day):
    """The 06:15 decision does not establish eligibility for either urgent case."""
    noon = instant(day, 12)
    outgoing = full[noon - Q].staff["R"]
    extra = short[noon - Q].staff["R"]
    assert outgoing != extra and outgoing != full[noon].staff["R"]
    assert all(
        outgoing not in (slot(full, t).responders() | ready[t])
        for t in wed.quarters(noon, noon + 5 * Q)
    )
    unavailable = {q: ready[q] - {extra} for q in wed.quarters(noon + Q, noon + 5 * Q)}
    trials = {}
    for name, crew in (("fresh_access", ready), ("still_missing", unavailable)):
        trials[name] = {
            lost or "none": wed.urgent_pair(full, crew, day, lost)["by_deadline"]
            for lost in ("", "B", "BR")
        }
    assert list(trials["fresh_access"].values()) == [2, 2, 2]
    assert list(trials["still_missing"].values()) == [2, 2, 1]
    trials["missing_successor_at_1145"] = stop_times(noon - Q)
    trials["missed_1150_deadline"] = stop_times(noon - Q + 5 * M)
    return trials


def analyze():
    previous = thu.analyze()
    assert json.loads(json.dumps(previous, default=wed.local)) == json.loads(
        Path(__file__).with_name("f1-thursday.json").read_text(encoding="utf-8")
    )
    with redirect_stdout(StringIO()):
        feb, _, price = replay(FEB_END, {0, 1, 2}, True)
        windows = extra_cover(feb, price, price_checks(feb, price))
        full, _, _ = replay(
            wed.CUTOFF.astimezone(DC).date() - DAY, {0, 1, 2}, True, elapsed=True
        )
    ready, tech, _, rest, peak = wed.schedule(full, windows, True, True, True)
    short, _ = thu.transfer(full, windows, ready)
    original = wed.unchanged(full, windows, feb)
    assignments = []
    for day in thu.THURSDAYS:
        checks = morning(day)
        lunch = noon_controls(full, short, ready, day)
        at_six, noon = instant(day, 6), instant(day, 12)
        outgoing = full[at_six].staff["R"]
        incoming = short[at_six + Q].staff["R"]
        assert all(
            full[t].staff["R"] == outgoing for t in wed.quarters(instant(day), noon)
        )
        assert full[noon].staff["R"] != outgoing and ready[at_six] == {incoming}
        assert len(tech[at_six]) == 1
        assignments.append(
            dict(
                thursday=day.isoformat(),
                booked_until_noon=outgoing,
                proposed_replacement=incoming,
                noon_reserve=full[noon].staff["R"],
                morning_operator=full[at_six].staff["O"],
                alternate=full[at_six].staff["X"],
                engineer=next(iter(tech[at_six])),
                noon_operator=full[noon].staff["O"],
            )
        )
        if day == WED + DAY:
            middle = dict(morning=checks, lunch=lunch)
    costs = {}
    base = previous["cost_usd"]
    for flags in product((False, True), repeat=3):
        h = calendar(full, short, ready, tech, windows, feb, flags, original)
        n = sum(flags)
        row = dict(
            thursday_total_usd=3 * base["added_per_week"] + h * 8,
            feb_hours=base["feb_hours"] + h,
            feb_paid_checks_usd=base["feb_paid_checks"] + h * 8,
            through_mar28_usd=base["through_mar28"] + h * 8,
            saving_vs_96_usd=base["feb_saving"] - h * 8,
        )
        assert row == costs.setdefault(n, row)
    assert (
        costs[3]["feb_paid_checks_usd"] == 65220 and costs[3]["saving_vs_96_usd"] == 0
    )
    return dict(
        status="Offline fiction. Early release assumes no fee. Budget full shifts absent evidence.",
        calendars=8,
        shifts=assignments,
        checks={
            k: previous["checks"][k]
            for k in ("quarters", "full_breaks", "offer_quarters")
        },
        cutoffs_tested_per_week=24,
        unconfirmed_booking_gap_min=345,
        min_rest_h=rest,
        peak_week_h=peak,
        by_thursdays_retained=costs,
        feb18=middle,
        earlier_controls_reproduced=True,
    )


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Run with assertions enabled")
    print(json.dumps(analyze(), indent=2, default=wed.local))
