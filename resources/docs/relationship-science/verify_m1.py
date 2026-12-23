"""Read M1 aggregate files and check the arithmetic without running the allocator."""
from hashlib import sha256
from itertools import product
import json
from pathlib import Path
import sys


DEFAULT = Path(__file__).resolve().parents[1] / "matching-research" / "optional-results.json"
REVIEWED = "81d2b84972751f52f2297cce78d1303742980a4a812bfd2219d7ebf944fef450"
WEIGHT = {
    "ordinary": "433579401c2f89e5c5899097cf2869d05e9ea586e531ed2c70fa25714972b21e",
    "constrained": "9a3f6bed13b998dab1f0b27b2dd7cf55ee0ebc4b1c0ee0567e6ff6d44fea483d",
}


def check(ok, key):
    if not ok:
        raise ValueError(key)


def check_estimate(estimate, numerator, denominator, key):
    """Check ratios and rounding of reported interval endpoints, using the lab's SE."""
    if denominator == 0:
        check(estimate is None, key)
        return
    value = numerator / denominator
    check(abs(estimate["value"] - value) <= 5.01e-8, key)
    lo, hi = estimate["interval"]
    radius = 1.96 * estimate["se"]
    check(radius >= 0 and abs(lo - value + radius) < 1.51e-7
          and abs(hi - value - radius) < 1.51e-7, key)


def read(path, expected):
    data = path.read_bytes()
    digest = sha256(data).hexdigest()
    print(path.name, digest)
    check(digest == expected, "Different version. Compare with the dated review before reuse.")
    return json.loads(data)


def verify_rows(design, report, primary):
    check(design["synthetic"] and design["n"] == 40, "fixture")
    comparisons = 0
    for name in ("ordinary", "constrained"):
        sample = report[name]
        rows = {(r["mask"], r["k"]): r for r in sample["result"]}
        check(set(rows) == set(product(design["masks"], design["policies"]))
              and len(sample["result"]) == len(rows) == 70, name)
        check(sample["identicalTeams"] == sample["pools"] == 512, name)
        wait = rows["complete", "wait"]
        for (mask, policy), r in rows.items():
            key = (name, mask, policy)
            check(r["minutes"] == sample["minutes"] and r["reviews"] == wait["reviews"], key)
            for label, base in [("full", rows["complete", policy]), ("wait", wait)]:
                pair = r[label]
                groups = pair["access"]
                a = groups["all"]
                check(a["people"] == sample["pools"] * design["n"], key)
                check(a["distinctGain"] - a["distinctLoss"] == r["distinct"] - base["distinct"], key)
                check(a["waitLoss"] - a["waitGain"] == r["waits"] - base["waits"], key)
                check(a["soleLoss"] - a["soleGain"] == r["missSole"] - base["missSole"], key)
                check_estimate(pair["fitDelta"], r["weaker"] - base["weaker"], r["reviews"], key)
                check_estimate(pair["unservedDelta"], r["unserved"] - base["unserved"], sample["pools"], key)
                for group, g in groups.items():
                    subkey = key + (label, group)
                    check(g["firstLoss"] == g["recovered"] + g["unresolved"], subkey)
                    check(g["byFourth"] <= g["recovered"] == g["day28"], subkey)
                    check(g["sparseRecovery"] == (g["lossPools"] < 30), subkey)
                    check_estimate(g["recovery"], g["recovered"], g["firstLoss"], subkey)
                    check_estimate(g["distinctDelta"], g["distinctGain"] - g["distinctLoss"], g["people"], subkey)
                    check_estimate(g["waitingDelta"], g["waitLoss"] - g["waitGain"], g["people"], subkey)
                    check_estimate(g["soleMissDelta"], g["soleLoss"] - g["soleGain"], g["people"], subkey)
                    check_estimate(g["repeatedRate"], g["repeated"], g["people"], subkey)
            if mask == "complete" or policy == "wait":
                continue
            comparisons += 1
            groups = r["full"]["access"]
            all_people, hidden = groups["all"], groups["masked"]
            if primary:
                check(all_people["soleLoss"] > 0 and all_people["unresolved"] > hidden["unresolved"], key)
            if mask == "everyone/mismatches":
                if primary and policy == "interval":
                    peers = tuple(all_people[f] - hidden[f]
                                  for f in ("people", "waitLoss", "waitGain", "unresolved"))
                    check(peers == {"ordinary": (18551, 107, 70, 52),
                                    "constrained": (18609, 37, 27, 39)}[name], key)
                    print(name, "unmasked people, 14-day losses, gains, unresolved after loss", peers)
                print(*key, "reversals", r["rank"]["reversals"],
                      "people losing an opening", all_people["firstLoss"],
                      "unresolved", all_people["unresolved"],
                      "of whom unmasked", all_people["unresolved"] - hidden["unresolved"])
    print("Checked both baselines across 140 rows including", comparisons, "masked scoring conditions.")


def verify(path):
    report = read(path, REVIEWED)
    cases = report["checks"]
    check(cases["full"] == cases["restored"], "restored comparison")
    for name in ("full", "hiddenMismatch", "hiddenMatch", "restored"):
        case = cases[name]
        check(case["mirror"] == dict(ab=case["ba"], ba=case["ab"], observed=case["observed"]), name)
    for name in ("expired", "revoked"):
        case, preview = cases[name], cases["preview"]
        check(case["changed"] and case["edges"] == preview["edges"]
              and case["batch"] != preview["batch"], name)
    check(cases["firmBefore"]["edges"] == [{"a": 0, "b": 1}, {"a": 0, "b": 2}]
          and cases["missingFirm"]["edges"] == [{"a": 0, "b": 2}], "firm answer")
    verify_rows(report["design"], report, True)
    balanced = {}
    for name, digest in WEIGHT.items():
        study = read(path.with_name(f"optional-weight-{name}.json"), digest)
        sample = balanced[name] = study["work"]
        check(sample["first"] == report[name]["first"], name)
        for mask, counts in study["balanced"].items():
            if mask == "complete":
                continue
            row = next(r for r in sample["result"] if r["mask"] == mask and r["k"] == "observed50")
            check(counts["anchor"] == [0, 0, sample["maskSize"], 0, 0], mask)
            for side, field in [("left", "abstainLeft"), ("right", "abstainRight")]:
                check(sum(counts[side][3:]) == row["rank"][field], (mask, side))
            check(counts["reversals"] <= row["rank"]["reversals"], mask)
            if mask.endswith("/mismatches"):
                matched = study["balanced"][mask.replace("/mismatches", "/matches")]
                check(matched["comparisons"] == counts["comparisons"], mask)
                print(mask, "equal coverage comparisons", counts["comparisons"],
                      "reversals vs full, mismatches / matches",
                      counts["reversals"], matched["reversals"])
    verify_rows(report["design"], balanced, False)


if __name__ == "__main__":
    verify(Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT)
