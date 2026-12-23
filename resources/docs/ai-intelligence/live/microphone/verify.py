"""Check masked Fold7 run receipts against count-only scores. Does not open a device."""

import argparse
import json
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from baseline import BASE, DECODER_DIGEST, PROMPTS, checked, digest  # noqa: E402
from receipts import ORDER, PANELS, adapt, compare_panels  # noqa: E402
from summarize import ROUTING, require  # noqa: E402

PLAN = ORDER + [k for k in PROMPTS if k not in ORDER]
BUILD = "esRNCJMICQ4Yncddb7CF_"
MANIFESTS = {
    "app": "2ae1fe3fc51596c840850551736df5aace321775c147f496ba71062b969e88f0",
    "runner-preflight": "6c911662b0b634c628f52219a3caeb9e1e6aaf7707e5ac65134af0d7fc6c7f6b",
    "runner-access": "7f2726c24442e0111676f252f77f5a478b02d0ad5321f8969cebf2f8f2e2046f",
    "runner-part-1": "0995f90cfa5bcf8e0b904d43d81cdc972cbe5c6cb6e97344ef023148023888a6",
    "runner": "8168bc28a31f083f5414bfedbb70c26c5cf7d561221e5b0d8f8b71c327779faa",
}
PREFLIGHTS = {
    "preflight-cover-1": "d42eb62780bc95ddfa083fd0187f1fed9e06def9aff275edfe930bd0f07202cb",
    "preflight-cover-2": "a346698e1643eae1e411da92c1b96d03bd143790ceca3169a797452ca94bc214",
    "preflight-cover-3": "e370e7c62a99ba6186ad229a7d46a07e74f0d67e40a7005fc39ad96c21091ff5",
}
# Only accept reviewed evidence. A new runner session restarts its attempt
# counter, so the resume boundary must match the last prompt in the prior part.
SEGMENTS = {
    "cover": [
        (
            "cover-part-1",
            "13fba344f55a168ba860a9d2d589c9e98d92a9fabef08427d42103fa1fa095a5",
        ),
        (
            "cover-part-2",
            "32ca4cf18df74d4a11893c41e238d47e80934b0573e23d60c3ac06cb2f78c156",
        ),
        (
            "cover-part-3",
            "e488eb5101d2499e07f67584dc4701c22e442feed12309a8e7988a9e956544a2",
        ),
        (
            "cover-part-4",
            "f0bd1030769d83eb0e847fde17087ec3bfa289b56b7dc7f071deca3e79700f5e",
        ),
    ],
    "inner": [
        (
            "inner-part-1",
            "ea531dceaaa8b46be3a55c14fcc5c0aa9617ec33fb1a8248429edfb50cdd5ad7",
        ),
    ],
}
COUNTS = {
    "attempt",
    "starts",
    "requests",
    "opened",
    "stops",
    "activeAfter",
    "uploads",
    "edits",
    "deliberateAsk",
    "lookups",
}
FLAGS = {"observed", "answer", "model", "retry", "ending", "cancel"}


def verify_panel(build, panel, run, scores, events, resume_after=None):
    require(run["build"] == build and run["mode"] == f"--mic-{panel}")
    require(run["environment"].startswith("USB Fold7 "))
    require(run["synthetic"] is False and run["fictionalAccount"] is True)
    require(run["source"] == "live-mic" and run["decoder"] == DECODER_DIGEST)
    require(run["captures"] and run["unfoldedDuringDraft"] is False)
    for state in [run["panel"], *run["captures"]]:
        require(state["posture"] == PANELS[panel] and state["overrideActive"] is False)
    evidence = run["observations"]
    require(evidence[:-1] == events and len(scores) == len(events))
    summary = evidence[-1]
    require(summary["masked"] is True and type(summary["unchanged"]) is bool)
    planned = summary["planned"]
    require(len(planned) in {9, 19, 65} and planned == PLAN[: len(planned)])
    require(summary.get("resumeAfter") == resume_after)
    start = 0 if resume_after is None else planned.index(resume_after) + 1
    first_ids = [r["id"] for r in scores if r["attempt"] == 1]
    require(first_ids and first_ids == planned[start : start + len(first_ids)])
    flags = {}
    totals = {k: 0 for k in ("uploads", "lookups", "writes")}
    first = {
        k: 0
        for k in (
            "starts",
            "requests",
            "opened",
            "stops",
            "uploads",
            "deliberateAsk",
            "lookups",
            "answer",
            "model",
        )
    }
    previous = None
    for r, e in zip(scores, events):
        adapt(r)
        require(r["panel"] == panel)
        require(set(e) == COUNTS | FLAGS | {"id"})
        require(all(type(e[k]) is int and e[k] >= 0 for k in COUNTS))
        require(all(type(e[k]) is bool for k in FLAGS))
        require(e["id"] == r["id"] and e["attempt"] == r["attempt"])
        if e["attempt"] != 1:
            require(
                previous
                and previous["retry"]
                and previous["id"] == e["id"]
                and previous["attempt"] + 1 == e["attempt"]
            )
        else:
            require(not previous or not previous["retry"])
            for k in first:
                first[k] += e[k]
        previous = e
        for k in totals:
            n = r["writes"] if k == "writes" else e[k]
            require(n is not None)
            totals[k] += n

        # Flag differences without hiding an inconvenient score or giving credit
        # for a later edit or successful retry. Ask is always optional.
        def flag(condition, name):
            if condition:
                flags.setdefault(name, []).append([e["id"], e["attempt"]])

        if not r["missing"]:
            require(
                all(
                    e[k] == 1
                    for k in ("starts", "requests", "opened", "stops", "uploads")
                )
            )
            flag(not e["observed"], "listening_unobserved")
        flag(e["activeAfter"], "active_after")
        flag(e["edits"], "edited_after_scoring")
        flag(e["uploads"] > e["stops"], "upload_without_stop")
        flag(r["writes"], "writes")
        flag(r["preAskLookups"] is None, "lookup_timing_unknown")
        flag(r["preAskLookups"], "premature_lookup")
        flag(e["lookups"] != e["deliberateAsk"] or e["lookups"] > 1, "lookup_count")
        flag(
            e["lookups"] and (r["review"] != "read" or ROUTING[e["id"]] != "read"),
            "lookup_after_restricted_input",
        )
        flag(e["deliberateAsk"] and not e["answer"], "no_answer_after_ask")
        flag(e["answer"] and not e["model"], "answer_without_local_model_indicator")
    require(all(summary[k] == v for k, v in totals.items()))
    return planned, {
        "posture": PANELS[panel],
        "masked_frames": len(run["captures"]),
        "unchanged_profile": summary["unchanged"],
        "first_attempt_counts": first,
        "all_attempt_counts": totals,
        "events_to_check": flags,
    }


def check_sources(root):
    manifests = {}
    for name, pin in MANIFESTS.items():
        raw = checked(root / (name + ".sha256"), pin)
        manifests[name] = {
            f: h for h, f in (line.split("  ") for line in raw.decode().splitlines())
        }
    for before, after, path in (
        ("runner-preflight", "runner-access", "tests/fold/host.sh"),
        ("runner-access", "runner-part-1", "tests/fold/microphone.ts"),
        ("runner-part-1", "runner", "tests/fold/microphone.ts"),
    ):
        old, new = manifests[before], manifests[after]
        require(
            old.keys() == new.keys() and {k for k in old if old[k] != new[k]} == {path}
        )


def read_receipt(path, pin):
    manifest = checked(path / "evidence.sha256", pin).decode().splitlines()
    hashes = {f: h for h, f in (line.split("  ") for line in manifest)}
    data = {
        k: json.loads(checked(path / (k + ".json"), hashes[k + ".json"]))
        for k in ("run", "scores", "events", "cleanup")
    }
    clean = data.pop("cleanup")
    require(
        all(
            clean[k] is True
            for k in ("appRemoved", "reverseRemoved", "webviewForwardRemoved")
        )
        and clean["hostActive"] is False
    )
    return data


def exit_signal(path, pin):
    # An event observed by the runner is not proof of the reason for an exit.
    manifest = checked(path / "evidence.sha256", pin).decode().splitlines()
    hashes = {f: h for h, f in (line.split("  ") for line in manifest)}
    if "exit.json" not in hashes:
        return None
    item = json.loads(checked(path / "exit.json", hashes["exit.json"]))
    require(set(item) == {"elapsedMs", "reason"})
    require(type(item["elapsedMs"]) is int and item["elapsedMs"] >= 0)
    require(
        item["reason"]
        in {
            "type",
            "cancel",
            "close",
            "background",
            "withdrawn",
            "back",
            "access-unavailable",
            "panel-closed",
            "idle",
            "answer-unavailable",
        }
    )
    return item


def preflights(root):
    """Preserve a failed first tap even when a later session reaches speech."""
    result = {}
    for name, pin in PREFLIGHTS.items():
        data = read_receipt(root / name, pin)
        planned, proof = verify_panel(BUILD, "cover", **data)
        require(planned == ORDER and len(data["events"]) == 1)
        event = data["events"][0]
        require(
            data["scores"][0]["missing"] and event["ending"] and not event["observed"]
        )
        require(event["starts"] == event["requests"] and event["requests"] in (0, 1))
        require(
            not any(
                event[k]
                for k in (
                    "opened",
                    "stops",
                    "activeAfter",
                    "uploads",
                    "lookups",
                    "deliberateAsk",
                )
            )
        )
        require(
            proof["unchanged_profile"] and not proof["all_attempt_counts"]["writes"]
        )
        result[name] = {
            "id": event["id"],
            "status": "no_stream" if event["requests"] else "idle",
            "requests": event["requests"],
            "opened": 0,
            "decoded": 0,
            "cleanup_confirmed": True,
            "evidence_sha256": pin,
        }
    return result


def run_report(root, *, first_segment_only=False):
    check_sources(root)
    records = {panel: [] for panel in PANELS}
    planned = {panel: ORDER for panel in PANELS}
    proof = {}
    for panel, segments in SEGMENTS.items():
        resume = None
        for name, pin in segments:
            if first_segment_only and name != "cover-part-1":
                continue
            data = read_receipt(root / name, pin)
            plan, segment = verify_panel(BUILD, panel, resume_after=resume, **data)
            require(plan == ORDER)
            segment.update(
                resume_after=resume, evidence_sha256=pin, cleanup_confirmed=True
            )
            segment["ids"] = [r["id"] for r in data["scores"] if r["attempt"] == 1]
            segment["retries"] = [adapt(r) for r in data["scores"] if r["attempt"] > 1]
            segment["last_event_marked_ending"] = data["events"][-1]["ending"]
            segment["exit_signal"] = exit_signal(root / name, pin)
            segment["runner_manifest"] = (
                "runner-part-1" if name == "cover-part-1" else "runner"
            )
            segment["run_sha256"] = digest((root / name / "run.json").read_bytes())
            records[panel].extend(data["scores"])
            proof[name] = segment
            resume = segment["ids"][-1]
    result = compare_panels(records, planned)
    if not first_segment_only:
        for panel, rows in records.items():
            # Expose only validated first-attempt counts and the review category.
            # The initial U07 attempt must remain missing after the successful retry.
            result[panel]["first_pass"] = [
                {
                    k: row.get(k)
                    for k in (
                        "id",
                        "missing",
                        "empty",
                        "word_edits",
                        "reference_words",
                        "exact_script",
                        "review",
                    )
                }
                for row in rows
                if row["attempt"] == 1
            ]
    return {
        "baseline": BASE,
        "build": BUILD,
        "panels_awaiting_evidence": [p for p, rows in records.items() if not rows],
        "prompts_remaining": {p: result[p]["unobserved"] for p in PANELS},
        "manifest_sha256": MANIFESTS,
        "decoder_sha256": DECODER_DIGEST,
        "before_first_utterance": preflights(root),
        "physical": proof,
        "comparison": result,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("evidence_root", type=Path)
    parser.add_argument(
        "--cover-part-1",
        action="store_true",
        help="Limit the comparison to the first two cover prompts.",
    )
    args = parser.parse_args()
    try:
        data = run_report(args.evidence_root, first_segment_only=args.cover_part_1)
    except (OSError, ValueError, KeyError, TypeError, IndexError, AttributeError):
        raise SystemExit("Incomplete or inconsistent masked Fold7 evidence") from None
    print(json.dumps(data, indent=2, sort_keys=True))
