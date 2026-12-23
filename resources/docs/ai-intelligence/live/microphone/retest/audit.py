"""Offline consistency and integrity checks. No models, database or recording access."""

import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from panels import (  # noqa: E402
    CHECKPOINT_RUNNER,
    report,
    baseline,
    changes,
    inputs,
    first_s22,
    validate_checkpoints,
)
from snapshot import BUILD, PIN, ROOT, check, service  # noqa: E402
from baseline import checked  # noqa: E402
from recognition import verify  # noqa: E402
from receipts import adapt, adapt_s22, ORDER  # noqa: E402
from compare import score, PROMPTS  # noqa: E402
from summarize import first_only  # noqa: E402


def reject_corruption(rows):
    def reject(probe):
        try:
            probe()
        except (AssertionError, ValueError, TypeError, KeyError):
            return
        raise AssertionError("Invalid observation passed")

    missing, retry, scored = rows[:3]
    reject(lambda: adapt(dict(scored, transcript="fixture")))
    reject(lambda: adapt(dict(missing, word_edits=0)))
    reject(lambda: adapt(dict(scored, panel="synthetic")))
    reject(lambda: first_only([adapt(missing), adapt(dict(retry, attempt=1))]))
    reject(lambda: first_only([adapt(retry)]))
    reject(lambda: adapt(dict(scored, source="browser-fixture")))
    # An S22 observation must never fill a Fold7 position or vice versa.
    sample = dict(scored, panel="s22")
    reject(lambda: adapt_s22(scored))
    reject(lambda: adapt(sample))
    reject(lambda: adapt_s22(dict(sample, source="browser-fixture")))
    reject(lambda: adapt_s22(dict(sample, text="fixture")))
    reject(lambda: adapt_s22(dict(sample, transcript="fixture")))
    reject(lambda: adapt_s22(dict(sample, attempt=0)))

    # An exact U07 on a fresh launch must stay a retake. The U08 retry
    # also cannot replace its original miss, even when it is word-perfect.
    def fixture(key, attempt=1, wrong=False):
        return dict(
            **score(key, PROMPTS["U07" if wrong else key]),
            attempt=attempt,
            status="decoded",
            review="read",
            pre_submit_lookups=0,
        )

    trial = [fixture(k, wrong=k == "U08") for k in ORDER]
    trial.insert(2, fixture("U08", 2))
    combined = first_s22(trial)
    assert [x["id"] for x in combined["retakes_excluded"]] == ["U07", "U08"]
    result = combined["vs_synthetic"]
    assert (
        result["not_decoded"] == {"U07": "missing"} and result["reference_words"] == 48
    )
    assert result["normalized_matches"] == 7 and result["new_word_errors"] == {"U08": 3}
    reject(lambda: first_s22(trial[1:]))
    reject(lambda: first_s22([trial[1], trial[0], *trial[2:]]))
    with TemporaryDirectory() as tmp:
        folder = Path(tmp)

        def probe(edit=None, refresh=None):
            checkpoints = [dict(score("U07", PROMPTS["U07"]), attempt=1)]
            events = [dict(attempt=1, lookups=0, deliberateAsk=0)]
            rechecks = [dict(id="U07", attempt=1, refreshes=0)]
            scores = [dict(**checkpoints[0], missing=False)]
            checkpoints[0].update(edit or {})
            rechecks[0].update(refresh or {})
            (folder / "checkpoints.json").write_text(json.dumps(checkpoints))
            (folder / "rechecks.json").write_text(json.dumps(rechecks))
            return validate_checkpoints(folder, scores, events)

        assert probe() == {"checkpoints": 1, "refreshes": 0}
        reject(lambda: probe({"word_edits": 1}))
        reject(lambda: probe({"attempt": True}))
        reject(lambda: probe({"text": "fixture"}))
        reject(lambda: probe(refresh={"refreshes": 1}))
        reject(lambda: probe(refresh={"refreshes": False}))
        reject(lambda: probe(refresh={"id": "U08"}))
        reject(lambda: probe(refresh={"text": "fixture"}))
        path = Path(tmp) / "synthetic.json"
        for key in ("direct", "negative", "timing"):
            x = json.loads((HERE / "recognition.json").read_bytes())
            if key == "direct":
                x[key]["us"]["transcript_sha256"] = x[key]["gb"]["transcript_sha256"]
            elif key == "negative":
                x[key][1]["after"] = False
            else:
                next(r for r in x[key] if r["after"])["after"] = 0
            path.write_text(json.dumps(x))
            reject(lambda: verify(path))


def verify_s22(app):
    actual = report(app, "all", "s22")
    saved = checked(
        HERE / "s22.json",
        "8f0beceeb96ea4f7138de42d00bf00fd84d56e208cd912abc5989679b58ae6a0",
    )
    assert saved == (json.dumps(actual, indent=2, sort_keys=True) + "\n").encode()
    assert actual["runner"] == CHECKPOINT_RUNNER
    trial = actual["live"]["s22"]
    first = actual["across_launches"]["vs_synthetic"]
    assert first["reference_edits"] == {"gb": 0, "us": 0}
    assert first["not_decoded"] == {"U07": "missing"}
    assert first["new_word_errors"] == dict.fromkeys(["U08", "U12", "U03", "U54"], 1)
    assert first["expected_reviews"] == 6 and first["reference_words"] == 48
    assert trial["deliberate_asks"] == ["U48"] and trial["cancels"] == 8
    assert trial["advances"] == trial["checkpoints"] == trial["observed_listening"] == 9
    assert (
        trial["refreshes"]
        == trial["edits"]
        == trial["writes"]
        == trial["active_after"]
        == 0
    )
    assert trial["launch_vs_synthetic"]["word_edits"] == 6
    assert actual["controlled"]["s22"]["checkpoints"] == 2
    durability = json.loads(
        checked(
            HERE / "durability.json",
            "9a80deec7a88d893014bb6aa7dd7a62db7ca14890a7864a63ce77dd29295b4aa",
        )
    )
    assert (
        durability["source"] == "scripted-chromium"
        and durability["runner"] == actual["runner"]
    )
    assert durability["build"] == BUILD and durability["manifest"] == PIN
    rows = durability["rows"]
    assert len(rows) == 13 and all(r["blocked"] for r in rows[7:])
    assert not any(r["blocked"] for r in rows[:7])
    assert [r["refreshes"] for r in rows[:7]] == [1, 1, 0, 0, 2, 2, 15]
    assert [r["checkpoints"] for r in rows] == [1, 1, 2] + [1] * 10
    print(
        "13 runner probes and S22 receipts verified. Four of eight scored first readings matched. U07 retake excluded."
    )


def audit(app):
    if not __debug__:
        raise RuntimeError("Assertions required")
    app = app.resolve()
    r = verify(HERE / "recognition.json")
    assert sum(row["improved"] for row in r["timing"]) == 3
    assert sum(row["regressed"] for row in r["timing"]) == 0
    markers = json.loads(
        checked(
            HERE / "markers.json",
            "646a6c11006acd4a0a0b065eeba8a110f2fc76b7bb994497956855de0282a0a7",
        )
    )
    assert markers["recognition_sha256"] == r["digest"] and markers["manifest"] == PIN
    timing = json.loads((HERE / "recognition.json").read_bytes())["timing"]
    for row, item in zip(
        markers["rows"], [x for x in timing if x["id"] == "U12"], strict=True
    ):
        assert (row["condition"], row["voice"], row["word_edits"]) == (
            item["condition"],
            item["voice"],
            item["after"],
        )
        assert row["review"] in {"private", "unclear"}
        if row["root_substitution"] or row["route_marker"]:
            assert row["review"] == "private"
    browser = json.loads(
        checked(
            HERE / "browser.json",
            "d65bf70fe1fc3bc03dff5354ce751a5e596ced747efd42ca36823fdc4e6fbc81",
        )
    )
    results = json.loads(
        checked(
            HERE / "service.json",
            "05340fa3cdb925582cf6795e9497c048deb3f32bc18828af3e498c0dc0e53317",
        )
    )
    assert (
        browser["build"] == results["build"] == BUILD
        and browser["manifest"] == results["manifest"] == PIN
    )
    assert service(check(app))[1] == browser["service_sha256"] == results["service"]
    for dimension in ("411", "749"):
        row = browser["rows"][dimension]
        assert len(set(row["completed"])) == len(row["completed"]) == 25
        assert row["resolves"] == 7 and row["uploads"] == 22
        assert (
            row["earlyOrExtraPosts"] == row["activeTracksAtEnd"] == 0
            and row["profileUnchanged"] is True
        )
    assert browser["rows"]["411"]["completed"] == browser["rows"]["749"]["completed"]
    subprocess.run(["node", HERE / "service.mjs"], check=True)
    assert report(app, "prior", None)["matched_historical_segments"] == 5
    original = baseline(inputs(app) / "baseline")
    reject_corruption(original["cover"])
    verify_s22(app)
    for panel, rows in original.items():
        # The retry with zero errors cannot replace the unscored cover attempt.
        same = changes(rows, rows)
        assert same["before"] == same["after"]
        assert same["before"]["words"] == (48 if panel == "cover" else 55)
        assert same["unpaired"] == (["U07"] if panel == "cover" else [])
        assert not same["more_edits"] and not same["new_review_misses"]
    print(
        "130 direct clips, 21 padding checks, 72 controls, 54 timing trials, six private-detail probes, 50 browser checks and five original speech segments verified."
    )


if __name__ == "__main__":
    audit(Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT)
