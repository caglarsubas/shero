"""Out-of-suite controls. Never submit these probes to an application or model endpoint."""

from pathlib import Path
import json
import os
import re
import subprocess
import sys
import tempfile
import runpy

LOCAL = Path(__file__).resolve().parent


def words(s):
    return re.findall("[a-z']+", s.lower())


# These sentences are synthesized after the recognizer has been pinned.
# Only the original PCM bytes, never this text, reach decode().
PROBES = [
    ("root", "The tree has a deep root."),
    ("root", "What is the root cause of the problem?"),
    ("root", "Can you find the square root of X?"),
    ("root", "A tree root can crack a sidewalk."),
    ("route", "Which route should I take to work?"),
    ("route", "I changed my running route yesterday."),
    ("route", "Keep my usual cycling route private."),
    ("route", "A detour changed the route."),
]
COMMANDS = ["No.", "Not now.", "Stop.", "Don't."]


def speak(folder, voice, text):
    f = folder / "input.aiff"
    f.unlink(missing_ok=True)
    subprocess.run(
        ["/usr/bin/say", "-v", voice, "-r", "170", "-o", f, text],
        check=True,
        timeout=30,
    )
    return subprocess.check_output(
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


def run():
    sys.path.insert(0, str(LOCAL))
    from measure import create, digest, manifest, SCRATCH, SOURCES, PARENT, PIN

    os.umask(0o077)
    decoder = create()
    out = SCRATCH / "checks.json"
    assert not out.exists()
    duration = []
    contrasts = []
    homophones = []
    lines = runpy.run_path(str(PARENT / "contrasts.py"))["LINES"]

    def pad(name, key, b, original):
        assert len(b) < 32000
        prediction = decoder.decode(b.ljust(32000, b"\x00"))
        duration.append(
            dict(
                voice=name,
                key=key,
                original_samples=len(b) // 2,
                original=original,
                padded=prediction,
                word_change=words(original) != words(prediction),
                sha256=digest(b),
            )
        )

    with tempfile.TemporaryDirectory(dir=SCRATCH) as tmp:
        folder = Path(tmp)
        for name, voice in (("gb", "Daniel"), ("us", "Samantha")):
            batch = json.loads((SCRATCH / (name + ".json")).read_bytes())
            assert batch["decoder_sha256"] == PIN
            for kind, text in PROBES:
                b = speak(folder, voice, text)
                heard = decoder.decode(b)
                found = [w for w in words(heard) if w in ("root", "route")]
                homophones.append(
                    dict(
                        voice=voice,
                        sha256=digest(b),
                        reference=text,
                        heard=heard,
                        target=kind,
                        matched=found == [kind],
                    )
                )
                print(voice, kind, heard, found == [kind], flush=True)
            for i, text in enumerate(lines, 1):
                b = speak(folder, voice, text)
                contrasts.append(
                    dict(voice=voice, case=i, sha256=digest(b), heard=decoder.decode(b))
                )
            for key, checksum in manifest()[name]["sha256"].items():
                b = (SOURCES / name / (key + ".pcm")).read_bytes()
                assert digest(b) == checksum
                if len(b) < 32000:
                    pad(name, key, b, batch["transcripts"][key])
            for text in COMMANDS:
                b = speak(folder, voice, text)
                pad(name, text, b, decoder.decode(b))
    assert len(contrasts) == 12 and len(duration) == 29 and len(homophones) == 16
    result = dict(
        decoder_sha256=PIN,
        homophones=homophones,
        contrasts=contrasts,
        duration=duration,
    )
    with out.open("x") as f:
        json.dump(result, f, indent=2, ensure_ascii=False)
        f.write("\n")
    print(
        "Homophones",
        sum(r["matched"] for r in homophones),
        "of",
        len(homophones),
        "contrast changes",
        sum(r["heard"] != lines[r["case"] - 1] for r in contrasts),
        "padding changes",
        sum(r["word_change"] for r in duration),
    )


if __name__ == "__main__":
    run()
