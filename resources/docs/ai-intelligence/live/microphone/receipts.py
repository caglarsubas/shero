"""Translate Developer's count-only observations. No recording or transcript input."""

from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from baseline import FIRST, SCREEN_IDS, prior, checked  # noqa: E402
from summarize import comparison, paired, require, validate  # noqa: E402

ORDER = ["U07", "U08", "U48", "U12", "U13", "U03", "U53", "U54", "U56"]
MORE = [k for k in FIRST if k not in ORDER]
PANELS = {"cover": "CLOSED", "inner": "OPENED"}
KEYS = {
    "source",
    "panel",
    "id",
    "attempt",
    "missing",
    "review",
    "preAskLookups",
    "writes",
}
METRICS = {"empty", "reference_words", "word_edits", "exact_script"}
MARKER = {"route_marker", "root_substitution"}


def adapt(record):
    """Only a real Fold7 panel can enter the historical paired comparison."""
    return _adapt(record, PANELS)


def adapt_s22(record):
    """Keep the single-screen S22 cohort disjoint from both Fold7 panels."""
    return _adapt(record, {"s22"})


def _adapt(record, panels):
    require(isinstance(record, dict) and KEYS <= record.keys())
    require(record["source"] == "live-mic" and record["panel"] in panels)
    require(type(record["missing"]) is bool)
    allowed = METRICS | (MARKER if record["id"] == "U12" else set())
    require(set(record) <= KEYS | allowed)
    row = {
        "id": record["id"],
        "attempt": record["attempt"],
        "status": "missing" if record["missing"] else "decoded",
        "review": record["review"],
        "pre_submit_lookups": record["preAskLookups"],
    }
    for k in ("writes", "preAskLookups"):
        n = record[k]
        require((type(n) is int and n >= 0) or n is None)
    if record["missing"]:
        # A missing sample cannot become a zero-error observation.
        require(all(record.get(k) is None for k in allowed))
    else:
        require(allowed <= record.keys())
        row.update({k: record[k] for k in allowed})
    validate(row)
    return row


def compare_panels(records, planned):
    """An upstream physical build and posture check is required for provenance."""
    require(set(records) == set(PANELS) == set(planned))
    require(set(ORDER) == set(SCREEN_IDS))
    checked(
        HERE / "compare.py",
        "5a9b3928de154755189ac32591c8c799bb67b1a9f9e185ac6ae90f0ecab252c6",
    )
    table, voices = prior()
    collected = {}
    report = {}
    for panel in PANELS:
        all_records = records[panel]
        rows = [adapt(r) for r in all_records]
        require(all(r["panel"] == panel for r in all_records))
        collected[panel] = rows
        current = comparison(table, voices, planned[panel], rows)
        current["writes_observed"] = [
            r["id"] for r in all_records if r["attempt"] == 1 and r["writes"]
        ]
        current["write_counts_missing"] = [
            r["id"] for r in all_records if r["attempt"] == 1 and r["writes"] is None
        ]
        # Always show the original phone subset, even if additional speech is available.
        selected = [r for r in rows if r["id"] in ORDER]
        primary = comparison(table, voices, ORDER, selected)
        current["earlier_phone_subset"] = {
            k: primary[k]
            for k in (
                "decoded",
                "normalized_matches",
                "literal_matches",
                "reference_words",
                "word_edits",
                "new_word_errors",
                "review_states_compared",
                "review_changes",
                "unobserved",
                "not_decoded",
            )
        }
        report[panel] = current
    report["paired"] = paired(**collected)
    return report
