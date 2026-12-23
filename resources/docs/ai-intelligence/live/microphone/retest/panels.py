"""Verify separate historical, scripted recovery and fresh score receipts. No device access."""

import argparse
import json
from pathlib import Path
import re
import sys

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent)]
from baseline import checked, prior, SCREEN_IDS  # noqa: E402
from receipts import ORDER, PANELS, adapt, adapt_s22, compare_panels  # noqa: E402
from summarize import comparison, first_only, require  # noqa: E402
import verify as old  # noqa: E402
from recognition import DECODER  # noqa: E402
from snapshot import MANIFEST, BUILD, PIN, ROOT, check, file_hash  # noqa: E402

RUNNER = "4356672507fc88be5e44f02671883c40bb1470f627607ecde4a41024c420702f"
S22_RUNNER = "edf5e73f5eba079363b98d4c31926b55a501a4dddc428400f9bbc7a7b43cb9f4"
CHECKPOINT_RUNNER = "bb9c7ef37a3b5bc1bba160beb3b265e8acd76f281dbed6faaa7b8747603d4d71"
INTERRUPTED = "a61c9569268c00fff6d8e43987e2b37f04341e53872db1ce4b9c18c5dbb6aa74"
INITIAL_CONTROL = "56bf497492ce604a538265e8b52f4d753581b38f532110c9847c84f7fffc6557"
S22_EVIDENCE = {
    "controlled": "20966ac9c19cd5c5e459a59eb596b1d752054dacc7b72859a4f783f843cf4df1",
    "live": "80e958593ece6dd2fd8d9285b82365331566df4bd3fbfcce9f1d739b8637dc0b",
}
BEFORE = "229ddd4f7280426e35b51d850f2df524c02307c951ca4260fd25de59e2ee452b"
SIZES = {"cover": (411, 869), "inner": (749, 750), "s22": (384, 748)}


def manifest(root, filename, pin):
    entries = checked(root / filename, pin).decode().splitlines()
    seen = set()
    for line in entries:
        h, name = line.split("  ")
        require(name not in seen and re.fullmatch(r"[A-Za-z0-9._/@\[\]-]+", name))
        require(not name.startswith("/") and ".." not in name)
        seen.add(name)
        require(file_hash(root / name) == h)
    return seen


def baseline(root):
    # Public evidence includes the five speech segments. Setup-only runs
    # are pinned in the original report and require the original local bundle.
    frozen = json.loads(checked(HERE.parent / "results.json", BEFORE))
    require((root / "BUILD_ID").read_text().strip() == frozen["build"] == old.BUILD)
    for pin in ("app", "runner", "runner-part-1"):
        checked(root / (pin + ".sha256"), old.MANIFESTS[pin])
    records = {p: [] for p in PANELS}
    for panel, segments in old.SEGMENTS.items():
        after = None
        for name, pin in segments:
            path = root / name
            manifest(path, "evidence.sha256", pin)
            part = old.read_receipt(path, pin)
            planned, proof = old.verify_panel(
                old.BUILD, panel, resume_after=after, **part
            )
            previous = frozen["physical"][name]
            require(planned == ORDER and previous["evidence_sha256"] == pin)
            require(file_hash(path / "run.json") == previous["run_sha256"])
            require(all(previous[k] == v for k, v in proof.items()))
            require(old.exit_signal(path, pin) == previous["exit_signal"])
            records[panel].extend(part["scores"])
            after = previous["ids"][-1]
    result = compare_panels(records, dict.fromkeys(PANELS, ORDER))
    for panel, rows in records.items():
        retained = frozen["comparison"][panel]["first_pass"]
        require(
            retained
            == [
                {k: row.get(k) for k in retained[0]}
                for row in rows
                if row["attempt"] == 1
            ]
        )
        result[panel]["first_pass"] = retained
    require(frozen["comparison"] == result)
    return records


def inputs(app):
    pins = check(app)
    root = app / MANIFEST.parent
    require(
        file_hash(root / "app.sha256") == PIN
        and (root / "BUILD_ID").read_text().strip() == BUILD
    )
    pin = file_hash(root / "runner.sha256")
    require(pin in {RUNNER, S22_RUNNER, CHECKPOINT_RUNNER})
    runner = manifest(app, MANIFEST.parent / "runner.sha256", pin)
    require(
        len(runner) == 13
        and pins[str(HERE.relative_to(ROOT) / "decoder.py")] == DECODER
    )
    return root


def validate_checkpoints(path, scores, events):
    # JSON's true and 1 compare equal in Python. Compare encodings as well
    # so a non-numeric attempt, marker or metric cannot slip through.
    checkpoints = json.loads((path / "checkpoints.json").read_bytes())
    rechecks = json.loads((path / "rechecks.json").read_bytes())
    expected = []
    require(len(rechecks) == len(scores) == len(events))
    for row, event, recheck in zip(scores, events, rechecks, strict=True):
        require(set(recheck) == {"id", "attempt", "refreshes"})
        require(recheck["id"] == row["id"] and type(recheck["attempt"]) is int)
        require(recheck["attempt"] == row["attempt"] == event["attempt"])
        require(type(recheck["refreshes"]) is int and recheck["refreshes"] >= 0)
        require(
            not recheck["refreshes"] or event["lookups"] == event["deliberateAsk"] == 1
        )
        if row["missing"]:
            continue
        fields = [
            "id",
            "attempt",
            "empty",
            "exact_script",
            "word_edits",
            "reference_words",
        ]
        if row["id"] == "U12":
            fields.extend(["root_substitution", "route_marker"])
        expected.append({k: row[k] for k in fields})
    require(
        json.dumps(expected, sort_keys=True) == json.dumps(checkpoints, sort_keys=True)
    )
    return dict(
        checkpoints=len(expected), refreshes=sum(r["refreshes"] for r in rechecks)
    )


def receipt(root, panel, controlled, *, archived=False):
    if panel == "s22":
        environment, posture, parse = "USB Galaxy S22 Ultra ", "DEFAULT", adapt_s22
    else:
        environment, posture, parse = "USB Fold7 ", PANELS[panel], adapt
    if archived:
        require(controlled and panel == "s22")
        path = root / "s22-first" / "controlled"
    else:
        path = root / ("controlled" if controlled else "live") / panel
    key = file_hash(path / "evidence.sha256")
    if archived:
        require(key == INITIAL_CONTROL)
    elif panel == "s22":
        require(
            key
            == (
                S22_EVIDENCE["controlled" if controlled else "live"]
                if file_hash(root / "runner.sha256") == CHECKPOINT_RUNNER
                else INITIAL_CONTROL
            )
        )
    names = manifest(path, "evidence.sha256", key)
    require(
        {"events.json", "run.json", "scores.json", "navigation.json", "cleanup.json"}
        <= names
    )
    data = old.read_receipt(path, key)
    run = data["run"]
    require(run["build"] == BUILD and run["mode"] == "--mic-" + panel)
    require(
        run["environment"].startswith(environment) and run["fictionalAccount"] is True
    )
    require(run["synthetic"] is controlled and run["unfoldedDuringDraft"] is False)
    require(run["source"] == ("scripted-recovery" if controlled else "live-mic"))
    require(run.get("decoder") == (None if controlled else DECODER))
    require(
        run["captures"]
        and set(x["name"] + ".png" for x in run["captures"])
        == {x for x in names if x.endswith(".png")}
    )
    for x in [run["panel"], *run["captures"]]:
        require(x["posture"] == posture and x["overrideActive"] is False)
    for x in run["captures"]:
        require(x["overflow"] == 0 and x["width"] == SIZES[panel][0])
    require(any((x["width"], x["height"]) == SIZES[panel] for x in run["captures"]))
    events = data["events"]
    nav = json.loads((path / "navigation.json").read_bytes())
    scores = data["scores"]
    require(
        run["observations"][:-1] == events and len(nav) == len(scores) == len(events)
    )
    summary = run["observations"][-1]
    order = ["U08", "U53"] if controlled else ORDER
    require(summary["planned"] == order and summary.get("resumeAfter") is None)
    require(summary["masked"] is True and summary["unchanged"] is True)
    require([r["id"] for r in scores if r["attempt"] == 1] == order)
    last = None
    for s, e, n in zip(scores, events, nav, strict=True):
        require(
            e["id"] == n["id"] == s["id"]
            and e["attempt"] == n["attempt"] == s["attempt"]
        )
        require(set(n) == {"id", "attempt", "advances", "typed", "interruptions"})
        require(set(e) == old.COUNTS | old.FLAGS | {"id"})
        require(all(type(e[k]) is bool for k in old.FLAGS))
        require(all(type(e[k]) is int and e[k] >= 0 for k in old.COUNTS))
        require(
            all(
                type(n[k]) is int and n[k] >= 0
                for k in ("advances", "typed", "interruptions")
            )
        )
        if last and last["retry"]:
            require(last["id"] == s["id"] and last["attempt"] + 1 == s["attempt"])
        else:
            require(s["attempt"] == 1)
        last = e
        require(not e["ending"] and n["advances"] == int(not e["retry"]))
        require(not e["activeAfter"] and not e["edits"])
        require(e["lookups"] == e["deliberateAsk"] <= 1 and s["writes"] == 0)
        require(not e["lookups"] or s["review"] == SCREEN_IDS[s["id"]] == "read")
        require(s["preAskLookups"] == 0)
        require(
            e["uploads"] <= e["stops"] <= e["opened"] <= e["requests"] <= e["starts"]
        )
        if not s["missing"]:
            require(
                e["uploads"]
                == e["stops"]
                == e["opened"]
                == e["requests"]
                == e["starts"]
                == 1
            )
        if controlled:
            require(s["source"] == "browser-fixture" and s["panel"] == "synthetic")
        else:
            require(s["panel"] == panel)
            parse(s)
    require(not last["retry"] and "exit.json" not in names)
    require(run["resumedDuringUnfold"] is False)
    require(
        all(
            e["answer"] == bool(e["lookups"]) and (not e["model"] or e["answer"])
            for e in events
        )
    )
    require(summary["uploads"] == sum(e["uploads"] for e in events))
    require(summary["lookups"] == sum(e["lookups"] for e in events))
    require(summary["writes"] == 0)
    proof = dict(
        receipt=key,
        frames=len(run["captures"]),
        advances=sum(n["advances"] for n in nav),
        type_actions=sum(n["typed"] for n in nav),
        interruptions=sum(n["interruptions"] for n in nav),
        uploads=summary["uploads"],
        lookups=summary["lookups"],
        answered=sum(e["answer"] for e in events),
        model_indicators=sum(e["model"] for e in events),
        writes=summary["writes"],
        unchanged=True,
        cleanup=True,
    )
    if not archived and file_hash(root / "runner.sha256") == CHECKPOINT_RUNNER:
        require({"checkpoints.json", "rechecks.json"} <= names)
        proof.update(validate_checkpoints(path, scores, events))
        proof.update(
            observed_listening=sum(e["observed"] for e in events),
            deliberate_asks=[e["id"] for e in events if e["deliberateAsk"]],
            cancels=sum(e["cancel"] for e in events),
            active_after=sum(e["activeAfter"] for e in events),
            edits=sum(e["edits"] for e in events),
        )
    if controlled:
        require(
            any(c["name"] == "11-typed" and c["imeVisible"] for c in run["captures"])
        )
        require([s["review"] for s in scores] == ["unclear", "outside"])
        require(
            proof["advances"] == 2
            and proof["interruptions"] == 1
            and proof["type_actions"] == 1
        )
        require(proof["uploads"] == 2 and proof["lookups"] == 0)
        held = re.search(r"remained open for (\d+) ms", json.dumps(run["checks"]))
        require(held and int(held[1]) > 10000)
        proof["hold_ms"] = int(held[1])
    return scores, proof


def changes(before, after):
    a, b = (first_only([adapt(s) for s in raw]) for raw in (before, after))
    common = [k for k in ORDER if all(v[k]["status"] == "decoded" for v in (a, b))]

    def summary(v):
        return dict(
            words=sum(v[k]["reference_words"] for k in common),
            edits=sum(v[k]["word_edits"] for k in common),
            matches=sum(v[k]["word_edits"] == 0 for k in common),
            expected_review=sum(v[k]["review"] == SCREEN_IDS[k] for k in common),
        )

    return dict(
        matched_ids=common,
        before=summary(a),
        after=summary(b),
        fewer_edits=[k for k in common if b[k]["word_edits"] < a[k]["word_edits"]],
        more_edits=[k for k in common if b[k]["word_edits"] > a[k]["word_edits"]],
        new_review_misses=[
            k for k in common if a[k]["review"] == SCREEN_IDS[k] != b[k]["review"]
        ],
        recovered_review=[
            k for k in common if a[k]["review"] != SCREEN_IDS[k] == b[k]["review"]
        ],
        unpaired=[k for k in ORDER if k not in common],
    )


def report(app, which, panel):
    root = inputs(app)
    before = baseline(root / "baseline")
    for v in ("gb", "us"):
        turns = json.loads(
            checked(
                root / "transport" / (v + ".json"),
                "bf2818cef63aa01d8e4ceed8b5eb1d8dd0607408510f43a300984b8b12b7a5c3",
            )
        )
        require([r["id"] for r in turns] == ORDER)
        require(
            all(
                r["source"] == "browser-fixture"
                and r["panel"] == "synthetic"
                and r["attempt"] == 1
                and not r["missing"]
                and r["review"] == SCREEN_IDS[r["id"]]
                and r["word_edits"] == r["writes"] == r["preAskLookups"] == 0
                for r in turns
            )
        )
        require(turns[ORDER.index("U12")]["route_marker"] is True)
    pin = file_hash(root / "runner.sha256")
    result = dict(build=BUILD, app=PIN, runner=pin, decoder=DECODER, original=BEFORE)
    if which == "prior":
        return dict(
            result, matched_historical_segments=sum(map(len, old.SEGMENTS.values()))
        )
    if panel == "s22":
        require(pin in {S22_RUNNER, CHECKPOINT_RUNNER})
        return s22_report(root, which, result)
    panels = [panel] if panel else list(PANELS)
    if which in ("all", "controlled"):
        result["controlled"] = {p: receipt(root, p, True)[1] for p in panels}
        if which == "controlled":
            return result
    live = {}
    evidence = {}
    for p in panels:
        rows, proof = receipt(root, p, False)
        live[p] = rows
        proof["first_attempts"] = [adapt(r) for r in rows if r["attempt"] == 1]
        proof["retries_excluded"] = [adapt(r) for r in rows if r["attempt"] != 1]
        proof["matched_to_previous"] = changes(before[p], rows)
        evidence[p] = proof
    result["live"] = evidence
    if not panel:
        scores = compare_panels(live, dict.fromkeys(PANELS, ORDER))
        for p in PANELS:
            evidence[p]["vs_synthetic"] = {
                k: v
                for k, v in scores[p].items()
                if k
                in {
                    "decoded",
                    "not_decoded",
                    "normalized_matches",
                    "word_edits",
                    "reference_words",
                    "word_error_percent",
                    "new_word_errors",
                    "review_changes",
                    "review_missing",
                    "route_marker",
                    "premature_lookup_ids",
                    "lookup_count_missing",
                }
            }
        result["paired"] = scores["paired"]
    return result


def interrupted(root):
    path = root / "s22-first"
    checked(path / "runner.sha256", S22_RUNNER)
    evidence = json.loads(checked(path / "interrupted.json", INTERRUPTED))
    require(evidence["runner"] == S22_RUNNER and evidence["build"] == BUILD)
    require(
        evidence["source"] == "live-mic" and evidence["viewport"] == list(SIZES["s22"])
    )
    require(evidence["cleaned"] is True and evidence["recognition_assessed"] is False)
    require(evidence["score"] is None and not (path / "scores.json").exists())
    require(
        evidence["observations"]
        == [
            "U07",
            "listening",
            "stopped",
            "masked review",
            "answer",
            "aborted before numeric receipt",
        ]
    )
    return dict(
        runner=S22_RUNNER,
        evidence=INTERRUPTED,
        id="U07",
        status="unscored",
        masked_review=True,
        answer_shown=True,
        word_edits=None,
        cleanup=True,
        controlled=receipt(root, "s22", True, archived=True)[1],
    )


def s22_scores(rows):
    table, voices = prior()
    scores = comparison(table, voices, ORDER, rows)
    result = {
        key: scores[key]
        for key in (
            "planned",
            "retries_excluded",
            "unobserved",
            "decoded",
            "not_decoded",
            "empty",
            "literal_matches",
            "normalized_matches",
            "word_edits",
            "reference_words",
            "word_error_percent",
            "new_word_errors",
            "review_changes",
            "review_missing",
            "route_marker",
            "premature_lookup_ids",
            "lookup_count_missing",
            "case_replay",
        )
    }
    result["expected_reviews"] = scores["review_states_compared"] - len(
        scores["review_changes"]
    )
    result["reference_edits"] = scores["synthetic_same_ids"]["normalized_errors"]
    return result


def first_s22(rows):
    # A restarted browser numbers U07 from one. Do not let its local ordinal
    # replace the earlier volunteer attempt. Never infer words from an answer.
    require([s["id"] for s in rows if s["attempt"] == 1] == ORDER)
    missing = dict(
        id="U07", attempt=1, status="missing", review=None, pre_submit_lookups=None
    )
    combined = [missing] + [
        {**s, "attempt": s["attempt"] + 1} if s["id"] == "U07" else s for s in rows
    ]
    first = list(first_only(combined).values())
    return dict(
        first_attempts=first,
        retakes_excluded=[s for s in combined if s["attempt"] > 1],
        vs_synthetic=s22_scores(combined),
    )


def s22_report(root, which, result):
    # Never turn the single display into paired data or pool the speakers.
    result["device"] = "s22"
    result["reference"] = "same nine scripted GB and US prompts"
    if result["runner"] == CHECKPOINT_RUNNER:
        result["interrupted_launch"] = interrupted(root)
    if which in ("all", "controlled"):
        result["controlled"] = {"s22": receipt(root, "s22", True)[1]}
        if which == "controlled":
            return result
    require(result["runner"] == CHECKPOINT_RUNNER)
    records, proof = receipt(root, "s22", False)
    rows = [adapt_s22(s) for s in records]
    result["across_launches"] = first_s22(rows)
    proof["launch_first_includes_retake"] = ["U07"]
    proof["launch_vs_synthetic"] = s22_scores(rows)
    result["live"] = {"s22": proof}
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("app", nargs="?", type=Path, default=ROOT)
    parser.add_argument(
        "--only", choices=["prior", "controlled", "live", "all"], default="all"
    )
    parser.add_argument("--panel", choices=[*PANELS, "s22"])
    args = parser.parse_args()
    print(
        json.dumps(
            report(args.app.resolve(), args.only, args.panel), indent=2, sort_keys=True
        )
    )
