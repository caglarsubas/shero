"""Read Algorithm's M1c summaries and verify the hand cases, timing and denominators."""
from math import comb
from hashlib import sha256
import json
from pathlib import Path
import sys

from verify_m1 import check, check_estimate
from verify_m1b import COUNTS, SOURCE, check_example, check_row

POOLS = 512
# The only area expected to change in request 10 is checked separately by group.
# Preserve exact values everywhere else, independent of JSON formatting.
FILES = {
    "last-constrained-fixed.json": "86c5394482b7326882ec8796c9c11f2be9fbcdb5577902dc7c2c12f68843c6e7",
    "last-constrained-returning.json": "73fcb4a1afa35eaabed6af8fefa8f38302b88b42564cf60582e621a46652a2c9",
    "last-ordinary-fixed.json": "ca9ec0791bb3bfba4806948dfd1069fdb5216d42d84277374bf460ecc081ddcd",
    "last-ordinary-returning.json": "def31a7fa9589c55e53717e1edd27866279deaf9a6ac40c113c41b67fd756d61",
}


def read_report(path, digest, mismatches):
    f = json.loads(path.read_bytes())
    wait_groups = []
    for entry in f["panel"]:
        wait = entry["arms"][0]
        check(wait["k"] == "wait", path.name)
        groups = wait.pop("benefit")
        wait_groups.append(groups)
        for g, data in groups.items():
            check(all(data[k] == 0 for k in ("strict", "actual", "tieOnly", "first", "repeat")), g)
            check_estimate(data["rate"], 0, data["people"], g)
            n = wait["vsWait"]["access"][g]["people"]
            if n != data["people"]:
                mismatches.append((path.name, entry["mask"], g, data["people"], n))
    check(sha256(json.dumps(f, sort_keys=True).encode()).hexdigest() == digest,
          (path.name, "M1c report changed beyond wait benefit. Review before updating."))
    for entry, groups in zip(f["panel"], wait_groups):
        entry["arms"][0]["benefit"] = groups
    return f


def check_hands(hands):
    cases = {(h["which"], h["suffix"]): h["arms"] for h in hands}
    check(set(cases) == {("none", "none"), ("none", "AB"), ("none", "AC"),
                         ("removed", "AC"), ("added", "AB"), ("both", "none")}, "hand cases")
    for (prior, future), arms in cases.items():
        check([a["k"] for a in arms] == ["wait", "protected", "removed", "added", "both"], "hands")
        for arm in arms:
            rule = arm["k"]
            should_switch = (rule == "protected" or rule == prior or
                             (prior == "both" and rule != "wait"))
            for version in ("complete", "hidden"):
                switch = should_switch and version == "complete"
                expected = ["AC", "BD"] if switch else ["AB", "CD"]
                at_risk = "AB" if switch else "AC"
                later = at_risk if future == at_risk else "AE"
                now, after = arm[version]
                check(sorted(now) == expected and after == [later], (prior, future, rule, version))


def check_access(data, key, preserve):
    groups = data["access"]
    check(groups["all"]["people"] == 40 * POOLS, key)
    for field in COUNTS:
        check(groups["unmasked"][field] + groups["masked"][field] == groups["all"][field], (key, field))
    for group, q in groups.items():
        check_row(q, (key, group))
        if preserve:
            check(q["firstLoss"] == q["firstGain"] == q["lost"] == q["soleLost"] == 0, key)
            check(q["recovered"] == q["unresolved"] == q["recoveredFirstLoss"] == 0, key)
            check(q["firstRecovery"] is None and q["recovery"] is None, key)
            check(q["waits"] == q["priorWaits"], key)
    for k, e in data["examples"].items():
        check_example(e, (key, k))


def check_counts(s, budget, key):
    check(s["minutes"] + 15 * s["unfilled"] == budget, key)
    check(s["feasible"] == s["unsupported"] + s["proposed"], key)
    check(s["proposed"] == sum(s[f] for f in ("switches", "rejectedRemoved",
                                              "rejectedAdded", "rejectedBoth")), key)
    check(s["strict"] + s["ties"] == 2 * s["changedPairs"], key)
    check(s["switches"] <= s["strict"] <= s["actualGain"] <= s["strict"] + s["ties"], key)


def check_full_fixed(r):
    """Bounds from the two directional observations per replacement, without pairing them."""
    stats, groups = r["stats"], r["benefit"]
    pairs, strict = stats["changedPairs"], stats["strict"]
    check((r["switched"], stats["switches"], pairs, strict, stats["ties"]) ==
          (8, 8, 16, 26, 6), "complete ordinary fixed swaps")
    check((max(0, strict - pairs), strict // 2) == (10, 13), "two-sided strict gain bounds")
    for name, counts in {"all": (20480, 26, 17, 9), "later": (10240, 5, 1, 4),
                         "laterSingle": (5064, 1, 0, 1), "zero": (2848, 1, 0, 1)}.items():
        check(tuple(groups[name][k] for k in ("people", "strict", "first", "repeat")) == counts,
              (name, "complete ordinary fixed benefits"))


def check_limit(n, events, upper, key):
    if not n:
        check(upper is None and events == 0, key)
    elif n == events:
        check(upper == 1, key)
    elif events <= 20:
        value = sum(comb(n, k) * upper**k * (1 - upper)**(n - k) for k in range(events + 1))
        check(abs(value - 0.05) < 1e-10, key)


def check_arm(r, masked, baseline, budget, key):
    s = r["stats"]
    check_counts(s, budget, key)
    check(r["switched"] <= s["switches"], key)
    check_estimate(r["switchRate"], r["switched"], POOLS, key)
    data = r["benefit"]
    g = data["all"]
    check(g["people"] == POOLS * 40, key)
    check(r["vsWait"]["access"]["masked"]["people"] == masked, key)
    check(g["strict"] <= s["strict"] and g["actual"] <= s["actualGain"], key)
    for field in ("people", "strict", "actual", "tieOnly", "first", "repeat"):
        check(g[field] == data["masked"][field] + data["unmasked"][field], (key, field))
    for label, q in data.items():
        check(q["strict"] <= q["actual"] <= q["people"], (key, label))
        check(q["strict"] + q["tieOnly"] <= q["people"], (key, label))
        check(max(q["first"], q["repeat"]) <= q["strict"] <= q["first"] + q["repeat"], key)
        check_estimate(q["rate"], q["strict"], q["people"], (key, label))
    for kind in ("vsWait", "vsFull"):
        v = r[kind]
        preserve = r["k"] in ("wait", "both")
        check_access(v, (key, kind), preserve)
        for label, q in v["access"].items():
            check(r["vsWait"]["access"][label]["people"] == q["people"], key)
            if r["k"] != "wait":
                check(data[label]["people"] == q["people"], (key, kind, label, "benefit vs access"))
        check(v["all"]["pools"] == POOLS and v["switched"]["pools"] == r["switched"], key)
        check(v["all"]["first"] == v["access"]["all"]["affected"], key)
        for view in (v["all"], v["switched"]):
            check(view["first"] <= view["timing"] <= view["pools"], key)
            for measure in ("first", "timing"):
                check_limit(view["pools"], view[measure], view[measure + "Upper95"], key)
        if preserve:
            check(v["changedGraphs"] == v["differentRosters"] == v["graphPools"] == 0, key)
            check(v["firstDivergence"] is None, key)
            if kind == "vsWait":
                check(v["access"]["all"]["directionalLoss"] == 0, key)
    change = r["vsProtected"]
    difference = r["vsWait"]["access"]["all"]["firstLoss"] - baseline["vsWait"]["access"]["all"]["firstLoss"]
    check_estimate(change["firstLossDifference"], difference, POOLS, key)
    check_estimate(change["switchDifference"], s["switches"] - baseline["stats"]["switches"], POOLS, key)


def verify(root):
    count = 0
    mismatches = []
    for name, digest in FILES.items():
        f = read_report(root / name, digest, mismatches)
        print(name)
        d = f["design"]
        check((d["first"], d["pools"], d["weeks"]) == (1350000, POOLS, 10), name)
        check(f["budget"] == 10 * f["cap"] * POOLS * 15, name)
        check_hands(f["controls"])
        check([v["mask"] for v in f["panel"]] == d["masks"], name)
        for v in f["panel"]:
            arms = {r["k"]: r for r in v["arms"]}
            check(list(arms) == d["controls"], name)
            for k, r in arms.items():
                check_arm(r, v["masked"], arms["protected"], f["budget"], (name, v["mask"], k))
                count += 1
            a = arms["both"]
            check(a["stats"]["minutes"] == arms["wait"]["stats"]["minutes"], name)
            if f["history"] == "fixed":
                check(a["stats"] == arms["protected"]["stats"], name)
                if f["cap"] == 5 and v["mask"] == "complete":
                    check_full_fixed(a)
            else:
                s = a["stats"]
                check(s["rejectedAdded"] == s["switches"] == 0, (name, v["mask"]))
                if f["cap"] == 5 and v["mask"] == "complete":
                    check((s["proposed"], s["rejectedRemoved"], s["rejectedBoth"]) ==
                          (16, 3, 13), "M1d veto reasons")
            b = a["benefit"]["all"]
            print(v["mask"], "proposed, switches, pools, distinct gains, first, repeat",
                  a["stats"]["proposed"], a["stats"]["switches"], a["switched"],
                  b["strict"], b["first"], b["repeat"])
    check(count == 100, "panels")
    print("Checked 100 arms and 200 paired contrasts on four panels.")
    check(not mismatches, ("wait benefit/access denominator mismatches", len(mismatches), mismatches[:2]))
    print("All access and benefit group sizes agree.")


if __name__ == "__main__":
    verify(Path(sys.argv[1]) if len(sys.argv) > 1 else SOURCE)
