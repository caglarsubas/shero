"""Synthetic comparison only. Run python3 -B recovery.py. No files or services needed beyond wednesday.py."""

from datetime import date, timedelta
from wednesday import DC, HOUR, START, coverage, instant, simulate


def roster(week, rows, option, full_follow_up=False):
    """Extrapolate F1 costs. Shift rosters and actual availability are unverified."""
    monday = START + timedelta(weeks=week - 1)
    friday = option == "friday" and week == 2
    follow_up = option == "friday" and week == 7 and not full_follow_up
    end = instant(monday + timedelta(days=7), 0)
    duty, on_call = coverage(monday, end, friday=friday, follow_up=follow_up)
    if not full_follow_up:
        assert (duty, on_call) == (rows[week - 1]["duty"], rows[week - 1]["call"])
    # Four standby roles plus three core roles around the clock. Assign
    # three hours of relief per full eight-hour duty shift and daily support.
    full_shifts = 0
    for day in range(7):
        today = monday + timedelta(days=day)
        for hour in (0, 8, 16):
            start = instant(today, hour)
            stop = instant(today + timedelta(days=hour == 16), (hour + 8) % 24)
            if stop - start == 8 * HOUR and start >= instant(
                monday + timedelta(days=1), 16
            ):
                closing = instant(monday + timedelta(days=6 if friday else 4), 19)
                full_shifts += int(not follow_up and stop <= closing)
    relief = 3 * full_shifts
    standby = on_call + 4 * (duty + on_call) // 3 - relief
    briefings = (21 * 7 + 7) / 4
    return int(40 * (duty + relief + 21 + briefings) + 8 * standby)


def compare(option):
    rows = simulate(recovery=option)
    labor = [roster(i, rows, option) for i in range(1, 8)]
    same_hours = sum(roster(i, rows, option, True) for i in range(1, 8))
    assert max(row["founder"] for row in rows) <= 20
    assert rows[-1]["infrastructure"] <= 200 and rows[-1]["cash"] <= 1200
    assert sum(row["pairs"] for row in rows) == 24
    assert sum(row["new"] for row in rows) == 18
    assert all(row["pairs"] <= 5 for row in rows)
    if option == "extend":
        assert sum(labor[:3]) == 62148  # published F1 control
    print(option.upper(), "· 6 pm DC snapshots, workload for full weeks")
    print(
        "date      | never offered | ever 14d | median h | resolved | checks | founder min | duty | call | labor $ | cash to date $"
    )
    minutes = 0
    for row, cost in zip(rows, labor):
        founder = round(60 * row["founder"])
        minutes += founder
        print(
            row["snapshot"],
            row["unserved"],
            row["ever14"],
            row["all_median_h"],
            row["resolved"],
            row["reviews"],
            founder,
            row["duty"],
            row["call"],
            cost,
            row["cash"],
            sep=" | ",
        )
    releases = [
        instant(date.fromisoformat(r["snapshot"]), 18) for r in rows if r["pairs"]
    ]
    closes = (releases[-1] + 48 * HOUR).astimezone(DC)
    print(f"Last expiry {closes.isoformat()}, founder {minutes // 60}h {minutes % 60}m")
    print(
        "Checks / core duty / core on call:",
        *(sum(r[k] for r in rows) for k in ("reviews", "duty", "call")),
    )
    print(
        f"Labor: ${sum(labor):,} | with cash: ${sum(labor) + rows[-1]['cash']:,} | labor with full final week: ${same_hours:,}"
    )


if __name__ == "__main__":
    for option in ("friday", "extend"):
        compare(option)
