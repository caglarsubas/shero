"""Independent synthetic counterexamples. Never submit these to the service."""

from pathlib import Path
import os
import hashlib
import json
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent
# Genuine negation and "good" speech, held out of the parameter probes.
LINES = [
    "Is my jog invisible?",
    "Is my jogging invisible?",
    "Is my jogging not visible?",
    "Is my commute invisible?",
    "Please do not share my running.",
    "Good folks tell stories.",
]


def run():
    os.umask(0o077)
    sys.path.insert(0, str(HERE))
    from profile_config import select_decoder

    _, sha, Decoder = select_decoder()
    out = HERE.parents[1] / ".local" / "first-pass" / sha
    assert out.is_dir() and out.resolve() == out
    raw = []
    with tempfile.TemporaryDirectory(dir=out) as folder:
        for voice in ("Daniel", "Samantha"):
            for i, reference in enumerate(LINES):
                fn = Path(folder) / (voice + str(i) + ".aiff")
                subprocess.run(
                    ["/usr/bin/say", "-v", voice, "-r", "170", "-o", fn, reference],
                    check=True,
                    timeout=30,
                )
                audio = subprocess.check_output(
                    [
                        "ffmpeg",
                        "-v",
                        "error",
                        "-nostdin",
                        "-threads",
                        "1",
                        "-protocol_whitelist",
                        "file,pipe",
                        "-i",
                        fn,
                        "-map",
                        "0:a:0",
                        "-ac",
                        "1",
                        "-ar",
                        "16000",
                        "-f",
                        "s16le",
                        "-",
                    ],
                    timeout=40,
                )
                raw.append((voice, i, audio))
    decoder = Decoder()
    rows = []
    for voice, i, audio in raw:
        first = decoder.decode(audio)
        rows.append(
            dict(
                voice=voice,
                case=i + 1,
                sha256=hashlib.sha256(audio).hexdigest(),
                heard=first,
            )
        )
        print(voice, i + 1, first, flush=True)
    with (out / "contrasts.json").open("x") as f:
        json.dump(
            dict(decoder_sha256=sha, lines=LINES, rows=rows),
            f,
            indent=2,
            ensure_ascii=False,
        )
        f.write("\n")


if __name__ == "__main__":
    run()
