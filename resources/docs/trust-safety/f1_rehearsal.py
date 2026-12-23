"""Deterministic F1 incident comparison. Output is fictional, with no service or staff access."""

import json
from collections import Counter
from contextlib import redirect_stdout
from datetime import date, timedelta
from io import StringIO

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

M = timedelta(minutes=1)
WED = date(2027, 2, 17)
SPRING = date(2027, 3, 14)
START = instant(WED, 12, 31)
RECEIPT = START + 3 * M
BACK = instant(WED, 13, 15)


def slot(grid, t):
    return grid[t.replace(minute=t.minute // 15 * 15, second=0)]


def minutes(start, stop):
    return (start + i * M for i in range((stop - start) // M))


def stop_times(failure, deterioration=None):
    """Proposed latest times only. No real confirmation, escalation or reopening."""
    escalate = failure + 5 * M
    if deterioration is not None:
        escalate = min(escalate, deterioration)
    return dict(stop=failure, verify_by=failure + 2 * M, escalate_by=escalate)


def routine_cases(ready, per_case=2):
    # R is retried. A appeals an unrelated resolved case. The same conflict-free
    # responder triages both in order before acknowledging R and starting review of A.
    receipts = {}
    for alias, t in [("R", RECEIPT), ("A", RECEIPT), ("R", RECEIPT + M)]:
        receipts.setdefault(alias, t)
    assert list(receipts.values()) == [RECEIPT, RECEIPT]
    cursor = max(ready, RECEIPT)
    cases = {}
    for alias, t in receipts.items():
        claim = cursor
        cursor += per_case * M
        cases[alias] = dict(
            claim=claim,
            page_if_unclaimed=claim > t + 2 * M,
            triaged=cursor,
            triage_late_min=max(0, (cursor - (t + 5 * M)) // M),
            case_due=t + DAY,
        )
    for alias, t in receipts.items():
        cursor += M
        action = "acknowledged" if alias == "R" else "review_started"
        cases[alias][action] = cursor
        cases[alias]["action_late_min"] = max(0, (cursor - (t + 30 * M)) // M)
    return cases


def break_loss(grid, extras, delay, per_case=2):
    # Delay is elapsed time from page to usable, independently authorized cover.
    # None models no extra responder or a failed activation. Endpoints are exclusive.
    counts = Counter()
    first_owner = owner = None
    second = START + 2 * M
    for t in minutes(START, BACK):
        crew = slot(grid, t)
        missing = {"D-B"}
        if t >= second:
            missing.add("K4-R")
        available = crew.responders(missing)
        if delay is not None and t >= START + delay * M:
            available.add(extras[t.replace(minute=t.minute // 15 * 15)])
        counts[len(available)] += 1
        if t >= RECEIPT and available and first_owner is None:
            first_owner, owner = t, sorted(available)[0]
    assert sum(counts.values()) == 44 and first_owner is not None
    assert {"D-L", "D-B"} <= slot(grid, BACK).responders()
    cases = routine_cases(first_owner, per_case)
    return dict(
        targets=stop_times(START, second),
        extra_ready_min=delay,
        below_two_min=counts[0] + counts[1],
        zero_min=counts[0],
        one_min=counts[1],
        owner=owner,
        waiting_min=(first_owner - RECEIPT) // M,
        triage_due=RECEIPT + 5 * M,
        routine_action_due=RECEIPT + 30 * M,
        cases=cases,
        missed_triages=sum(c["triage_late_min"] > 0 for c in cases.values()),
        missed_actions=sum(c["action_late_min"] > 0 for c in cases.values()),
    )


def noon(grid, extras):
    failure = instant(WED, 11, 45)
    change = instant(WED, 12)
    restored = instant(WED, 12, 30)
    assert slot(grid, failure).staff["R"] == "K2-R"
    assert slot(grid, change).staff["R"] == "K4-R"
    assert all(t not in extras for t in (failure, change))
    # Retain both core responders. Never substitute an absent reserve.
    # Rebook both safety breaks one quarter later, preserving the transfer overlap.
    for t in minutes(failure, instant(WED, 14, 30)):
        available = slot(grid, t).responders(defer=True)
        if t < restored:
            available.discard("K4-R")
        for offset, who in [(Q, "D-L"), (5 * Q, "D-B")]:
            if restored + offset <= t < restored + offset + 2 * Q:
                available.remove(who)
        assert len(available) >= 2
    return dict(
        targets=stop_times(failure),
        below_two_min=0,
        break_delay_min=15,
        lead_break=restored + Q,
        backup_break=restored + 5 * Q,
    )


def release(grid, extras, cause):
    failure = instant(WED, 17, 45)
    replacement = failure + 2 * HOUR
    missing = {"E-B", "K4-R"}
    assert cause in {"absent", "other client"}
    counts = Counter()
    for t in minutes(failure, replacement):
        assert t.replace(minute=t.minute // 15 * 15) not in extras
        seats = slot(grid, t).responders(missing)
        counts[len(seats)] += 1
        if t == instant(WED, 18):
            assert len(seats) == 1
    assert counts == {1: 120}
    assert len(slot(grid, replacement).responders({"E-B"})) == 2
    release_due = instant(WED, 18)
    enough = len(slot(grid, release_due).responders(missing)) >= 2
    return dict(
        cause=cause,
        targets=stop_times(failure),
        technical_verification="UNVERIFIED, request fallback"
        if cause == "other client"
        else "due, unmeasured",
        below_two_min=counts[1],
        zero_min=counts[0],
        earliest_second=replacement,
        batch="REVIEW" if enough else "SKIP",
    )


def urgent(grid, extras, t, *, appeal=False, late=False):
    spring = t.astimezone(DC).date() == SPRING
    initial = slot(grid, t)
    assert initial.duty != spring
    assert all(
        u.replace(minute=u.minute // 15 * 15) not in extras
        for u in minutes(t, t + 7 * M)
    )
    # Synthetic receipt, triage and recognition coincide. Test late acceptance
    # separately, including the interval when a pending offer has no reader.
    target = t + 5 * M
    due = t + DAY if appeal else min(t + DAY, t + HOUR)
    result = dict(
        targets=stop_times(t),
        response_by=target,
        case_due=due,
        action="review start" if appeal else "fresh acknowledgment",
    )
    if spring:
        assert initial.staff["L"] == slot(grid, target).staff["L"]
        action = t + 4 * M
    else:
        expiry = instant(WED + DAY)
        assert initial.staff["L"] == "E-L" and grid[expiry].staff["L"] == "A-L"
        acceptance = expiry + 4 * M if late else expiry - M / 2
        action = acceptance + M
        result.update(
            offered=t + M,
            accept_before=expiry,
            accepted=acceptance,
            transfer_missed=acceptance >= expiry,
            no_case_reader_min=max(0, (acceptance - expiry) // M),
        )
    result.update(
        response=action,
        late_min=max(0, (action - target) / M),
        page_at_two_min=action > t + 2 * M,
    )
    return result


def urgent_pair(grid, extras, delay, lost):
    """Additional Feb 18 stress case. Two urgent arrivals each occupy one owner for 15 min."""
    at = instant(WED + DAY, 12, 31)
    first = slot(grid, at)
    assert first.away == "L"
    missing = {first.staff[k] for k in lost}
    owners, counts = {}, Counter()
    for t in minutes(at, at + Q):
        available = slot(grid, t).responders(missing)
        if delay is not None and t >= at + delay * M:
            available.add(extras[t.replace(minute=t.minute // 15 * 15)])
        counts[len(available)] += 1
        assert set(owners) <= available
        for who in sorted(available - set(owners)):
            if len(owners) < 2:
                owners[who] = t
    # Parallel owners, two minutes for triage and one for acknowledgment or review start.
    return dict(
        triage_and_action_due=at + 5 * M,
        report_due=at + HOUR,
        appeal_due=at + DAY,
        on_time=sum(t + 3 * M <= at + 5 * M for t in owners.values()),
        unowned_at_15_min=2 - len(owners),
        below_two_min=counts[0] + counts[1],
        zero_min=counts[0],
    )


def sunday(grid, extras):
    t = instant(FEB_END, 19, 1)
    assert not slot(grid, t).duty and instant(FEB_END, 19) not in extras
    assert slot(grid, t).staff["L"] == "C-L"
    return dict(
        targets=stop_times(t),
        page_if_unclaimed=t + 2 * M,
        assumed_ack=t + 4 * M,
        respond_by=t + 5 * M,
        case_due=t + HOUR,
        if_no_owner="escalate at +5, keep closed",
    )


def restart_challenges():
    # One failed prerequisite at a time. These are model decisions, not API results.
    def screen(responders=2, urgent_appeals=0, current=True, approved=True):
        if responders < 2 or urgent_appeals or not current or not approved:
            return "HOLD"
        return "Require remaining F4 checks"

    assert screen() == "Require remaining F4 checks"
    return dict(
        one_responder=screen(responders=1),
        urgent_appeal=screen(urgent_appeals=1),
        stale_revision=screen(current=False),
        no_concurrence=screen(approved=False),
    )


def march_transfer(calendar):
    offered = instant(FEB_END, 23, 45)
    expires = instant(FEB_END + DAY)
    assert calendar[offered].staff["L"] == "C-L"
    if expires not in calendar:
        return dict(
            targets=stop_times(offered + 5 * M),
            no_successor_from=expires,
            recovery=None,
        )
    accepted = offered + 4 * M  # Hypothetical overlapping authorization only.
    assert accepted < expires and calendar[expires].staff["L"] == "D-L"
    return dict(
        offered=offered,
        accepted=accepted,
        transfer_by=offered + 5 * M,
        incoming=calendar[expires].staff["L"],
    )


def run():
    with redirect_stdout(StringIO()):
        feb, hours, base = replay(FEB_END, {0, 1, 2}, True)
        checked = price_checks(feb, base)
        windows = extra_cover(feb, base, checked)
        grid, _, through_march = replay(
            date(2027, 3, 28), {0, 1, 2}, True, elapsed=True
        )
        march_checked = price_checks(grid, through_march)

    assert all(grid[t] == s for t, s in feb.items())
    assert windows[instant(WED, 12, 30)] == "T2"
    assert windows[instant(WED + DAY, 12, 30)] == "T5"
    assert len(windows) == 216 and len(set(windows.values())) == 5
    assert instant(FEB_END + DAY) not in feb
    assert grid[instant(FEB_END + DAY)].staff["L"] == "D-L"
    midnight = instant(WED, 23, 58)
    rows = {}
    for label, delay, rate in [
        ("33", None, 0),
        ("38 standby", 5, 8),
        ("38 duty", 0, 40),
    ]:
        extras = windows if rate else {}
        extra_hours = len(extras) / 4
        prep = extra_hours / 8
        extra_pay = extra_hours * rate + prep * 40
        call = 40 - rate if rate == 8 else 0
        rows[label] = dict(
            feb_hours=sum(hours) + extra_hours + prep,
            feb_bundled=base + extra_pay,
            feb_checked=checked + extra_pay,
            one_extra_hour_delta=call,
            feb_checked_with_call=checked + extra_pay + call,
            through_mar28_checked=march_checked + extra_pay,
            noon=noon(grid, extras),
            double_loss=break_loss(grid, extras, delay),
            batch=release(grid, extras, "absent"),
            conflict=release(grid, extras, "other client"),
            midnight_report=urgent(grid, extras, midnight),
            late_transfer=urgent(grid, extras, midnight, late=True),
            midnight_appeal=urgent(grid, extras, midnight, appeal=True),
            feb18_urgent_pair={
                lost or "none": urgent_pair(grid, extras, delay, lost)
                for lost in ("", "B", "BR")
            },
            sunday=sunday(grid, extras),
            spring=urgent(grid, extras, instant(SPRING, 1, 59)),
            missing_successor=march_transfer(feb),
            extended_roster=march_transfer(grid),
            restart=restart_challenges(),
        )

    for field in (
        "noon",
        "batch",
        "conflict",
        "midnight_report",
        "late_transfer",
        "midnight_appeal",
        "sunday",
        "spring",
        "missing_successor",
        "extended_roster",
        "restart",
    ):
        assert all(row[field] == rows["33"][field] for row in rows.values())
    for row in rows.values():
        assert set(row["restart"].values()) == {"HOLD"}
        assert row["batch"]["batch"] == row["conflict"]["batch"] == "SKIP"
        assert (
            row["midnight_report"]["late_min"]
            == row["midnight_appeal"]["late_min"]
            == 0
        )
        assert row["late_transfer"]["late_min"] == 2
        assert row["late_transfer"]["no_case_reader_min"] == 4
        assert row["spring"]["response_by"] == instant(SPRING, 3, 4)
        assert row["spring"]["case_due"] == instant(SPRING, 3, 59)
    loss = [row["double_loss"] for row in rows.values()]
    assert [r["below_two_min"] for r in loss] == [44, 29, 27]
    assert [r["zero_min"] for r in loss] == [27, 3, 0]
    assert [r["missed_triages"] for r in loss] == [2, 1, 0]
    assert [r["missed_actions"] for r in loss] == [2, 0, 0]
    assert [r["feb_checked_with_call"] for r in rows.values()] == [61596, 62330, 64026]
    assert [r["through_mar28_checked"] for r in rows.values()] == [
        116668,
        117370,
        119098,
    ]
    pairs = [r["feb18_urgent_pair"] for r in rows.values()]
    assert [p["none"]["on_time"] for p in pairs] == [2, 2, 2]
    assert [p["B"]["on_time"] for p in pairs] == [1, 1, 2]
    assert [p["BR"]["on_time"] for p in pairs] == [0, 0, 1]
    assert [p["BR"]["zero_min"] for p in pairs] == [15, 5, 0]
    assert break_loss(grid, windows, None) == rows["33"]["double_loss"]
    sensitivity = {}
    for duration in (1, 2, 3):
        trials = [break_loss(grid, windows, d, duration) for d in range(45)]
        sensitivity[duration] = max(
            (d for d, r in enumerate(trials) if not r["missed_triages"]), default=None
        )
        assert all(
            r["zero_min"] == min(27, max(0, d - 2)) for d, r in enumerate(trials)
        )
    assert sensitivity == {1: 6, 2: 4, 3: None}
    return dict(
        scope="Synthetic DC planning only. All responses assumed. No approval.",
        results=rows,
        max_delay_by_triage_minutes=sensitivity,
    )


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Run with assertions enabled")
    print(json.dumps(run(), indent=2, default=lambda t: t.astimezone(DC).isoformat()))
