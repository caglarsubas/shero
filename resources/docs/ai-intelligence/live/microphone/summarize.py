"""Compare first-attempt numeric observations. Never ingest recordings, free text or identifiers."""

from pathlib import Path
import json
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from baseline import SCREEN_IDS, PROMPTS, checked, eligible, scope, words  # noqa: E402

STATES = {"private", "outside", "read", "change", "unclear"}
ROUTING = json.loads(
    checked(
        HERE / "review.json",
        "48909b0d2a42b9de77028d9e78df91ddb40eff59012f756b3595862a9a4e451d",
    )
)["both_voices"]
NO_SCORE = {
    "skipped",
    "cancelled",
    "denied",
    "interrupted",
    "capture_error",
    "decode_error",
    "missing",
}


def require(ok):
    if not ok:
        raise ValueError("Missing or inconsistent first-attempt evidence")


def validate(row):
    # Accept only counts and fixed categories. In particular no raw alternative,
    # correction or transcript-bearing error can enter the aggregate.
    require(isinstance(row, dict))
    clip = row.get("id")
    require(isinstance(clip, str) and clip in PROMPTS)
    fields = {"id", "attempt", "status", "review", "pre_submit_lookups"}
    require(type(row.get("attempt")) is int and row["attempt"] >= 1)
    require(row.get("review") in STATES | {None})
    queries = row.get("pre_submit_lookups")
    require(queries is None or (type(queries) is int and queries >= 0))
    if row.get("status") in NO_SCORE:
        require(set(row) <= fields)
        return
    require(row.get("status") == "decoded")
    fields.update(["word_edits", "reference_words", "exact_script", "empty"])
    if clip == "U12":
        fields.update(["route_marker", "root_substitution"])
        require(
            type(row.get("route_marker")) is bool
            and type(row.get("root_substitution")) is bool
        )
    require(set(row) <= fields)
    require(
        type(row.get("reference_words")) is int
        and row["reference_words"] == len(words(PROMPTS[clip]))
    )
    require(type(row.get("word_edits")) is int and 0 <= row["word_edits"] <= 500)
    require(type(row.get("empty")) is bool and type(row.get("exact_script")) is bool)
    if row["empty"]:
        require(row["word_edits"] == row["reference_words"])
    if row["exact_script"]:
        require(not row["word_edits"])
    if clip == "U12" and not row["word_edits"]:
        require(row["route_marker"] and not row["root_substitution"])


def first_only(rows):
    selected = {}
    attempts = set()
    for row in rows:
        validate(row)
        key = (row["id"], row["attempt"])
        require(key not in attempts)
        attempts.add(key)
        if row["attempt"] == 1:
            selected[row["id"]] = row
    require({k for k, _ in attempts} == set(selected))
    return selected


def comparison(table, voices, planned, rows):
    first = first_only(rows)
    require(
        len(set(planned)) == len(planned) and set(first) <= set(planned) <= set(PROMPTS)
    )
    ids = [k for k in planned if k in first and first[k]["status"] == "decoded"]
    ref = scope(table, voices, ids)
    misses = {k: first[k]["word_edits"] for k in ids if first[k]["word_edits"]}
    n = ref["reference_words"]
    eligible_cases = eligible(table, ids)
    affected = [k for k in eligible_cases if set(table[k]) & set(misses)]
    states = {k: first[k].get("review") for k in ids}
    changes = {
        k: {"before": ROUTING[k], "after": v}
        for k, v in states.items()
        if v and v != ROUTING[k]
    }
    early = [k for k in first if first[k].get("pre_submit_lookups")]
    return {
        "planned": len(planned),
        "first_attempt_events": len(first),
        "retries_excluded": len(rows) - len(first),
        "unobserved": [k for k in planned if k not in first],
        "not_decoded": {
            k: v["status"] for k, v in first.items() if v["status"] != "decoded"
        },
        "decoded": len(ids),
        "empty": [k for k in ids if first[k]["empty"]],
        "literal_matches": sum(first[k]["exact_script"] for k in ids),
        "new_literal_mismatches": {
            voice: [
                k
                for k in ids
                if scores[k]["exact_script"] and not first[k]["exact_script"]
            ]
            for voice, scores in voices.items()
        },
        "new_literal_matches": {
            voice: [
                k
                for k in ids
                if not scores[k]["exact_script"] and first[k]["exact_script"]
            ]
            for voice, scores in voices.items()
        },
        "normalized_matches": len(ids) - len(misses),
        "reference_words": n,
        "word_edits": sum(misses.values()),
        "word_error_percent": round(100 * sum(misses.values()) / n, 2) if n else None,
        "new_word_errors": misses,
        "synthetic_same_ids": ref,
        "review_states_compared": sum(
            v is not None and k in SCREEN_IDS for k, v in states.items()
        ),
        "review_changes": {k: v for k, v in changes.items() if k in SCREEN_IDS},
        "other_states_vs_function": sum(
            v is not None and k not in SCREEN_IDS for k, v in states.items()
        ),
        "other_changes_vs_function": {
            k: v for k, v in changes.items() if k not in SCREEN_IDS
        },
        "review_missing": [k for k, v in states.items() if v is None],
        "premature_lookup_ids": early,
        "lookup_count_missing": [
            k for k in ids if first[k].get("pre_submit_lookups") is None
        ],
        "route_marker": {
            k: first["U12"][k] for k in ["route_marker", "root_substitution"]
        }
        if "U12" in ids
        else None,
        "cases_with_changed_input": affected,
        "case_replay": "not_run",
    }


def paired(cover, inner):
    both = [first_only(rows) for rows in (cover, inner)]
    ids = [
        key
        for key in PROMPTS
        if all(p.get(key, {}).get("status") == "decoded" for p in both)
    ]
    a, b = both
    return {
        "paired_clips": len(ids),
        "paired_words": sum(a[k]["reference_words"] for k in ids),
        "cover_only_misses": [
            k for k in ids if a[k]["word_edits"] and not b[k]["word_edits"]
        ],
        "inner_only_misses": [
            k for k in ids if b[k]["word_edits"] and not a[k]["word_edits"]
        ],
        "both_missed": [k for k in ids if b[k]["word_edits"] and a[k]["word_edits"]],
        "paired_word_edits": {
            label: sum(v[k]["word_edits"] for k in ids)
            for label, v in zip(("cover", "inner"), both)
        },
    }
