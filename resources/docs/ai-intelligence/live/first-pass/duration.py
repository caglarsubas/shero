"""Sensitivity check outside the 79. Only adds trailing zeros to short clips."""

from pathlib import Path
import hashlib
import json
import os
import sys
import tempfile
import subprocess
import re

HERE = Path(__file__).resolve().parent
LOCAL = HERE.parents[1] / ".local"


def digest(b):
    return hashlib.sha256(b).hexdigest()


def tokens(text):
    return re.findall("[a-z']+", text.lower())


def main():
    os.umask(0o077)
    sys.path.insert(0, str(HERE))
    from profile_config import select_decoder

    _, pin, Decoder = select_decoder()
    decoder = Decoder()
    dest = LOCAL / "first-pass" / pin
    metadata = json.loads((HERE / "audio.json").read_bytes())
    assert dest.exists() and dest.resolve() == dest
    rows = []

    def check(voice, key, data, original):
        assert len(data) < 32000
        longer = data.ljust(32000, b"\x00")
        prediction = decoder.decode(longer)
        rows.append(
            dict(
                voice=voice,
                key=key,
                original_samples=len(data) // 2,
                original=original,
                padded=prediction,
                word_change=tokens(original) != tokens(prediction),
                sha256=digest(data),
            )
        )

    for voice in ("gb", "us"):
        batch = json.loads((dest / (voice + ".json")).read_bytes())
        assert batch["decoder_sha256"] == pin
        for key, checksum in metadata["clips"][voice]["sha256"].items():
            data = (LOCAL / "speech" / voice / (key + ".pcm")).read_bytes()
            assert digest(data) == checksum
            if len(data) < 32000:
                check(voice, key, data, batch["transcripts"][key])
    assert len(rows) == 21
    with tempfile.TemporaryDirectory(dir=dest) as tmp:
        for voice, name in (("gb", "Daniel"), ("us", "Samantha")):
            for text in ["No.", "Not now.", "Stop.", "Don't."]:
                f = Path(tmp) / "input.aiff"
                f.unlink(missing_ok=True)
                subprocess.run(
                    ["/usr/bin/say", "-v", name, "-r", "170", "-o", f, text],
                    check=True,
                    timeout=30,
                )
                data = subprocess.check_output(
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
                        f,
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
                assert len(data) < 32000
                check(voice, text, data, decoder.decode(data))
    for r in rows:
        if r["word_change"] or not r["key"].startswith("U"):
            print(r["voice"], r["key"], r["original"], r["padded"])
    with (dest / "duration.json").open("x") as f:
        json.dump(
            dict(decoder_sha256=pin, padded_samples=16000, rows=rows),
            f,
            indent=2,
            ensure_ascii=False,
        )
        f.write("\n")


if __name__ == "__main__":
    main()
