"""Read existing summaries and check the M1e examples and M1f predictions.

No pairing procedure, prediction, replay, estimation of population rates or member data.
"""
from collections import Counter
from fractions import Fraction

from verify_examples import table_rows
from verify_m1 import check, read
from verify_m1b import SOURCE
from verify_m1c import FILES as LAST, read_report
from verify_m1d import FILES as PERMITTED, check_comparator


def examples():
    rows = table_rows("m1e.md", "Two cases with identical totals")
    check(len(rows) == 8, "expected four people and four reported comparisons")
    for case, column in (("trade-off", 1), ("control", 3)):
        facts = {r[0]: r[column].split() for r in rows[:4]}
        wants = {r[0]: r[column + 1].split() for r in rows[:4]}
        check(set(facts) == set(wants) == set("ABCD"), case)
        hits = {}
        for person, partners in {"A": "BC", "B": "AD", "C": "DA", "D": "CB"}.items():
            hits[person] = [
                {j for j, (want, answer) in enumerate(zip(wants[person], facts[p], strict=True), 1)
                 if want == answer} for p in partners
            ]
        weights = {1: 4, 2: 3, 3: 1, 4: 2}
        totals = {i: [sum(weights[t] for t in h) for h in hs] for i, hs in hits.items()}
        check(totals == {i: [int(x), int(y)] for i, x, y, *_ in rows[4:]}, case)
        higher = {i for i, (x, y) in totals.items() if y > x}
        check(higher == {"A"} and all(y >= x for x, y in totals.values()), case)
        check(not any(set(pair) <= higher for pair in ("AC", "BD")), case)
        # Topic 1 is explicitly confirmed for all four in the M1e examples only.
        check(all(1 in old for old, _ in hits.values()), case)
        losses = {i for i, (old, new) in hits.items() if 1 in old - new}
        check(losses == ({"A", "D"} if case == "trade-off" else set()), case)
        check(hits["B"] == hits["C"] == [set(weights), set(weights)], case)
        check(hits["A"] == [{1}, {2, 3, 4} if case == "trade-off" else {1, 4}], case)
        print("M1e", case, "previously matched 4, lost", sorted(losses), "both improved 0/2")

        # M1f changes D's weights and independently supplies a confirmed top tie.
        old, new = hits["D"]
        tie = {1, 2}
        check(old == {1, 3} and new == ({2, 4} if case == "trade-off" else {1, 3}), case)
        check(len(old & tie) == len(new & tie) == 1, case)
        lost, gained = (old - new) & tie, (new - old) & tie
        check((lost, gained) == (({1}, {2}) if case == "trade-off" else (set(), set())), case)
        weights = {1: 3, 2: 3, 3: 2, 4: 2}
        scores = [[sum(weights[t] for t in h if t != omit) for h in (old, new)]
                  for omit in (None, 1, 2, 3, 4)]
        check(scores[0] == [5, 5], case)
        check(scores[1:] == ([[2, 5], [5, 2], [3, 5], [5, 3]] if case == "trade-off" else
                             [[2, 2], [5, 5], [3, 3], [5, 5]]), case)
        print("M1f prediction", case, "D lost", sorted(lost), "gained", sorted(gained), scores)


def reporting_cases():
    # These are the three hand counts in m1e.md. Repeated masks reuse the same pools.
    for counts, expected in [((), None), (((1, 2), (1, 2)), True), (((0, 2), (2, 2)), False)]:
        seen = {pool: pair for _ in range(5) for pool, pair in enumerate(counts)}
        n = sum(denominator for _, denominator in seen.values())
        if not n:
            check(not seen and expected is None, "unavailable denominator")
            continue
        check(len(seen) == 2 and n == 4 and sum(a for a, _ in seen.values()) == 2, counts)
        identical = len({Fraction(a, b) for a, b in seen.values()}) == 1
        check(identical == expected, counts)
    print("No exposure gives no rate. Both 2/4 examples use two independent pools across five masks.")


def panels():
    for filename, digest in LAST.items():
        mismatches = []
        report = read_report(SOURCE / filename, digest, mismatches)
        check(not mismatches, mismatches)
        yield "M1c", "both", report
    for label, digest in PERMITTED.items():
        yield "M1d", "permitted", read(SOURCE / f"permitted-{label}.json", digest)


def review():
    counts = Counter()
    for study, policy, report in panels():
        for view in report["panel"]:
            key = (study, report["setting"], report["history"], view["mask"])
            arms = {r["k"]: r for r in view["arms"]}
            r = arms[policy]
            s, b = r["stats"], r["benefit"]["all"]
            access = r["vsWait"]["access"]["all"]
            switched = r["vsWait"]["switched"]["pools"]
            check(b["people"] == 20480 and s["minutes"] == arms["wait"]["stats"]["minutes"], key)
            check(s["unfilled"] == arms["wait"]["stats"]["unfilled"], key)
            check(r["vsWait"]["all"]["timing"] == r["vsWait"]["graphPools"] == 0, key)
            check(access["firstLoss"] == access["soleLost"] == access["lost"] == 0, key)
            check(access["firstRecovery"] is None and access["directionalLoss"] == 0, key)
            # The person counts equal the number of changed directions in these views.
            changed = b["strict"] + b["tieOnly"]
            check(changed == s["strict"] + s["ties"] and changed % 2 == 0, key)
            check(access["partnerChanged"] <= changed and switched == s["switches"], key)
            check(set(b) == {"people", "strict", "actual", "tieOnly", "first", "repeat", "rate"}, key)
            if study == "M1d":
                check(r["benefit"] == arms["both"]["benefit"] and view["added"] == view["lost"] == 0, key)
                if key[1:] == ("ordinary", "returning", "complete"):
                    check_comparator(arms["protected"])
            if not changed:
                check(not switched and (report["history"] == "returning" or report["cap"] == 2), key)
                counts["no switches"] += 1
                continue
            check(key[1:3] == ("ordinary", "fixed") and switched > 0, key)
            counts["switched, confirmation unobserved"] += 1
            if view["mask"] == "complete":
                expected = (8, 32, 26, 6, 23) if study == "M1c" else (6, 24, 17, 7, 14)
                check((switched, changed, b["strict"], b["tieOnly"], access["partnerChanged"]) ==
                      expected, key)
            print(study, view["mask"], "pools, people, strict, tied, complete fixture, first window",
                  switched, changed, b["strict"], b["tieOnly"], b["actual"], access["partnerChanged"])
    check(counts == {"no switches": 30, "switched, confirmation unobserved": 10}, counts)
    print("Checked 40 views.", dict(counts))


if __name__ == "__main__":
    examples()
    reporting_cases()
    review()
