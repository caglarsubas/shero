"""Synthetic DC relief checks. Run locally with python3 -B checks.py."""

from bisect import bisect_left
from collections import Counter
from fractions import Fraction as F

import after_check as prior
from independent import ALERT, CUT, DUE_AT, duration
from relief_cost import BASE, CHECK, DUTY, H, IDLE, LIMIT, Q, RESPONSE, money


def schedule(jobs, end, mode):
    """Book checks before any loss. Each relief confirms, one operator logs a round."""
    times = {j: [] for j in jobs}
    extras = Counter()
    for t in range(CUT, end, 5):
        present = sorted(
            (j for j in jobs if j.start <= t < j.end), key=lambda j: j.start
        )
        # The older relief takes each case through handback every eight hours.
        clock = t % (8 * H)
        holding = 270 <= clock < 315 or 330 <= clock < 375
        if t % Q == 0 or mode == "all":
            selected = present
        elif mode == "owner" and holding:
            selected = present[:1]
        else:
            continue
        if t % Q:
            extras["operator"] += 1
        for j in selected:
            times[j].append(t)
            if t % Q:
                extras["active" if j.duty(t) else "standby"] += 1
    # At a shift end or host transfer, verification is still required.
    for j in jobs:
        times[j].append(min(end, j.end))
    return times, extras


def replay(events, times, end, delay):
    """Verify check times against the earlier loss model and preserve urgent clocks."""
    reviews = range(ALERT + Q, end, Q)
    assert all(d in reviews for d in DUE_AT)
    results = {}
    for j, t in events:
        due = times[j][bisect_left(times[j], t)]
        # A quarter-hour due time is shared by both schedules. Only the
        # additional times require the five-minute clock in the loss model.
        interval = 5 if due % Q else Q
        assert t + (-t) % interval == due
        r = prior.failure(j, t, delay, interval=interval)
        assert r.detected <= due
        assert not any(t <= d < t + r.owner_gap for d in DUE_AT)
        assert r.missed == sum(m in reviews for m in range(t, t + r.owner_gap))
        results[j, t] = r
    return results


def budget(days, tail, extras):
    # Reserve the entire alternate chain, including the final shift after transfer.
    fixed = BASE + (3 * days + 1) * CHECK + RESPONSE
    idle = F(tail - prior.EARLY - Q, H)
    baseline = fixed + idle * prior.FIRM
    uplift = F(extras["standby"] * (DUTY - IDLE), H)
    separate = F(extras.total() * DUTY, H)
    assert baseline == (F("1030.55") if days == 1 else F("1199.75"))
    if extras["standby"]:
        assert baseline + uplift == (F("1104.15") if days == 1 else F("1350.15"))
        assert (baseline + uplift <= LIMIT) == (days == 1)
        assert separate == 288 * days
    print(
        "Extra operator / active / standby minutes",
        *(extras[k] for k in ("operator", "active", "standby")),
        "uplift",
        money(uplift),
        "total",
        money(baseline + uplift),
        "left" if baseline + uplift <= LIMIT else "over",
        money(abs(LIMIT - baseline - uplift)),
        "if all extra minutes separately charged",
        money(baseline + separate),
    )


def compare(days):
    end, tail, events = prior.roster(days)
    jobs = {j for j, t in events}
    raw = 912 + 240 + 120 + (days - 1) * H + 15
    founder = raw - 90 - (days - 1) * H
    assert 20 * H - founder == 3
    print(
        days * 24,
        "hours",
        len(events),
        "losses, founder",
        duration(raw),
        duration(founder),
    )
    for mode in ("regular", "all", "owner"):
        times, extras = schedule(jobs, end, mode)
        expected = {
            "regular": (0, 0, 0),
            "all": (192 * days, 96 * days + 6, 144 * days - 6),
            "owner": (36 * days, 36 * days, 0),
        }
        assert (extras["operator"], extras["active"], extras["standby"]) == expected[
            mode
        ]
        print(mode, "check rounds", 96 * days + extras["operator"])
        budget(days, tail, extras)
        for delay in (2, 5):
            results = replay(events, times, end, delay)
            missed = Counter(r.case for r in results.values() if r.missed)
            n = (96 if mode == "regular" else 42) * days
            assert missed == {"report": n, "appeal": n}
            assert sum(bool(r.owner_gap) for r in results.values()) == 270 * days
            detect = max(r.detected - t for (j, t), r in results.items())
            gap = max(r.gap for r in results.values())
            ownership = max(r.owner_gap for r in results.values())
            assert detect == (4 if mode == "all" else 14)
            assert gap == detect + delay
            assert ownership == (13 if mode == "regular" else 4) + delay
            if delay == 2:
                # Friday 00:32 and immediately before the 00:46 review.
                examples = {t: r for (j, t), r in results.items() if j.start == 255}
                assert examples[752].ready == (767 if mode == "regular" else 757)
                assert examples[752].missed == (mode == "regular")
                assert examples[766].missed == 1 and examples[766].ready == 768
                failures = {k for k, r in results.items() if r.missed}
                if mode == "regular":
                    baseline = failures
                elif mode == "all":
                    fast = failures
                    assert fast < baseline and len(baseline - fast) == 108 * days
                else:
                    assert failures == fast
            print(
                "Restore / detect / relief / owner",
                delay,
                detect,
                gap,
                ownership,
                dict(missed),
            )


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Run with assertions enabled")
    for days in (1, 2):
        compare(days)
