"""Fictional DC staffing sensitivity. Run python3 -B minimum.py, no external inputs."""

from dataclasses import dataclass
from datetime import date, timedelta
from math import ceil
from wednesday import DC, HOUR, START, instant

DAY = timedelta(days=1)
DUTY, STANDBY, LIMIT = 40, 8, 1200
BASE = 400 + 60 + 150 + 140
FIRST = instant(START + DAY, 16)
LAST = FIRST + 7 * DAY
OFFER = LAST + 26 * HOUR
END = (LAST + 35 * DAY).astimezone(DC).date()
FEB = date(2027, 2, 28)


@dataclass
class Hours:
    core: int = 0
    on_call: int = 0
    relief: float = 0
    support: float = 0
    briefing: float = 0

    @property
    def standby(self):
        return self.on_call + 4 * (self.core + self.on_call) // 3 - self.relief

    @property
    def duty(self):
        return self.core + self.relief + self.support

    @property
    def labor(self):
        return round((self.duty + self.briefing) * DUTY + self.standby * STANDBY)


def coverage(end, batch_weeks, *, lean=True, start=START):
    """Daily access plus continuous Tue 16–Fri 19 in each selected week."""
    h = Hours()
    protected = 0
    for i in range((end - start).days + 1):
        today = start + i * DAY
        monday = today - today.weekday() * DAY
        opening = instant(monday + DAY, 16)
        release = instant(monday + 2 * DAY, 18)
        closing = instant(monday + 4 * DAY, 19)
        full = monday in batch_weeks
        # Three core shifts, two or three reserve shifts, one support opening.
        h.briefing += (3 * 3 + (2 if lean else 3) * 4 + 1) / 4
        h.support += 3
        for hour in (0, 8, 16):
            t = instant(today, hour)
            stop = instant(today + DAY, 0) if hour == 16 else instant(today, hour + 8)
            if full and opening <= t and stop <= closing:
                # Two safety breaks and one operator break, with handoffs.
                h.relief += 3
            while t < stop:
                active = 16 <= t.astimezone(DC).hour < 19 or (
                    full and opening <= t < closing
                )
                if full and release - 24 * HOUR <= t < release + 48 * HOUR:
                    assert active
                    protected += 1
                if active:
                    h.core += 3
                else:
                    h.on_call += 3
                t += HOUR
    assert protected == 72 * len(batch_weeks)
    return h


def decision_window():
    """Lean roster, Wednesday 18:00 to Friday 18:00, only hours inside the window."""
    h = Hours(core=48 * 3)
    for quarter in range(48 * 4):
        t = (OFFER + quarter * HOUR / 4).astimezone(DC)
        if 16 <= t.hour < 19:
            h.support += 0.25
        # One hour per substitution, starting 4h15m into each eight-hour shift.
        if 17 <= 4 * (t.hour % 8) + t.minute // 15 < 29:
            h.relief += 0.25
        if t.minute == 45:
            # Incoming core, reserve and support briefings start before the change.
            if t.hour in (7, 15, 23):
                h.briefing += 0.75
            if t.hour in (11, 23):
                h.briefing += 1
            if t.hour == 15:
                h.briefing += 0.25
    return h


def show(label, end, weeks, attempts):
    cash = BASE + 2 * attempts
    h = coverage(end, weeks)
    ref = coverage(end, weeks, lean=False)
    print(label, "through", end, h)
    print(f"  duty {h.duty}, standby {h.standby}, briefing {h.briefing}, other ${cash}")
    for name, r in [("lean", h), ("reference", ref)]:
        total = r.labor + cash
        print(
            f"  {name}: labor ${r.labor:,}, total ${total:,}, over ${total - LIMIT:,}"
        )
    return h


if __name__ == "__main__":
    full_feb = {START + i * 7 * DAY for i in range(3)}
    one = {START + 7 * DAY}
    control = coverage(FEB, full_feb)
    assert (control.duty, control.standby, control.briefing, control.labor) == (
        900,
        2691,
        94.5,
        61308,
    )
    assert coverage(FEB, full_feb, lean=False).labor == 62148
    assert END == date(2027, 3, 23)
    assert OFFER == instant(date(2027, 2, 17), 18)
    assert OFFER + 48 * HOUR == instant(date(2027, 2, 19), 18)
    assert all(
        16 <= t.astimezone(DC).hour < 19
        for t in (FIRST + (14 + 7 * n) * DAY for n in range(5))
    )
    # Conditional minimum at five core shifts and four reserve shifts per person.
    staff = 3 * ceil(21 / 5) + 4 * ceil(14 / 4) + 2
    peak = 30 * 7 + 60 + 120 + 120 + 6 * 10 + 18 * 4 + 120
    assert staff == 33 and peak == 762 and peak <= 20 * 60
    print("Lean people", staff, "founder peak minutes", peak)
    window = decision_window()
    assert (window.duty, window.standby, window.briefing, window.labor) == (
        168,
        174,
        9,
        8472,
    )
    print(f"Lean 48h only: ${window.labor:,}, over ${window.labor - LIMIT:,}")
    for hours in (48, 35 * 24):
        cost = 3 * (48 * DUTY + (hours - 48) * STANDBY)
        print(
            f"Core only, {hours}h: ${cost:,}, over ${cost - LIMIT:,} even with zero other costs"
        )
    show("One pair only", (FIRST + 35 * DAY).astimezone(DC).date(), {START}, 1)
    feb = show("Two waves, February", FEB, one, 2)
    h = show("Two waves, full observation", END, one, 2)
    assert h.labor == feb.labor + coverage(END, set(), start=FEB + DAY).labor
    assert (h.core, h.on_call, h.labor) == (585, 2580, 91864)
    show("Two waves, unchanged February service", END, full_feb, 2)
