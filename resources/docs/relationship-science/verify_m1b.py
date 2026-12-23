"""Audit Algorithm's saved M1b counts and examples. No allocator or model is run."""
from math import comb
from pathlib import Path

from verify_m1 import check, check_estimate, read


SOURCE = Path(__file__).resolve().parents[1] / "matching-research"
FILES = {
    "ordinary-fixed": "15e53c49959ae7172a570bcb2b00a946928f8be37b1f4b1d41c7c9d97f9f5d99",
    "ordinary-returning": "b0a7e921bbad63b1d2e6317d66e5b4a171e5f91576bde094d16cc28184520457",
    "constrained-fixed": "9e983e7da13e4eb22bc58d0efa2b2ec13d2a1f09492f9b3fb084c750fa7dc99c",
    "constrained-returning": "cc59dd3df5d9d93102d14c6907a7feb6f75c87703dd788a597cd00e690e4b4de",
}
COMPARISONS = {"protectedVsFull", "intervalVsFull", "protectedVsWait",
               "intervalVsWait", "protectedVsInterval"}
COUNTS = """people firstLoss delayed missed firstGain earlier newOffer soleLost soleGained
waits priorWaits repeatOfferLost advancedThenAbsent recoveredFirstLoss repeatOfferGained
repeated lost recovered unresolved partnerChanged directionalLoss directionalGain""".split()


def check_row(q, key):
    n, loss, gain = q["people"], q["firstLoss"], q["firstGain"]
    affected, pools = q["affected"], q["lossPools"]
    any_loss = q["recovered"] + q["unresolved"]
    check(loss == q["delayed"] + q["missed"] and gain == q["earlier"] + q["newOffer"], key)
    check(q["lost"] == loss + q["repeatOfferLost"] + q["advancedThenAbsent"], key)
    check(q["delayed"] <= q["recoveredFirstLoss"] <= min(loss, q["recovered"]), key)
    check(loss - q["recoveredFirstLoss"] <= q["unresolved"], key)
    check(loss <= any_loss <= n and any_loss + q["repeated"] <= q["lost"], key)
    check(affected <= pools <= q["exposed"] <= 512 and affected <= loss, key)
    check(q["sparse"] == (affected < 30 or q["exposed"] < 30), key)
    check(q["poolIncidence"] == affected / 512, key)
    # Verify the displayed one-sided limit for the sparse 0, 1 and 2 pool cases.
    if affected <= 2 and q["exposed"] == 512:
        u = q["poolUpper95"]
        tail = sum(comb(512, i) * u**i * (1-u)**(512-i) for i in range(affected + 1))
        check(abs(tail - 0.05) < 1e-10, key)
    check_estimate(q["firstRate"], loss, n, key)
    check_estimate(q["gainRate"], gain, n, key)
    check_estimate(q["net"], gain - loss, n, key)
    check_estimate(q["waitDelta"], q["waits"] - q["priorWaits"], n, key)
    check_estimate(q["firstRecovery"], q["recoveredFirstLoss"], loss if affected >= 2 else 0, key)
    check_estimate(q["recovery"], q["recovered"], any_loss if pools >= 2 else 0, key)


def check_example(e, key):
    start = e["arrival"]
    for weeks, field in (("offers", "first"), ("priorOffers", "priorFirst")):
        seen = e[weeks]
        check(seen == sorted(set(seen)) and all(start <= w < 10 for w in seen), key)
        check(e[field] == next((w for w in seen if w < start + 4), None), key)
    missed = [w for w in e["priorOffers"] if w < start + 4 and w not in e["offers"]]
    check(e["loss"] == (missed[0] if missed else None), key)
    check(e["prior"] != e["current"] and (not missed or e["diverged"] <= missed[0]), key)


def check_exposure(v, label):
    """Compare protected to wait over the original M1b first-offer window."""
    s = v["stats"]["protected"]
    q = v["comparisons"]["protectedVsWait"]["access"]["all"]
    # Pre-divergence histories coincide. A loss by opening 5 requires an earlier switch.
    check(q["affected"] <= s["affected"] <= s["switches"] <= s["eligible"], label)
    check(s["switches"] == 0 or s["affected"] > 0, label)
    if not s["switches"]:
        check(q["firstGain"] == q["lost"] == q["directionalGain"] == q["directionalLoss"] == 0,
              (label, v["mask"]))
    if v["mask"] == "mismatches":
        observed = (s["eligible"], s["switches"], s["affected"], q["affected"],
                    q["directionalGain"], q["directionalLoss"], q["firstLoss"], q["recoveredFirstLoss"])
        expected = {
            "ordinary-fixed": (104, 3, 3, 0, 7, 0, 0, 0),
            "ordinary-returning": (110, 2, 2, 1, 5, 0, 1, 1),
            "constrained-fixed": (8, 0, 0, 0, 0, 0, 0, 0),
            "constrained-returning": (11, 1, 1, 0, 1, 0, 0, 0),
        }
        check(observed == expected[label], (label, "M1b exposure"))
        print(label, "M1b vs wait, alternative openings, switches, switching pools, pools with first loss,"
              " directional gains and losses, first losses and recoveries", observed)


def verify():
    rows = examples = 0
    for label, digest in FILES.items():
        f = read(SOURCE / f"returning-{label}.json", digest)
        d = f["design"]
        check(label == f'{f["setting"]}-{f["history"]}', label)
        check((d["first"], d["pools"], d["weeks"]) == (1120000, 512, 10), label)
        check(f["budget"] == 512 * 10 * d["settings"][f["setting"]] * 15, label)
        check(f["minutesPerPair"] == 15, label)
        for case, full, masked in [("fixed", "0/4", "0/4"), ("returnAC", "0/4", "0/2"),
                                   ("returnAB", "0/1", "0/4")]:
            check(f["example"][case] == {"complete": [["0/2", "1/3"], [full]],
                                           "masked": [["0/1", "2/3"], [masked]]}, case)
        check([v["mask"] for v in f["panel"]] == d["masks"], label)
        for v in f["panel"]:
            mask = v["mask"]
            check(set(v["comparisons"]) == COMPARISONS, label)
            check_exposure(v, label)
            for rule, s in v["stats"].items():
                check(s["minutes"] + 15 * s["unfilled"] == f["budget"] and s["teams"] == 512, label)
                check_estimate(s["fit"], s["weak"], s["reviewed"], (label, rule))
                if rule == "protected":
                    check(s["switches"] + s["abstained"] == s["eligible"], label)
            for name, c in v["comparisons"].items():
                key = label, mask, name
                a = c["access"]
                check(set(a) == set(d["groups"]), key)
                check(a["all"]["people"] == 20480 and a["masked"]["people"] == v["masked"], key)
                for field in COUNTS:
                    check(a["all"][field] == a["masked"][field] + a["unmasked"][field], (key, field))
                if f["history"] == "fixed" and name in ("protectedVsFull", "protectedVsWait"):
                    check(a["all"]["lost"] == a["all"]["firstGain"] == 0, key)
                for g, q in a.items():
                    check_row(q, (key, g))
                    rows += 1
                for event, e in c["examples"].items():
                    check_example(e, (key, event))
                    examples += 1
                if label == "ordinary-returning" and name in ("protectedVsFull", "protectedVsWait"):
                    if mask in ("complete", "mismatches", "multiple"):
                        q = a["unmasked"]
                        print(mask, name, "unmasked, delays, misses, gains, recovered first losses, pools",
                              *(q[k] for k in ("people", "delayed", "missed", "firstGain",
                                               "recoveredFirstLoss", "affected")))
                    if mask == "mismatches":
                        missed = c["examples"]["missed"]
                        check(missed["first"] is None, key)
                        if name == "protectedVsWait":
                            check((missed["pool"], missed["person"]) == (1120148, 23), key)
                            check(missed["offers"][0] - missed["loss"] == 4, key)
                        else:
                            check((missed["pool"], missed["person"]) == (1120010, 20), key)
                            check(missed["priorOffers"] == [1, 4] and not missed["offers"], key)
    check(rows == 600, "panel completeness")
    print(f"Checked 4 panels, 100 contrasts, {rows} group summaries and {examples} saved example records.")


if __name__ == "__main__":
    verify()
