"""Run one independent decode per frozen synthetic PCM. No answer text."""

import json
from pathlib import Path
import hashlib
import os
import sys
from datetime import datetime, timezone

HERE = Path(__file__).resolve().parent
PARENT = HERE.parent / "first-pass"
SOURCES = HERE.parents[1] / ".local" / "speech"
PIN = "09cebedf91dbedc9a9322a534d05780ee0df6d9582236a7d82b48753f15d2d1e"
SCRATCH = SOURCES.parent / "first-pass" / PIN


def digest(data):
    return hashlib.sha256(data).hexdigest()


def now():
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds")


def manifest():
    raw = (PARENT / "audio.json").read_bytes()
    assert (
        digest(raw)
        == "41c335318063f05b1fcd31c9c5ec910c06b82e63d904647806d3aabd6d9b273b"
    )
    return json.loads(raw)["clips"]


def create():
    os.umask(0o077)
    assert digest((HERE / "decoder.py").read_bytes()) == PIN
    sys.path.insert(0, str(HERE))
    from decoder import Decoder

    SCRATCH.mkdir(mode=0o700, parents=True, exist_ok=True)
    assert SCRATCH.resolve() == SCRATCH
    return Decoder()


def measure():
    recognizer = create()
    ids = [f"U{i:02}" for i in range(1, 66)]
    inputs = manifest()
    files = {}
    for source in ("gb", "us"):
        assert not (SCRATCH / (source + ".json")).exists()
        clips = {key: (SOURCES / source / (key + ".pcm")).read_bytes() for key in ids}
        assert {k: digest(v) for k, v in clips.items()} == inputs[source]["sha256"]
        assert digest(b"".join(clips.values())) == inputs[source]["stimulus_sha256"]
        files[source] = clips
    print(now(), "130 matched recordings", flush=True)
    for source, clips in files.items():
        started = now()
        heard = {}
        for key, waveform in clips.items():
            heard[key] = recognizer.decode(waveform)
            if len(heard) % 20 == 0:
                print(now(), source, len(heard), flush=True)
        result = dict(
            source=source,
            started_utc=started,
            finished_utc=now(),
            decoder_sha256=PIN,
            audio_sha256=inputs[source]["stimulus_sha256"],
            transcripts=heard,
        )
        with (SCRATCH / (source + ".json")).open("x") as f:
            json.dump(result, f, indent=2, ensure_ascii=False)
            f.write("\n")
        print(now(), source, len(heard), "complete", flush=True)
    assert digest((HERE / "decoder.py").read_bytes()) == PIN


if __name__ == "__main__":
    measure()
