"""Score an already decoded first attempt in memory. Never emit the transcript."""

import hashlib
import json
from pathlib import Path
import re
import sys

HERE = Path(__file__).resolve().parent
SCRIPT_DIGEST = "d1258bcea0d66f6572bb408bffb2b581bd711ce471bdd168669ba643c5a89fdb"
DECODER_DIGEST = "09cebedf91dbedc9a9322a534d05780ee0df6d9582236a7d82b48753f15d2d1e"
raw = (HERE / "prompts.json").read_bytes()
if hashlib.sha256(raw).hexdigest() != SCRIPT_DIGEST:
    raise ValueError("Unrecognized prompt set")
PROMPTS = {r["id"]: r["text"] for r in json.loads(raw)}


# Exact scoring functions from ../speech.py, checked by the offline self-test.
# Copying these two pure functions keeps the mic-side adapter dependency-free.
def words(text):
    # Normalize only for WER. The application receives untouched ASR text.
    s = re.sub(r"[^\w']+", " ", text.lower().replace("’", "'"))
    for number, spelling in [
        (45, "forty five"),
        (35, "thirty five"),
        (25, "twenty five"),
        (20, "twenty"),
        (30, "thirty"),
    ]:
        s = re.sub(rf"\b{spelling}\b", str(number), s)
    s = re.sub(r"\bmins?\b", "minutes", s)
    s = re.sub(r"\broute ex\b", "route x", s)
    return s.split()


def distance(x, y):
    dp = list(range(len(y) + 1))
    for i, a in enumerate(x, start=1):
        row = [i]
        for j, b in enumerate(y, start=1):
            row.append(min(row[-1] + 1, dp[j] + 1, dp[j - 1] + int(a != b)))
        dp = row
    return dp[-1]


def score(clip_id, first):
    """Call immediately after decoding, before any typing, retry or submission.

    Empty text counts all reference words as deletions. A cancelled, skipped or
    unavailable recording has no ASR observation and must not call score().
    """
    if clip_id not in PROMPTS or not isinstance(first, str) or len(first) > 500:
        raise ValueError("Invalid first-attempt input")
    ref = PROMPTS[clip_id]
    expected, actual = words(ref), words(first)
    row = {
        "id": clip_id,
        "reference_words": len(expected),
        "word_edits": distance(expected, actual),
        "exact_script": first == ref,
        "empty": not first.strip(),
    }
    if clip_id == "U12":
        row["route_marker"] = any(
            actual[i : i + 2] == ["route", "x"] for i in range(len(actual) - 1)
        )
        row["root_substitution"] = "root" in actual
    return row


if __name__ == "__main__":
    # The prompt ID may appear in process listings. Speech never passes via argv.
    try:
        if len(sys.argv) != 2:
            raise ValueError()
        print(json.dumps(score(sys.argv[1], sys.stdin.read(501))))
    except (ValueError, TypeError):
        raise SystemExit(
            "Expected one prompt ID and the first transcript on stdin"
        ) from None
