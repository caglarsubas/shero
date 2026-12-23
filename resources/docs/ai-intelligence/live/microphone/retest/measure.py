"""Compare old and new anonymous PCM inputs locally. Only fictional synthesis is used."""

from datetime import datetime, timezone
from hashlib import sha256
import json
from pathlib import Path
import runpy
import sys
import tempfile

import numpy as np

HOME = Path(__file__).resolve().parent
LANE = HOME.parents[1]
sys.path.insert(0, str(HOME))
sys.path.insert(0, str(HOME.parent))
from compare import score, words  # noqa: E402
from receipts import ORDER  # noqa: E402
from decoder import Decoder, speech_window, base  # noqa: E402
from baseline import prior, checked, DECODER_DIGEST  # noqa: E402

PIN = "84a849f285811309a7ffc9951dffd458490cf91f83bccc4533d453cc8f826bfd"
AUDIO = "41c335318063f05b1fcd31c9c5ec910c06b82e63d904647806d3aabd6d9b273b"
cache = LANE.parent / ".local/speech"
controls = runpy.run_path(str(LANE / "route-marker/checks.py"))
lines = runpy.run_path(str(LANE / "first-pass/contrasts.py"))["LINES"]


def now():
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds")


def checksum(b):
    return sha256(b).hexdigest()


def run():
    checked(HOME / "decoder.py", PIN)
    manifest = json.loads(checked(LANE / "first-pass/audio.json", AUDIO))["clips"]
    saved = json.loads(
        checked(
            LANE / "route-marker/results.json",
            "aed8cc1f6bf4519a9b65987dd7dd4a1e594f4513bd0718944edc166dd4412f27",
        )
    )
    prior()
    result = {
        "source": "synthetic_only",
        "decoder": PIN,
        "base": DECODER_DIGEST,
        "audio": AUDIO,
        "started": now(),
        "direct": {},
        "negative": [],
        "timing": [],
    }
    out = Path(sys.argv[1])
    assert not out.exists()
    samples = {}
    for voice in ("gb", "us"):
        samples[voice] = {
            q: checked(cache / voice / (q + ".pcm"), h)
            for q, h in manifest[voice]["sha256"].items()
        }
        for b in samples[voice].values():
            assert speech_window(b) == b
    print(now(), "130 originals byte-identical at model input", flush=True)

    def save(label):
        print(now(), label, flush=True)
        out.write_text(json.dumps(result, indent=2) + "\n")

    model = Decoder()

    def paired(b):
        new = speech_window(b)
        old = base["Decoder"].decode(model, b)
        actual = old if new == b else model.decode(b)
        return old, actual

    with tempfile.TemporaryDirectory() as folder:
        for voice, name in (("gb", "Daniel"), ("us", "Samantha")):
            probes = [
                *controls["PROBES"],
                *(("negation", line) for line in lines),
                *(("command", line) for line in controls["COMMANDS"]),
            ]
            for i, (target, text) in enumerate(probes):
                audio = controls["speak"](Path(folder), name, text)

                def passed(heard):
                    if target in ("root", "route"):
                        return [
                            w
                            for w in controls["words"](heard)
                            if w in ("root", "route")
                        ] == [target]
                    return words(heard) == words(text)

                for condition, b in (
                    ("direct", audio),
                    ("late", bytes(2 * 12347) + audio + bytes(2 * 11200)),
                ):
                    before, after = paired(b)
                    item = dict(
                        voice=voice,
                        control=i + 1,
                        category=target,
                        mode=condition,
                        sha256=checksum(b),
                        before=passed(before),
                        after=passed(after),
                    )
                    result["negative"].append(item)
                    if not item["after"]:
                        print(
                            now(),
                            "control miss",
                            voice,
                            i + 1,
                            condition,
                            item["before"],
                            flush=True,
                        )
            save(voice + " controls")
    for voice in ("gb", "us"):
        decoded = {}
        pad_checks = {}
        for q, b in samples[voice].items():
            decoded[q] = model.decode(b)
            if len(b) < 32000:
                pad_checks[q] = words(model.decode(b.ljust(32000, b"\x00"))) == words(
                    decoded[q]
                )
        raw = checksum(
            json.dumps(decoded, ensure_ascii=False, separators=(",", ":")).encode()
        )
        result["direct"][voice] = dict(
            clips=len(decoded),
            transcript_sha256=raw,
            identical=raw == saved["inputs"][voice]["recognition"]["transcript_sha256"],
            invariance=pad_checks,
            word_edits=sum(score(q, val)["word_edits"] for q, val in decoded.items()),
        )
        save(voice + " direct " + str(result["direct"][voice]))
    for condition, (lead, gain, snr) in enumerate(
        ((17437, 1, 0), (9661, 0.33, 0), (15221, 0.19, 35))
    ):
        n = 0
        for voice in ("gb", "us"):
            for key in ORDER:
                x = np.frombuffer(samples[voice][key], dtype="<i2")
                a = np.pad(x.astype("float32") * gain, (lead, 9361))
                if snr:
                    a += np.random.default_rng(841 + n).normal(
                        0, float(np.std(x)) * gain * (10 ** (-snr / 20)), len(a)
                    )
                b = np.rint(a).clip(-32768, 32767).astype("<i2").tobytes()
                old, actual = paired(b)
                result["timing"].append(
                    dict(
                        voice=voice,
                        id=key,
                        condition=condition,
                        sha256=checksum(b),
                        before=score(key, old)["word_edits"],
                        after=score(key, actual)["word_edits"],
                    )
                )
                n += 1
            rows = [
                x
                for x in result["timing"]
                if x["condition"] == condition and x["voice"] == voice
            ]
            save(
                voice
                + " timing "
                + str(condition)
                + " "
                + str(
                    [
                        (x["id"], x["before"], x["after"])
                        for x in rows
                        if x["before"] or x["after"]
                    ]
                )
            )
    result["completed"] = now()
    save("done")


if __name__ == "__main__":
    run()
