"""Compare Algorithm's saved M1d summaries with the two science examples and M1c.

Only reads reports. Does not select partners, replay a policy or estimate its effects.
"""
from pathlib import Path
import sys

from verify_m1 import check, check_estimate, read
from verify_m1b import SOURCE
from verify_m1c import check_access, check_limit, POOLS


POLICIES = ("wait", "protected", "both", "permitted")
FILES = {
    "ordinary-fixed": "169a60b46566431c0efbdc38b25af6df198e6a7f1142dafb65a9485df82368d0",
    "ordinary-returning": "2be670fc59cf6e1b48e415d6139d2768702ab7c50ddbe6c3115aa145e3de8e5c",
    "constrained-fixed": "9e475db68795aa6a224e822c53c70eac513a88bca0cc79638b061c87f6e8be61",
    "constrained-returning": "ef33ef7b02b976abd2b5cd9160188d17cdc54d79c98dd5253f58ad11fca24835",
}


def check_hands(cases):
    """Pre-specified predictions in m1d.md, including the two histories for EF."""
    expected = {(size, prior, returns) for size, prior in ((4, False), (6, False), (6, True))
                for returns in (False, True)}
    check(len(cases) == len(expected), "hand case count")
    for c in cases:
        key = c["size"], c["extraPrior"], c["returning"]
        check(key in expected, key)
        expected.remove(key)
        size, prior, returns = key
        if size == 4:
            veto = "added"
            wait, top, other = ["AB", "CD"], ["AD", "BC"], ["AC", "BD"]
        else:
            veto = "removed" if prior else "both"
            wait, top, other = ["AB", "CD", "EF"], ["AE", "BF", "CD"], ["AC", "BD", "EF"]
        check(tuple(r["k"] for r in c["results"]) == POLICIES, key)
        for r in c["results"]:
            k = r["k"]
            assignment = {"protected": top, "permitted": other}.get(k, wait)
            check(sorted(r["selected"]) == sorted(assignment), (key, k, "assignment"))
            check(r["strict"] == {"protected": 4, "permitted": 3}.get(k, 0), (key, k, "gains"))
            check(r["veto"] == veto and r["skipped"], (key, k, "top veto and alternative"))
            if size == 4:
                future = "AD" if returns and k != "protected" else "AE"
            else:
                future = "EF" if returns and k == "protected" else "EG"
            check(r["next"] == [future], (key, k, "next offer"))


def audit_arm(r, mask_count, budget, key):
    s, groups, k = r["stats"], r["benefit"], r["k"]
    n = r["switchingPools"]
    check(s["minutes"] + 15 * s["unfilled"] == budget, key)
    check(s["feasible"] >= s["supported"] >= s["rejected"], key)
    check(s["rejected"] == s["tooFewFinal"] + s["noSupportedChange"] + s["skipped"], key)
    check(s["permitted"] == s["supported"] - s["rejected"] + s["skipped"], key)
    changes = {"wait": 0, "protected": s["supported"], "both": s["supported"] - s["rejected"],
               "permitted": s["permitted"]}
    check(n <= s["switches"] == changes[k] and bool(n) == bool(s["switches"]), key)
    check(r["missedPools"] <= s["skipped"] and bool(r["missedPools"]) == bool(s["skipped"]), key)
    check_estimate(r["switchesPerPool"], s["switches"], POOLS, key)
    check(s["switches"] <= s["strict"] <= s["actualGain"] <= s["strict"] + s["ties"], key)
    check(groups["all"]["strict"] <= s["strict"] and groups["all"]["actual"] <= s["actualGain"], key)
    check(groups["masked"]["people"] == mask_count, key)
    for field in ("people", "strict", "actual", "tieOnly", "first", "repeat"):
        check(groups["masked"][field] + groups["unmasked"][field] == groups["all"][field],
              (key, field))
    for g, b in groups.items():
        check(max(b["first"], b["repeat"]) <= b["strict"] <= b["first"] + b["repeat"], (key, g))
        check(b["strict"] <= b["actual"] <= b["people"], (key, g))
        check(b["tieOnly"] + b["strict"] <= b["people"], (key, g))
        check_estimate(b["rate"], b["strict"], b["people"], (key, g))
    for comparison in ("vsWait", "vsFull", "vsVeto"):
        c = r[comparison]
        preserve = k in ("both", "permitted")
        check_access(c, (key, comparison), preserve)
        for g, q in c["access"].items():
            check(q["people"] == groups[g]["people"], (key, comparison, g))
        check(c["all"]["pools"] == POOLS and c["switched"]["pools"] == n, key)
        check(c["all"]["first"] == c["access"]["all"]["affected"], key)
        for sample in ("all", "switched"):
            v = c[sample]
            check(v["first"] <= v["timing"] <= v["pools"], key)
            for outcome in ("first", "timing"):
                check_limit(v["pools"], v[outcome], v[outcome + "Upper95"], (key, comparison, sample))
        if preserve:
            check(c["changedGraphs"] == c["differentRosters"] == c["graphPools"] == 0, key)
            check(c["all"]["timing"] == 0 and c["firstDivergence"] is None, key)
            if comparison == "vsWait":
                check(c["access"]["all"]["directionalLoss"] == 0, key)


def check_comparator(b):
    """Check the first-loss examples separately from other lost opportunities."""
    diff = b["vsWait"]
    q = diff["access"]["all"]
    check((q["affected"], q["delayed"], q["missed"], q["recoveredFirstLoss"]) == (2, 1, 3, 2),
          "M1b timing on M1d pools")
    check(q["sparse"] and q["firstRecovery"]["interval"] == [0.5, 0.5], "collapsed interval")
    check((q["recovered"], q["unresolved"]) == (7, 3), "all losses")
    for key, values in {"delayed": (1360265, 30, 2, 2, 4), "missed": (1360117, 9, 0, 1, 4),
                        "unresolved": (1360117, 19, 0, 1, 6)}.items():
        e = diff["examples"][key]
        check((e["pool"], e["person"], e["arrival"], e["priorFirst"], e["offers"][0]) ==
              values, key)
        check(e["loss"] == e["priorFirst"], key)
        check((e["offers"][0] - e["loss"] <= 4) == (key != "unresolved"), key)


def audit_panel(path, digest):
    f = read(path, digest)
    d = f["design"]
    check((d["first"], d["pools"], d["weeks"]) == (1360000, POOLS, 10), path.name)
    check(f["cap"] == d["settings"][f["setting"]], path.name)
    check(f["budget"] == f["cap"] * POOLS * 10 * 15, path.name)
    check(path.name == f'permitted-{f["setting"]}-{f["history"]}.json', path.name)
    check_hands(f["hands"])
    check([v["mask"] for v in f["panel"]] == d["masks"] and len(d["masks"]) == 5, path.name)
    for v in f["panel"]:
        key = path.name, v["mask"]
        check(tuple(r["k"] for r in v["arms"]) == POLICIES, key)
        for r in v["arms"]:
            audit_arm(r, v["masked"], f["budget"], (key, r["k"]))
        wait, protected, veto, allowed = v["arms"]
        if f["setting"] == "ordinary" and f["history"] == "returning" and v["mask"] == "complete":
            check_comparator(protected)
        s, b = allowed["stats"], allowed["benefit"]["all"]
        check(wait["stats"]["minutes"] == veto["stats"]["minutes"] == s["minutes"], key)
        net = v["added"] - v["lost"]
        check(net == b["strict"] - veto["benefit"]["all"]["strict"], key)
        check_estimate(v["net"], net, b["people"], key)
        if not s["skipped"]:
            check(v["added"] == v["lost"] == 0, key)
            check(veto["stats"] == s and veto["benefit"] == allowed["benefit"], key)
            check(veto["vsWait"] == allowed["vsWait"], key)
        print(*key, "vetoes, too few final, no supported change, missed improvements, switching pools,"
              " distinct gains, additional, lost", s["rejected"], s["tooFewFinal"], s["noSupportedChange"],
              s["skipped"], allowed["switchingPools"], b["strict"], v["added"], v["lost"])


def verify(root):
    for label, digest in FILES.items():
        audit_panel(root / f"permitted-{label}.json", digest)
    print("Checked six M1d controls, 80 arms and 240 paired comparisons across four reports.")


if __name__ == "__main__":
    verify(Path(sys.argv[1]) if len(sys.argv) > 1 else SOURCE)
