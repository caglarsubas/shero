"""Read saved synthetic reports and check proposed receipt examples offline."""

import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
EXPECTED_RESTORE = {
    "exercise": "M5-02",
    "synthetic": True,
    "snapshot": "PostgreSQL template copy",
    "stale_contact_found": True,
    "ledger_replays": 2,
    "reconciled": 1,
    "processor_requests_confirmed": 5,
    "remaining_delivery_jobs": 0,
    "anonymous_readiness_preserved": True,
    "selected_safety_evidence_preserved": True,
    "other_account_preserved": True,
    "copy_removed": True,
}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def check_history():
    times = set()
    for milestone in range(5, 25):
        path = HERE.parent / "validation" / f"m{milestone}" / "restore.json"
        saved = json.loads(path.read_text(encoding="utf-8"))
        for key, value in EXPECTED_RESTORE.items():
            require(
                type(saved.get(key)) is type(value) and saved[key] == value,
                f"M{milestone} differs at {key}",
            )
        stamp = saved["completed_at"]
        require(stamp and stamp not in times, f"Check M{milestone} completion time")
        times.add(stamp)
    print(f"M5–M24: {len(times)} saved synthetic restore reports agree.")


def check_examples():
    data = json.loads((HERE / "cap-254-status.json").read_text(encoding="utf-8"))
    base = set(data["baseline"])
    require(base and len(base) == len(data["baseline"]), "Invalid baseline")
    identifiers = set()
    isolated_gaps = set()
    allowed = 0
    for case in data["cases"]:
        name = case["id"]
        require(name and name not in identifiers, f"Duplicate or empty ID {name}")
        identifiers.add(name)
        require(
            set(case) <= {"id", "omit", "require", "receive", "expect_final"},
            f"Unknown field in {name}",
        )
        omitted = set(case.get("omit", []))
        require(omitted <= base, f"Unknown baseline proof in {name}")
        needed = base.union(case.get("require", []))
        observed = (base - omitted).union(case.get("receive", []))
        missing = needed - observed
        require((not missing) is case["expect_final"], f"Unexpected verdict in {name}")
        if not missing:
            allowed += 1
        if len(missing) == 1:
            isolated_gaps.update(missing)
    # Each baseline category must have a negative example. Processor outages
    # are interchangeable here. Developer must exercise each actual adapter.
    categories = {key for key in base if not key.startswith("A/processor/")}
    require(categories <= isolated_gaps, "Missing isolated omission case")
    require("A/processor/voice" in isolated_gaps, "Missing processor gap")
    require(0 < allowed < len(identifiers), "Both verdicts required")
    print(
        f"Proposed examples: {len(identifiers)} checked, {allowed} allow final "
        f"confirmation, {len(identifiers) - allowed} withhold it."
    )


if __name__ == "__main__":
    check_history()
    check_examples()
    print("Offline consistency only. No application test, provider proof or approval.")
