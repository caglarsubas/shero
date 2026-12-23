"""Opt-in local microphone frontend. One anonymous 16 kHz mono s16le utterance."""

from hashlib import sha256
from pathlib import Path
import runpy
import sys

import numpy as np

ORIGINAL = Path(__file__).resolve().parents[1] / "resources/docs/ai-intelligence/live/microphone/retest/decoder.py"
PIN = "84a849f285811309a7ffc9951dffd458490cf91f83bccc4533d453cc8f826bfd"
if sha256(ORIGINAL.read_bytes()).hexdigest() != PIN:
    raise RuntimeError("Unexpected recognition source")
original = runpy.run_path(str(ORIGINAL))
MAX_BYTES = original["MAX_BYTES"]


def condition(pcm):
    """Attenuate steady sound only when both quiet edges agree.

    Use 20 ms windows at 50% overlap. No splicing, time stretching,
    high-pass cutoff or text-dependent signal processing.
    """
    if len(pcm) % 2 or not 3200 <= len(pcm) <= MAX_BYTES:
        raise ValueError("Invalid speech clip")
    x = np.frombuffer(pcm, dtype="<i2").astype(np.float64)
    if len(x) < 16000 or not x.any():
        return pcm

    hop = 160
    levels = np.mean(x[:len(x) // hop * hop].reshape(-1, hop) ** 2, axis=1)
    edges = np.r_[levels[:20], levels[-20:]]
    quiet = np.median(edges)
    speech = np.percentile(levels, 95)
    # The regular grid omits a possible partial hop. Check the last
    # full 10 ms anchored at the actual end before treating it as quiet.
    tail = np.mean(x[-hop:] ** 2)
    if (quiet < 4 or speech < 100 * quiet or tail > 4 * quiet or
            np.max(edges) > 4 * quiet or np.min(edges) < 0.25 * quiet):
        return pcm

    # Estimate noise per frequency band. A floor on the gain protects
    # unvoiced consonants even when a band is mostly background noise.
    xpad = np.pad(x, (hop, hop + (-len(x)) % hop))
    frames = np.lib.stride_tricks.sliding_window_view(xpad, 2 * hop)[::hop]
    window = np.sqrt(np.hanning(2 * hop + 1)[:-1])
    spectrum = np.fft.rfft(frames * window, axis=1)
    power = np.abs(spectrum) ** 2
    noise = np.mean(np.r_[power[1:19], power[-20:-2]], axis=0)
    gain = np.clip(1.0 - 1.5 * noise / np.maximum(power, 1e-8), 0.25, 1.0)
    restored = np.fft.irfft(spectrum * gain, axis=1) * window
    out = (restored[:-1, hop:] + restored[1:, :hop]).reshape(-1)[:len(x)]
    out *= min(1.0, 32767.0 / max(1.0, np.max(np.abs(out))))
    return np.rint(out).astype("<i2").tobytes()


class Decoder(original["Decoder"]):
    # Only whole-run counters. No waveform, transcript or speaker metadata.
    total = 0
    adjusted = 0

    def decode(self, pcm):
        waveform = condition(pcm)
        self.total += 1
        self.adjusted += int(waveform != pcm)
        return super().decode(waveform)


if __name__ == "__main__":
    if len(sys.argv) != 1:
        raise SystemExit("Send one raw clip on stdin.")
    print(Decoder().decode(sys.stdin.buffer.read(MAX_BYTES + 1)))
