"""Decode each frozen synthetic clip once. No reference transcripts in this process."""

from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent

CACHED = HERE.parents[1] / ".local"
SOURCE = CACHED / "speech"
OUTPUT = CACHED / "first-pass"


def sha(b):
    return hashlib.sha256(b).hexdigest()


def now():
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds")


def measure():
    sys.path.insert(0, str(HERE))
    from profile_config import select_decoder

    os.umask(0o077)
    data = (HERE / "audio.json").read_bytes()
    assert (
        sha(data) == "41c335318063f05b1fcd31c9c5ec910c06b82e63d904647806d3aabd6d9b273b"
    )
    meta = json.loads(data)
    source, script, Decoder = select_decoder()
    target = OUTPUT / script
    target.mkdir(mode=0o700, parents=True, exist_ok=True)
    assert target.resolve() == target
    assert not any((target / (v + ".json")).exists() for v in ("gb", "us"))
    stimuli = {}
    for name in ("gb", "us"):
        manifest = meta["clips"][name]
        ids = [f"U{i:02d}" for i in range(1, 66)]
        assert list(manifest["sha256"]) == ids
        clips = {id: (SOURCE / name / (id + ".pcm")).read_bytes() for id in ids}
        assert {id: sha(b) for id, b in clips.items()} == manifest["sha256"]
        assert sha(b"".join(clips.values())) == manifest["stimulus_sha256"]
        stimuli[name] = clips
    print(now(), "130 raw clips verified", flush=True)
    recognizer = Decoder()
    for name, clips in stimuli.items():
        start = now()
        transcripts = {}
        for id, pcm in clips.items():
            text = recognizer.decode(pcm)
            assert isinstance(text, str) and id not in transcripts
            transcripts[id] = text
            if len(transcripts) % 10 == 0:
                print(now(), name, len(transcripts), flush=True)
        out = {
            "source": name,
            "started_utc": start,
            "finished_utc": now(),
            "decoder_sha256": script,
            "audio_sha256": meta["clips"][name]["stimulus_sha256"],
            "transcripts": transcripts,
        }
        with (target / (name + ".json")).open("x") as f:
            json.dump(out, f, indent=2, ensure_ascii=False)
            f.write("\n")
        print(now(), name, len(transcripts), "complete", flush=True)
    assert sha(source.read_bytes()) == script


if __name__ == "__main__":
    measure()
