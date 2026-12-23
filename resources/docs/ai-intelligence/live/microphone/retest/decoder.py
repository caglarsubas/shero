"""Single-pass, local speech recognition. The only input is 16 kHz mono s16le PCM.

Keep the validated recognition path for clips without a long quiet lead-in.
For a late start, bound outer silence before feature extraction. No words,
test identifiers, expected phrases or question context enter the decoder.
"""

from hashlib import sha256
from pathlib import Path
import runpy
import sys

import numpy as np

BASE = Path(__file__).resolve().parents[2] / "route-marker" / "decoder.py"
BASE_SHA = "09cebedf91dbedc9a9322a534d05780ee0df6d9582236a7d82b48753f15d2d1e"
if sha256(BASE.read_bytes()).hexdigest() != BASE_SHA:
    raise RuntimeError("Unexpected base speech decoder")
base = runpy.run_path(str(BASE))
MAX_BYTES = base["MAX_BYTES"]


def speech_window(pcm):
    if len(pcm) % 2 or not 3200 <= len(pcm) <= MAX_BYTES:
        raise ValueError("Invalid speech clip")
    samples = np.frombuffer(pcm, dtype="<i2")
    envelope = np.abs(samples.astype("float32"))
    peak = float(envelope.max())
    if not peak:
        raise ValueError("Invalid speech clip")
    # Same -40 dB activity definition as the base decoder. Retain every
    # above-threshold sample, every internal pause, and 5 ms before onset.
    active = np.flatnonzero(envelope > peak * 0.01)
    if active[0] < 1600:
        return pcm
    start = int(active[0]) - 80
    # Leave a 220 ms trailing margin. Never expand the clip or synthesize audio.
    end = min(len(samples), int(active[-1]) + 1 + 3520)
    if end - start < 1600:
        return pcm
    return pcm[2 * start : 2 * end]


class Decoder(base["Decoder"]):
    def decode(self, pcm):
        return super().decode(speech_window(pcm))


if __name__ == "__main__":
    if len(sys.argv) != 1:
        raise SystemExit("Send one raw clip on stdin.")
    print(Decoder().decode(sys.stdin.buffer.read(MAX_BYTES + 1)))
