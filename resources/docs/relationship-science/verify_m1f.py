"""Check the four-person science examples by hand against their source table.

This reads declared fictional answers only. It does not allocate, simulate a
permission service or certify erasure, access checks or the lab implementation.
"""
from collections import Counter
from verify_examples import table_rows
from verify_m1 import check


# The tie is supplied separately in m1f.md. Never derive it from the weights.
TOP = {"A": (1,), "B": (1,), "C": (1,), "D": (1, 2)}
PARTNERS = {"A": "BC", "B": "AD", "C": "DA", "D": "CB"}
WEIGHTS = {"A": (4, 3, 1, 2), "B": (4, 3, 1, 2),
           "C": (4, 3, 1, 2), "D": (3, 3, 2, 2)}
STATES = {(True, True): "kept", (True, False): "lost",
          (False, True): "gained", (False, False): "unmatched"}


def inputs(column):
    rows = table_rows("m1e.md", "Two cases with identical totals")[:4]
    facts = {(r[0], j): x for r in rows for j, x in enumerate(r[column].split(), 1)}
    wants = {(r[0], j): x for r in rows for j, x in enumerate(r[column + 1].split(), 1)}
    check(len(facts) == len(wants) == 16, "four people and four topics")
    return facts, wants


def transitions(facts, wants):
    """Use only the explicitly supplied topics and fully observed endpoints."""
    out = {}
    for name, topics in TOP.items():
        for t in topics:
            if (name, t) not in wants:
                out[name, t] = "unavailable"
            elif any((p, t) not in facts for p in PARTNERS[name]):
                out[name, t] = "unknown"
            else:
                out[name, t] = STATES[tuple(facts[p, t] == wants[name, t] for p in PARTNERS[name])]
    return out


def totals(facts, wants, name):
    return [sum(w for t, w in enumerate(WEIGHTS[name], 1)
                if facts[p, t] == wants[name, t]) for p in PARTNERS[name]]


def full_cases():
    for label, column in (("trade-off", 1), ("control", 3)):
        facts, wants = inputs(column)
        scores = {i: totals(facts, wants, i) for i in TOP}
        check(scores == {"A": [4, 6], "B": [10, 10], "C": [10, 10], "D": [5, 5]}, label)
        t = transitions(facts, wants)
        losses = {i for (i, _), value in t.items() if value == "lost"}
        gains = {i for (i, _), value in t.items() if value == "gained"}
        if column == 1:
            check(Counter(t.values()) == {"lost": 2, "gained": 1, "kept": 2}, label)
            check(losses == {"A", "D"} and gains == {"D"}, label)
            check(t["D", 1] == "lost" and t["D", 2] == "gained", label)
        else:
            check(Counter(t.values()) == {"kept": 4, "unmatched": 1}, label)
            check(t["D", 1] == "kept" and t["D", 2] == "unmatched", label)
        check(sum(x in ("kept", "lost") for x in t.values()) == 4, label)
        print(label, dict(Counter(t.values())), "people with both", sorted(gains & losses))


def shared_fact():
    # Absent cells represent the information available for a fresh comparison.
    # This is an expectation for a reporting test, not proof of a revocation.
    facts, wants = inputs(1)
    remaining = {k: v for k, v in facts.items() if k != ("B", 1)}
    t = transitions(remaining, wants)
    check(t == {("A", 1): "unknown", ("B", 1): "kept", ("C", 1): "kept",
                ("D", 1): "unknown", ("D", 2): "gained"}, "one answer affects two comparisons")
    other = transitions(facts, {k: v for k, v in wants.items() if k != ("B", 1)})
    check(other == {("A", 1): "lost", ("B", 1): "unavailable", ("C", 1): "kept",
                    ("D", 1): "lost", ("D", 2): "gained"}, "B's request is separate")
    print("Absent B fact", dict(Counter(t.values())), "absent B preference", dict(Counter(other.values())))


def revised_choice():
    facts, first = inputs(1)
    second = {**first, ("D", 1): "Y", ("D", 2): "Y"}
    for i, wants in enumerate((first, second)):
        met = [{t for t in TOP["D"] if facts[p, t] == wants["D", t]} for p in "CB"]
        check(met == ([{1}, {2}] if i == 0 else [{2}, {1}]), "revision order")
        check(totals(facts, wants, "D") == [5, 5], "same totals")
        print("D revision", i + 1, "matched with C and B", met)


if __name__ == "__main__":
    full_cases()
    shared_fact()
    revised_choice()
