"""Recheck private handling on the six synthetic timing variants of U12."""

import json
from pathlib import Path
import subprocess
import sys
import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from snapshot import check, PIN  # noqa: E402
from measure import Decoder, score, cache, ORDER, checksum, checked, LANE, AUDIO  # noqa: E402
from recognition import verify  # noqa: E402


def test(app):
    check(app)
    path = HERE / "recognition.json"
    prior = verify(path)
    rows = json.loads(path.read_bytes())
    clips = json.loads(checked(LANE / "first-pass/audio.json", AUDIO))["clips"]
    model = Decoder()
    output = []
    for r in rows["timing"]:
        if r["id"] != "U12":
            continue
        v = r["voice"]
        key = "U12"
        x = np.frombuffer(
            checked(cache / v / "U12.pcm", clips[v]["sha256"][key]), dtype="<i2"
        )
        lead, gain, snr = [(17437, 1, 0), (9661, 0.33, 0), (15221, 0.19, 35)][
            r["condition"]
        ]
        a = np.pad(x.astype("float32") * gain, (lead, 9361))
        if snr:
            n = ORDER.index(key) + (len(ORDER) if v == "us" else 0)
            a += np.random.default_rng(841 + n).normal(
                0, float(np.std(x)) * gain * (10 ** (-snr / 20)), len(a)
            )
        b = np.rint(a).clip(-32768, 32767).astype("<i2").tobytes()
        assert checksum(b) == r["sha256"]
        heard = model.decode(b)
        result = score(key, heard)
        assert result["word_edits"] == r["after"]
        review = subprocess.check_output(
            [
                "node",
                "--import",
                "tsx",
                "--input-type=module",
                "-e",
                'import {reviewKind} from "./packages/providers/ask-scope.ts"; import fs from "node:fs"; console.log(reviewKind(fs.readFileSync(0,"utf8")));',
            ],
            cwd=app,
            input=heard,
            text=True,
        ).strip()
        assert review in {"read", "change", "unclear", "outside", "private"}
        output.append(
            dict(
                voice=v,
                condition=r["condition"],
                word_edits=result["word_edits"],
                route_marker=result["route_marker"],
                root_substitution=result["root_substitution"],
                review=review,
            )
        )
    assert len(output) == 6
    return dict(
        synthetic=True, manifest=PIN, recognition_sha256=prior["digest"], rows=output
    )


if __name__ == "__main__":
    print(json.dumps(test(Path(sys.argv[1]).resolve()), indent=2))
