"""Synthetic acoustic controls. No model, microphone, reference phrases or network."""
from pathlib import Path
from unittest import TestCase, main
from unittest.mock import patch
import runpy

import numpy as np

module = runpy.run_path(str(Path(__file__).with_name("speech-input.py")))
condition = module["condition"]
decoder = module["Decoder"]


def pcm(x):
    return np.rint(x).clip(-32768,32767).astype("<i2").tobytes()


def noisy_line():
    rng = np.random.default_rng(42)
    x = rng.normal(0, 30, 41003)
    t = np.arange(8000) / 16000
    for onset in (8000, 24000):
        x[onset:onset+len(t)] += 9000 * np.sin(2 * np.pi * 251 * t)
    return pcm(x)


class SignalChecks(TestCase):
    def test_bounds_and_short_audio(self):
        for b in [b"", bytes(3198), bytes(3201), bytes(module["MAX_BYTES"] + 2)]:
            self.assertRaises(ValueError, condition, b)
        for b in [bytes(3200), bytes(32000), noisy_line()[16000:27000]]:
            self.assertEqual(condition(b), b)

    def test_clean_or_unstable_edges_are_unchanged(self):
        noisy = noisy_line()
        for b in [bytes(8000) + noisy + bytes(8000), noisy[16000:],
                  noisy[:-2] + b"\xff\x7f", noisy[:730] + b"\xff\x7f" + noisy[732:]]:
            self.assertEqual(condition(b), b)

    def test_all_partial_hops_check_the_final_sample(self):
        # 160 samples per level estimate. Move one peak through each
        # possible length of the trailing incomplete window.
        line = noisy_line()[:2 * 160 * 250]
        for size in range(1, 160):
            steady = line + line[:size * 2]
            spike = steady[:-2] + b"\xff\x7f"
            with self.subTest(tail=size):
                self.assertTrue(condition(steady) != steady)
                self.assertTrue(condition(spike) == spike)

    def test_stationary_noise_drops_without_shifting_speech_or_gaps(self):
        clip = noisy_line()
        x, y = (np.frombuffer(b, dtype="<i2").astype(float) for b in (clip, condition(clip)))
        self.assertEqual(len(x), len(y))
        for start in (0, 18000, 35000):
            self.assertLess(y[start:start+4000].std(), 0.65*x[start:start+4000].std())
        for start in (8000,24000):
            self.assertGreater(np.corrcoef(x[start:start+8000], y[start:start+8000])[0,1], 0.999)
        self.assertLessEqual(np.max(np.abs(y)), 32767)

    def test_one_pass_unedited_and_count_only(self):
        engine = object.__new__(decoder)
        result = "Is my jog invisible?"
        with patch.object(module["original"]["Decoder"], "decode", return_value=result) as transcribe:
            for i, b in enumerate([noisy_line(), bytes(9600)+noisy_line()], 1):
                self.assertEqual(engine.decode(b), result)
                transcribe.assert_called_with(condition(b))
                self.assertEqual(transcribe.call_count, i)
            self.assertEqual(vars(engine), {"total": 2, "adjusted": 1})


if __name__ == "__main__":
    main()
