"""Fictional F1 staffing only. The 06:16 absence persists and T6 fails at 12:15."""

import json
from contextlib import redirect_stdout
from dataclasses import replace
from io import StringIO
from pathlib import Path

import f1_after_release as post
import f1_coverage as wed
import f1_lunch as prior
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
from f1_rehearsal import M, WED, minutes, stop_times
from f1_thursday import THURSDAYS


def later_break(grid, recovery, backup, end):
    """Keep both relief staff paid through handback. Move only the lead's break."""
    options = []
    for start in wed.quarters(recovery + Q, end):
        finish = start + 3 * Q
        if finish > end or any(
            grid[t].away for t in wed.quarters(start, start + 2 * Q)
        ):
            continue
        # Each relief worker covers just one break. The two breaks cannot overlap.
        assert start >= backup + 2 * Q
        extension = (finish - (backup + 3 * Q)) / HOUR
        options.append((extension * (40 + 40 - 8), start, finish))
    return min(options)


def prepare(grid, ready, jobs, windows, tech, move):
    """No staffing credit for failed shifts, briefings or a standby page."""
    roster = dict(grid)
    active = {q: set(staff) for q, staff in ready.items()}
    shifts = {who: list(blocks) for who, blocks in jobs.items()}
    prices = set()
    for d in THURSDAYS:
        noon = instant(d, 12)
        check, recovery, end = noon + Q, noon + 5 * Q, noon + 9 * Q
        early, lunch = windows[instant(d, 4, 15)], windows[check]
        assert active[check] == {early, lunch, "T6"}
        shifts.setdefault("T6", []).append((check, recovery))
        for t in wed.quarters(check, recovery):
            active[t] -= {early, "T6"}
        if move:
            cost, start, finish = later_break(
                grid, recovery, instant(d, 13, 30), instant(d, 15, 45)
            )
            assert (cost, start, finish) == (36, instant(d, 14), end + 2 * Q)
            for t in wed.quarters(check + Q, check + 3 * Q):
                assert grid[t].away == "L"
                roster[t] = replace(grid[t], away="")
            for t in wed.quarters(start, start + 2 * Q):
                roster[t] = replace(grid[t], away="L")
            shifts[lunch].remove((check, end))
            shifts[lunch].append((check, finish))
            for t in wed.quarters(end, finish):
                assert not active[t]
                active[t].add(lunch)
            added_hours = (finish - end) / HOUR
        else:
            shifts.setdefault("T7", []).append((check, recovery))
            for t in wed.quarters(check, recovery):
                active[t].add("T7")
            assert "T7" not in active[noon] | active[recovery]
            added_hours = (recovery - noon) / HOUR
            cost = added_hours * 40
        prices.add((cost, added_hours))
        for t in wed.quarters(noon, instant(d, 14, 45)):
            assert active[t].isdisjoint(grid[t].staff.values())
            assert active[t].isdisjoint(tech[t])
            if roster[t].away == "L":
                # No lead release unless both distinct substitutes cover the whole block.
                pair = {lunch, roster[t].staff["R"] if move else "T7"}
                assert len(pair) == 2
                start = instant(d, 14) if move else instant(d, 12, 30)
                for q in wed.quarters(start - Q, start + 3 * Q):
                    cover = active[q] | ({roster[q].staff["R"]} if move else set())
                    assert pair <= cover
    assert all(post.limits(blocks) for blocks in shifts.values())
    assert sum(bool(s.away) for s in roster.values()) == 81 * 2
    ((cost, added_hours),) = prices
    return roster, active, cost, added_hours


def ownership(d, roster, active, response, move):
    """Minute checks through handback. Keep both cases open to stress the due time."""
    received, recovery = instant(d, 12, 31), instant(d, 13, 15)
    lead, backup, relief = [roster[recovery].staff[k] for k in "LBR"]
    (lunch,) = active[recovery]
    owners = {"report": lead if move else "T7", "appeal": lunch}
    assert set(owners.values()) == set(response["actions"])
    transfers = (
        [
            (13, 17, "report", relief),
            (14, 2, "appeal", backup),
            (14, 32, "report", lead),
        ]
        if move
        else [(13, 2, "report", lead), (14, 2, "appeal", backup)]
    )
    log, reviews = [], []
    two_only = 0
    pending = None
    relief_end = instant(d, 14, 45 if move else 15)
    for t in minutes(received, instant(d, 14, 45)):
        q = t.replace(minute=t.minute // 15 * 15)
        crew = roster[q]
        available = {crew.staff[k] for k in "LB" if crew.away != k} | active[q]
        # Regular relief is paid on duty through both handbacks, then on standby.
        if t < recovery:
            available.discard(backup)
        elif t < relief_end:
            available.add(relief)
        assert crew.staff["X" if crew.away == "O" else "O"] not in available
        assert "T6" not in available and len(available) >= 2
        assert len(set(owners.values())) == 2 and set(owners.values()) <= available
        two_only += len(available) == 2 and t < recovery
        if t >= recovery and crew.away in ("L", "B"):
            assert {lunch, relief} <= available and len(available) >= 3
        if t > received and not (t - received) % Q:
            reviews.append(dict(at=t, **owners))
        for h, m, case, recipient in transfers:
            if t == instant(d, h, m):
                assert pending is None and recipient in available - set(owners.values())
                due = response[case + "_due"]
                # If already overdue, require escalation and a fresh review first.
                if due <= t:
                    assert any(r["at"] == due for r in reviews)
                    assert reviews[-1]["at"] == t - M
                deadline = min(t + 5 * M, due) if due > t else t + 5 * M
                pending = dict(
                    case=case,
                    sender=owners[case],
                    recipient=recipient,
                    offer=t,
                    assume_accept=t + 2 * M,
                    accept_by=deadline,
                    if_unanswered=stop_times(deadline),
                )
        if pending:
            assert pending["recipient"] in available
            if t == pending["assume_accept"]:
                assert t < pending["accept_by"]
                owners[pending["case"]] = pending["recipient"]
                log.append(pending)
                pending = None
    assert owners == {"report": lead, "appeal": backup}
    assert len(log) == len(transfers) and len(reviews) == 8
    assert two_only == (44 if move else 29)
    # Separate failure control. Neither absent responder returns. Hold every
    # remaining responder break. No automatic overtime or transfer on expiry.
    assert all(active[t] == {lunch} for t in wed.quarters(recovery, relief_end))
    assert not active[relief_end] and roster[relief_end].staff["L"] == lead
    return dict(
        exactly_two_before_recovery_min=two_only,
        if_neither_returns_only_lead_from=relief_end,
        handoffs=log,
        reviews=reviews,
        unresolved_report_escalation=stop_times(response["report_due"]),
    )


def analyze():
    previous = prior.analyze()
    assert json.loads(json.dumps(previous, default=wed.local)) == json.loads(
        Path(__file__).with_name("f1-lunch.json").read_text(encoding="utf-8")
    )
    base = previous["options"]["new"]
    with redirect_stdout(StringIO()):
        feb, _, price = replay(FEB_END, {0, 1, 2}, True)
        windows = extra_cover(feb, price, price_checks(feb, price))
        grid, _, _ = replay(
            wed.CUTOFF.astimezone(DC).date() - DAY, {0, 1, 2}, True, elapsed=True
        )
    jobs = post.assignments(grid, windows)
    initial, tech, _, _, _ = wed.schedule(grid, windows, True, True, True)
    ready, _, _ = prior.schedule(jobs, windows, initial, grid, tech, "new")
    options = {}
    for move in (False, True):
        roster, active, extra, added_hours = prepare(
            grid, ready, jobs, windows, tech, move
        )
        weeks = []
        for d in THURSDAYS:
            before = d - DAY
            wednesday = wed.incident(roster, active, tech, before)
            assert wednesday == wed.incident(grid, ready, tech, before)
            assert wednesday["missed_with_diversion"] == "STOP / SKIP"
            assert wednesday["short_quarters_in_48h_from_1800"] == 0
            early = windows[instant(d, 4, 15)]
            check = instant(d, 12, 15)
            # The existing 19 safety staff cannot take one more block. T6 failed.
            prior.check_existing(jobs, d)
            assert "T6" not in jobs and all(
                not ({early, "T6"} & active[t])
                for t in wed.quarters(check, check + HOUR)
            )
            samples = {
                loss or "neither": prior.lunch(
                    d, roster, active, early, None, absent=loss
                )
                for loss in ("", "B", "BR")
            }
            assert all(
                s["by_1236"] == 2 and s["below_two_min"] == 0 for s in samples.values()
            )
            worst = samples["BR"]
            assert set(worst["actions"].values()) == {instant(d, 12, 34)}
            followup = ownership(d, roster, active, worst, move)
            if not move:
                variants = {}
                for lag in (2, 3, 5, None):
                    case = prior.lunch(d, grid, active, early, "T7", delay=lag)
                    assert case["by_1236"] == (2 if lag == 2 else 1)
                    assert case["below_two_min"] == (29 if lag is None else lag)
                    if lag is not None:
                        assert case["actions"]["T7"] == instant(d, 12, 34) + lag * M
                    variants[str(lag) if lag else "denied"] = case
                assert variants["denied"] == prior.lunch(d, grid, initial, early, None)
                assert (
                    prior.lunch(d, grid, initial, early, None, defer=True)["by_1236"]
                    == 2
                )
                if before == WED:
                    controls = variants
            if before == WED:
                example = dict(losses=samples, **followup)
            weeks.append(
                dict(
                    day=d.isoformat(),
                    morning_loss=early,
                    actions=worst["actions"],
                    on_time=worst["by_1236"],
                    below_two_min=worst["below_two_min"],
                )
            )
        # K-R is already on the roster. Converting standby adds pay but no hours.
        options["move_lead" if move else "fixed_break"] = dict(
            people=base["headcount"] + (not move),
            extra_per_failure=extra,
            thursday_usd=base["total_thursday"] + extra,
            feb_hours=base["feb_hours"] + len(weeks) * added_hours,
            feb_usd=base["feb_paid_usd"] + len(weeks) * extra,
            through_mar28_usd=base["through_mar28_usd"] + len(weeks) * extra,
            weeks=weeks,
            feb18=example,
        )
    standby = 0.25 * 40 + 8
    held = [
        base["feb_paid_usd"] + len(THURSDAYS) * standby + n * (40 - 8)
        for n in range(len(THURSDAYS) + 1)
    ]
    assert held[-1] == options["fixed_break"]["feb_usd"]
    return dict(
        status="Synthetic only. No staff, live test, approval or release.",
        prior_reproduced=True,
        paid_T6_failed_check=previous["planned_break_guard"],
        initial_stop=previous["loss"],
        urgent_stop=previous["urgent_response"],
        unchanged_break_T7_delay_from_receipt_min=controls,
        feb_T7_prebooked_0_to_3_activations=held,
        options=options,
    )


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Run with assertions enabled")
    print(json.dumps(analyze(), indent=2, default=wed.local))
