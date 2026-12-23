"""Optional offline replay. The only model input is the synthetic waveform."""
from hashlib import sha256
from pathlib import Path
import json
import runpy
import sys

import numpy as np


HERE = Path(__file__).resolve().parent
REPO = HERE.parents[3]
PLAN = "U07 U08 U48 U12 U13 U03 U53 U54 U56".split()


def run(fixtures):
    lane = REPO / "resources/docs/ai-intelligence/live/microphone"
    scorer = runpy.run_path(str(lane / "compare.py"))["score"]
    path = REPO / "tests/speech-input.py"
    assert sha256(path.read_bytes()).hexdigest() == "4b12aad6175e2165269a73de9d7328cc4872a1058672eac6e3a9018bafeb9af9"
    audio = runpy.run_path(str(path))
    engine = audio["Decoder"]()
    decode_before = audio["original"]["Decoder"].decode
    window = audio["original"]["speech_window"]
    reference = json.loads((HERE / "measurements/paired.json").read_bytes())
    assert len(reference) == 54
    for j, (lead, gain, snr) in enumerate([(17437, 1, 0), (9661, .33, 0), (15221, .19, 35)]):
        for v, voice in enumerate(("gb", "us")):
            for i, uid in enumerate(PLAN):
                n = v * len(PLAN) + i
                row = reference[18 * j + n]
                assert (voice, uid, "stress" + str(j)) == (row["voice"], row["prompt"], row["condition"])
                base = (fixtures / voice / (uid + ".pcm")).read_bytes()
                x = np.frombuffer(base, dtype="<i2")
                samples = np.pad(x.astype("float32") * gain, (lead, 9361))
                if snr:
                    scale = float(np.std(x)) * gain * (10 ** (-snr / 20))
                    samples += np.random.default_rng(841 + n).normal(0, scale, len(samples))
                clip = np.rint(samples).clip(-32768,32767).astype("<i2").tobytes()
                assert sha256(clip).hexdigest() == row["sha256"]
                assert (window(clip) != window(audio["condition"](clip))) == row["changed"]
                # Both calls use the same frozen network. Score after each
                # independent decode. The test verifies a recorded comparison.
                before = scorer(uid, decode_before(engine, clip))["word_edits"]
                after = scorer(uid, engine.decode(clip))["word_edits"]
                assert (before, after) == (row["before"], row["after"]), (j, voice, uid)
        print("Condition", j, "verified 18 pairs", flush=True)
    print("All 54 paired decodes and waveforms verified.")


if __name__ == "__main__":
    if not __debug__ or len(sys.argv) != 2:
        sys.exit("Pass the local synthetic fixture directory as the only argument.")
    run(Path(sys.argv[1]))
