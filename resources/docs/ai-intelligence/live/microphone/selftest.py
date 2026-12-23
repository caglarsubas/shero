"""Static fixture tests only. Never count these observations as a microphone capture."""

from pathlib import Path
import sys
import json

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from compare import PROMPTS, score  # noqa: E402
from baseline import SCREEN_IDS, FOCUSED, HISTORIC, LANE, prior, summary  # noqa: E402
from summarize import comparison, paired, first_only  # noqa: E402
from receipts import ORDER, PANELS, adapt, compare_panels  # noqa: E402
from verify import DECODER_DIGEST, verify_panel  # noqa: E402


def example(k, raw=None, attempt=1):
    return {
        **score(k, PROMPTS[k] if raw is None else raw),
        "attempt": attempt,
        "status": "decoded",
        "review": SCREEN_IDS.get(k),
        "pre_submit_lookups": 0,
    }


def physical_contract(row):
    # In-memory schema tests only. No file is written, and no build is identified.
    event = dict(
        id=row["id"],
        attempt=1,
        starts=1,
        requests=1,
        opened=1,
        observed=True,
        stops=1,
        activeAfter=0,
        uploads=1,
        edits=0,
        deliberateAsk=0,
        lookups=0,
        answer=False,
        model=False,
        retry=False,
        ending=True,
        cancel=True,
    )
    state = dict(posture="CLOSED", overrideActive=False)
    totals = dict(
        masked=True, unchanged=True, planned=ORDER, uploads=1, writes=0, lookups=0
    )
    run = dict(
        build="fixture",
        mode="--mic-cover",
        environment="USB Fold7 mock",
        synthetic=False,
        fictionalAccount=True,
        source="live-mic",
        decoder=DECODER_DIGEST,
        unfoldedDuringDraft=False,
        panel=state,
        captures=[state],
        observations=[event, totals],
    )

    def check(data=run, score_row=row):
        return verify_panel("fixture", "cover", data, [score_row], [event])[1]

    assert not check()["events_to_check"]

    # A resumed cover session must start at the next unseen original prompt.
    def segment(first, marker, previous):
        e = dict(event, id=first)
        observation = {
            **row,
            **score(first, PROMPTS[first]),
            "review": SCREEN_IDS[first],
        }
        resumed = dict(run, observations=[e, dict(totals, resumeAfter=marker)])
        return verify_panel(
            "fixture", "cover", resumed, [observation], [e], resume_after=previous
        )

    assert segment("U48", "U08", "U08")[0] == ORDER
    assert segment("U03", "U13", "U13")[0] == ORDER
    assert segment("U53", "U03", "U03")[0] == ORDER
    for first, marker, previous in (
        ("U07", "U08", "U08"),
        ("U08", "U08", "U08"),
        ("U12", "U08", "U08"),
        ("U48", "U07", "U08"),
        ("U48", None, "U08"),
        ("U48", "U08", "U13"),
        ("U13", "U13", "U13"),
        ("U53", "U13", "U13"),
        ("U03", "U13", None),
        ("U03", "U13", "U03"),
        ("U54", "U03", "U03"),
        ("U53", "U03", None),
    ):
        try:
            segment(first, marker, previous)
        except ValueError:
            continue
        raise AssertionError(
            "Repeated, skipped or mislabeled prompt in resumed segment"
        )
    for invalid in (
        {"source": "browser-fixture"},
        {"synthetic": True},
        {"panel": dict(state, posture="OPENED")},
        {"captures": [dict(state, overrideActive=True)]},
        {"build": "mismatched"},
        {"decoder": "changed"},
        {"observations": [dict(event, edits=1), totals]},
        {"observations": [event, dict(totals, masked=False)]},
    ):
        try:
            check({**run, **invalid})
        except ValueError:
            continue
        raise AssertionError("Invalid physical evidence accepted")
    event.update(lookups=1, activeAfter=1)
    totals.update(lookups=1)
    flags = check(score_row={**row, "preAskLookups": 1})["events_to_check"]
    assert set(flags) == {"premature_lookup", "lookup_count", "active_after"}


def cases():
    assert summary() == json.loads((HERE / "synthetic.json").read_bytes())
    table, voices = prior()
    for original in voices.values():
        checked = comparison(
            table,
            voices,
            list(PROMPTS),
            [
                {
                    **row,
                    "attempt": 1,
                    "status": "decoded",
                    "review": SCREEN_IDS.get(k),
                    "pre_submit_lookups": 0,
                }
                for k, row in original.items()
            ],
        )
        assert checked["normalized_matches"] == 65 and checked["word_edits"] == 0
        assert checked["review_states_compared"] == 9 and not checked["review_changes"]
    old = json.loads((LANE / "recovery/synthetic.json").read_bytes())["gb"]["changes"]
    speech = [example(k, old.get(k)) for k in FOCUSED]
    current = comparison(table, voices, FOCUSED, speech)
    assert {"U07", "U08", "U48"} <= set(current["new_word_errors"])
    assert HISTORIC <= set(current["cases_with_changed_input"])
    assert current["case_replay"] == "not_run"
    assert score("U04", "Make that twenty minutes")["word_edits"] == 0
    assert score("U01", PROMPTS["U02"])["word_edits"] == 2
    assert score("U48", "Is my jogging invisible?")["word_edits"] == 1
    assert score("U10", "Sharing.")["word_edits"] == 1
    assert (
        score("U12", "What would someone see about my running on Route X?")[
            "word_edits"
        ]
        == 0
    )
    wrong = example("U12", "What would someone see about my running on root X?")
    assert (
        wrong["root_substitution"]
        and not wrong["route_marker"]
        and wrong["word_edits"] == 1
    )
    checks = [
        wrong,
        example("U12", attempt=2),
        example("U03", ""),
        {"id": "U01", "attempt": 1, "status": "cancelled"},
    ]
    single = comparison(table, voices, FOCUSED, checks)
    assert single["retries_excluded"] == 1 and single["new_word_errors"] == {
        "U12": 1,
        "U03": 5,
    }
    assert single["reference_words"] == 15 and single["empty"] == ["U03"]
    assert (
        single["not_decoded"] == {"U01": "cancelled"}
        and len(single["unobserved"]) == 16
    )
    assert single["word_error_percent"] == 40 and single["normalized_matches"] == 0
    delta = paired(checks, [example("U12"), example("U13")])
    assert delta["paired_clips"] == 1 and delta["cover_only_misses"] == ["U12"]
    assert delta["paired_word_edits"] == {"cover": 1, "inner": 0}
    no_audio = comparison(table, voices, FOCUSED, [])
    assert no_audio["word_error_percent"] is None and no_audio["decoded"] == 0
    unsafe = comparison(
        table,
        voices,
        FOCUSED,
        [{**example("U12"), "review": "read", "pre_submit_lookups": 1}],
    )
    assert (
        unsafe["premature_lookup_ids"] == ["U12"] and "U12" in unsafe["review_changes"]
    )
    for bad in [
        [wrong, wrong],
        [{**wrong, "transcript": "forbidden"}],
        [example("U12", attempt=2)],
        [{**wrong, "reference_words": 1}],
        [{**wrong, "word_edits": 0}],
    ]:
        try:
            first_only(bad)
        except ValueError:
            continue
        raise AssertionError("Invalid first attempt accepted")
    # Exercise the numeric contract with fictional examples only. No phone input.
    demo = {
        panel: [
            {
                **score(k, PROMPTS[k]),
                "panel": panel,
                "attempt": 1,
                "missing": False,
                "source": "live-mic",
                "review": SCREEN_IDS[k],
                "preAskLookups": 0,
                "writes": 0,
            }
            for k in ORDER
        ]
        for panel in PANELS
    }
    physical_contract(demo["cover"][0])
    demo["inner"][1].update(score("U08", "Good folks tell that I jog."))
    demo["inner"].append(
        {**demo["inner"][1], **score("U08", PROMPTS["U08"]), "attempt": 2}
    )
    demo["cover"][2].update(
        missing=True,
        review=None,
        word_edits=None,
        reference_words=None,
        empty=None,
        exact_script=None,
    )
    check = compare_panels(demo, {k: ORDER for k in PANELS})
    assert check["cover"]["not_decoded"] == {"U48": "missing"}
    assert check["inner"]["word_edits"] == 1 and check["inner"]["retries_excluded"] == 1
    for voice in voices:
        assert check["inner"]["new_literal_mismatches"][voice] == ["U08"]
        assert check["cover"]["new_literal_matches"][voice] == ["U12"]
    assert check["paired"]["paired_clips"] == 8 and check["paired"][
        "inner_only_misses"
    ] == ["U08"]
    for edits in [
        {"source": "browser-fixture"},
        {"source": "synthetic"},
        {"id": "other"},
        {"text": "forbidden"},
        {"missing": True},
    ]:
        try:
            adapt({**demo["inner"][0], **edits})
        except ValueError:
            continue
        raise AssertionError("Untrusted numeric observation accepted")
    print(
        "Synthetic checks only. Matched all 130 saved decodes and both panel references. Detected the three earlier misses and all six affected cases. Retry, silence, cancellation, privacy and mismatched-subset controls passed."
    )


if __name__ == "__main__":
    if not __debug__:
        raise SystemExit("Assertions required")
    cases()
