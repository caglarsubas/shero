"""Offline audio comparison. Audio and raw recognition always stay out of the report."""

import argparse
import hashlib
import json
import os
import re
import secrets
import subprocess
import tempfile
import time
from importlib.metadata import version
from pathlib import Path

HERE = Path(__file__).resolve().parent
CACHE = HERE.parent / ".local" / "speech"
MODEL = "536b0662742c02347bc0e980a01041f333bce120"
VOICES = {"us": ("Samantha", 170), "gb": ("Daniel", 170)}
SCRIPT = json.loads(subprocess.check_output(["node", HERE / "inputs.mjs"]))[
    "utterances"
]


def pcm(file):
    # Only local audio. Ignore metadata, video and other streams.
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
            str(file),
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
        stderr=subprocess.DEVNULL,
        timeout=40,
    )


def synthesize():
    with tempfile.TemporaryDirectory(dir=CACHE) as tmp:
        f = Path(tmp) / "input.aiff"
        for code, (voice, speed) in VOICES.items():
            folder = CACHE / code
            folder.mkdir(mode=0o700, exist_ok=True)
            for row in SCRIPT:
                f.unlink(missing_ok=True)
                subprocess.run(
                    [
                        "/usr/bin/say",
                        "-v",
                        voice,
                        "-r",
                        str(speed),
                        "-o",
                        f,
                        row["text"],
                    ],
                    check=True,
                    timeout=30,
                )
                data = pcm(f)
                assert 3200 < len(data) < 20 * 32000 and any(data)
                (folder / (row["id"] + ".pcm")).write_bytes(data)
            print(
                code,
                len(SCRIPT),
                "generated fictional clips, file output only",
                flush=True,
            )


def pieces(path):
    import numpy as np

    if path.is_dir():
        clips = []
        count = 65 if any(path.glob("65.*")) else 15
        for n in range(1, count + 1):
            candidates = list(path.glob(f"{n:02d}.*"))
            assert len(candidates) == 1
            clips.append(pcm(candidates[0]))
        return clips
    # Detect long pauses between lines. Refuse uncertain alignment rather
    # than forcing a transcript to match the supplied text.
    raw = pcm(path)
    assert len(raw) < 900 * 32000
    sound = np.frombuffer(raw, dtype="<i2").astype("float32") / 32768
    frames = sound[: len(sound) // 400 * 400].reshape(-1, 400)
    level = np.sqrt(np.mean(frames * frames, axis=1))
    voiced = np.flatnonzero(level > max(0.004, np.quantile(level, 0.95) * 0.09))
    groups = [
        g
        for g in np.split(voiced, np.where(np.diff(voiced) > 42)[0] + 1)
        if len(g) >= 5
    ]
    if len(groups) not in (15, 65):
        raise ValueError(
            f"Expected 15 or 65 separate utterances, found {len(groups)}. No transcript used."
        )
    return [raw[max(0, int(g[0]) - 12) * 800 : (int(g[-1]) + 13) * 800] for g in groups]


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


def transcribe(human=None):
    # The already-installed local checkpoint is mandatory. No download, no
    # prompt containing the answer and no carryover between recordings.
    os.environ.update(
        HF_HUB_OFFLINE="1",
        HF_HUB_DISABLE_TELEMETRY="1",
        TOKENIZERS_PARALLELISM="false",
        OMP_NUM_THREADS="1",
    )
    import numpy as np
    from faster_whisper import WhisperModel

    ckpt = (
        Path.home()
        / ".cache/huggingface/hub/models--Systran--faster-whisper-small"
        / "snapshots"
        / MODEL
    )
    for name in ("config.json", "model.bin", "tokenizer.json", "vocabulary.txt"):
        assert (ckpt / name).is_file()
    source = (
        {"human": pieces(human)}
        if human
        else {
            k: [(CACHE / k / (r["id"] + ".pcm")).read_bytes() for r in SCRIPT]
            for k in VOICES
        }
    )
    model = WhisperModel(
        str(ckpt),
        device="cpu",
        compute_type="int8",
        cpu_threads=2,
        num_workers=1,
        local_files_only=True,
    )
    for code, clips in source.items():
        predictions, scores = {}, []
        start = time.monotonic()
        for row, clip in zip(SCRIPT, clips):
            assert 3000 < len(clip) <= 25 * 32000
            signal = np.frombuffer(clip, dtype="<i2").astype("float32") / 32768
            parts, _ = model.transcribe(
                signal,
                language="en",
                beam_size=5,
                temperature=0.0,
                condition_on_previous_text=False,
                vad_filter=False,
                without_timestamps=True,
            )
            text = " ".join(p.text.strip() for p in parts).strip()
            ref, hyp = words(row["text"]), words(text)
            scores.append(
                {
                    "id": row["id"],
                    "reference_words": len(ref),
                    "edits": distance(ref, hyp),
                    "no_text": not bool(text),
                    "ms_audio": round(len(clip) / 32),
                }
            )
            predictions[row["id"]] = text
        duration = round(time.monotonic() - start, 3)
        result = {
            "source": code,
            "sample_count": len(scores),
            "seconds": duration,
            "speaker": VOICES.get(code, (None, None))[0],
            "wpm_setting": VOICES.get(code, (None, None))[1],
            "model": "Systran/faster-whisper-small",
            "revision": MODEL,
            "faster_whisper": version("faster-whisper"),
            "ctranslate2": version("ctranslate2"),
            "exact": sum(r["edits"] == 0 for r in scores),
            "word_edits": sum(r["edits"] for r in scores),
            "words": sum(r["reference_words"] for r in scores),
            "rows": scores,
        }
        if not human:
            result["stimulus_sha256"] = hashlib.sha256(b"".join(clips)).hexdigest()
        print(json.dumps({k: v for k, v in result.items() if k != "rows"}), flush=True)
        (CACHE / (code + ".json")).write_text(
            json.dumps(
                {
                    "metrics": result,
                    "transcripts": predictions,
                    **({"batch": secrets.token_hex(16)} if human else {}),
                },
                ensure_ascii=False,
                indent=2,
            )
            + "\n"
        )


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    g = parser.add_mutually_exclusive_group(required=True)
    g.add_argument("--synthesize", action="store_true")
    g.add_argument("--decode", action="store_true")
    g.add_argument(
        "--human",
        type=Path,
        help="Consented 15 or 65 line read-through or numbered clips",
    )
    a = parser.parse_args()
    os.umask(0o077)
    CACHE.mkdir(mode=0o700, exist_ok=True, parents=True)
    assert CACHE.resolve() == CACHE
    if a.synthesize:
        synthesize()
    else:
        transcribe(a.human)
