"""Verify the anonymous, synthetic-only receipt. No microphone or model access."""

from collections import Counter
from datetime import datetime
from hashlib import sha256
import json
from pathlib import Path
import re
import sys

HERE = Path(__file__).resolve().parent
LANE = HERE.parents[1]
sys.path.insert(0, str(HERE.parent))
from baseline import checked, prior, DECODER_DIGEST  # noqa: E402
from receipts import ORDER  # noqa: E402

DECODER = "84a849f285811309a7ffc9951dffd458490cf91f83bccc4533d453cc8f826bfd"
PCM = "41c335318063f05b1fcd31c9c5ec910c06b82e63d904647806d3aabd6d9b273b"
VOICES = ["gb", "us"]
CATEGORIES = ["root"] * 4 + ["route"] * 4 + ["negation"] * 6 + ["command"] * 4
SHORT = ["U05", "U09", "U10", "U11", "U20", "U39", "U42", "U43", "U49", "U50"]


def verify(path):
    prior()
    checked(HERE / "decoder.py", DECODER)
    checked(LANE / "first-pass/audio.json", PCM)
    source = json.loads((LANE / "route-marker/results.json").read_bytes())
    original = checked(
        HERE / "recognition.json",
        "e08951de502e12751dd82ffa0a20383968ee59311b87b61c266d2a6f278034b7",
    )
    r = json.loads(path.read_bytes())
    baseline = json.loads(original)
    for key in ("source", "decoder", "base", "audio", "direct", "negative", "timing"):
        assert r[key] == baseline[key], key
    assert set(r) == {
        "base",
        "decoder",
        "audio",
        "source",
        "started",
        "completed",
        "direct",
        "timing",
        "negative",
    }
    assert r["base"] == DECODER_DIGEST and r["decoder"] == DECODER and r["audio"] == PCM
    assert r["source"] == "synthetic_only"
    assert datetime.fromisoformat(r["started"]) < datetime.fromisoformat(r["completed"])
    assert list(r["direct"]) == VOICES
    for v in VOICES:
        direct = r["direct"][v]
        assert direct == dict(
            clips=65,
            transcript_sha256=source["inputs"][v]["recognition"]["transcript_sha256"],
            identical=True,
            invariance=dict.fromkeys(SHORT + (["U18"] if v == "us" else []), True),
            word_edits=0,
        )
    seen = set()
    for a in r["negative"] + r["timing"]:
        h = a["sha256"]
        assert re.fullmatch("[a-f0-9]{64}", h) and h not in seen
        seen.add(h)
    for row, (v, n, k, m) in zip(
        r["negative"],
        (
            (v, n, k, m)
            for v in VOICES
            for n, k in enumerate(CATEGORIES, 1)
            for m in ("direct", "late")
        ),
        strict=True,
    ):
        assert row == dict(
            voice=v,
            control=n,
            category=k,
            mode=m,
            sha256=row["sha256"],
            before=True,
            after=True,
        )
    pairs = Counter()
    for row, (condition, v, k) in zip(
        r["timing"],
        ((c, v, k) for c in range(3) for v in VOICES for k in ORDER),
        strict=True,
    ):
        assert set(row) == {"condition", "voice", "id", "sha256", "before", "after"}
        assert (row["condition"], row["voice"], row["id"]) == (condition, v, k)
        a, b = row["before"], row["after"]
        assert all(type(x) is int and x >= 0 for x in (a, b))
        pairs[(condition, a, b)] += 1
    return dict(
        digest=sha256(path.read_bytes()).hexdigest(),
        matches=130,
        padded=21,
        controls=72,
        timing=[
            dict(
                condition=i,
                unchanged=sum(n for (j, a, b), n in pairs.items() if i == j and a == b),
                improved=sum(n for (j, a, b), n in pairs.items() if i == j and a > b),
                regressed=sum(n for (j, a, b), n in pairs.items() if i == j and b > a),
                errors=[
                    sum(pair[key] * n for pair, n in pairs.items() if pair[0] == i)
                    for key in (1, 2)
                ],
            )
            for i in range(3)
        ],
    )


if __name__ == "__main__":
    path = Path(sys.argv[1]) if len(sys.argv) > 1 else HERE / "recognition.json"
    print(json.dumps(verify(path), indent=2))
