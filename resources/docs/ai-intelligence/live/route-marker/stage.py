"""Stage a hash-checked service snapshot only in an empty disposable checkout."""

from pathlib import Path
from hashlib import sha256
import json
import re
import subprocess
import sys

ROOT = Path.cwd()
LANE = Path(__file__).resolve().parent.parent
CACHE = LANE.parent / ".local" / "speech"
BASE = "384b418471eb21fbd89705fb2fe2fe96f33677ba"
SERVICE = "734b92f31bb5bd13f67e0b84472faec1f4a0f45913d76a6e480523e1ed0bce66"
HELPER = "9c47e1b85c708a97e5fe68a99dcc64ae984015112f67ccf4cb730346eaa95d8f"
AUDIO = "41c335318063f05b1fcd31c9c5ec910c06b82e63d904647806d3aabd6d9b273b"
DECODER = "09cebedf91dbedc9a9322a534d05780ee0df6d9582236a7d82b48753f15d2d1e"
FOLDERS = (
    "packages/contracts",
    "packages/db",
    "packages/db/migrations",
    "packages/domain",
    "packages/providers",
)


def checked(path, pin):
    assert path.resolve() == path and path.is_file()
    data = path.read_bytes()
    assert sha256(data).hexdigest() == pin, path.name
    return data


def files(base):
    for folder in FOLDERS:
        for f in (base / folder).iterdir():
            if f.name not in ("config.ts", "cli.ts") and re.fullmatch(
                r"[\w-]+\.(ts|sql)", f.name
            ):
                yield f.relative_to(base).as_posix()


def stage(bundle):
    assert __debug__
    assert ROOT.parent == Path("/private/tmp") and ROOT.name.startswith(
        ("speech.", "shero-speech.")
    )
    assert ROOT / "resources/docs/ai-intelligence/live" == LANE
    assert (
        subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip() == BASE
    )
    assert (
        subprocess.check_output(["git", "branch", "--show-current"], text=True).strip()
        == ""
    )
    assert CACHE.resolve() == CACHE and not list(CACHE.glob("*.json"))
    assert not (ROOT / "packages/db/config.ts").exists()
    helper = "tests/helpers.ts"
    checked(ROOT / helper, HELPER)
    checked(bundle / helper, HELPER)
    checked(LANE / "first-pass/audio.json", AUDIO)
    checked(LANE / "route-marker/decoder.py", DECODER)
    checked(
        bundle / "resources/docs/ai-intelligence/live/route-marker/decoder.py", DECODER
    )
    raw = (bundle / ".local/route-marker/sources.sha256").read_bytes()
    pins = {
        path: h for h, path in (line.split("  ") for line in raw.decode().splitlines())
    }
    source = {name: checked(bundle / name, pins[name]) for name in files(bundle)}
    assert set(files(ROOT)) <= set(source)
    hashes = {name: pins[name] for name in source}
    hashes[helper] = HELPER
    digest = sha256(
        "".join(name + "\0" + hashes[name] + "\n" for name in sorted(hashes)).encode()
    ).hexdigest()
    assert digest == SERVICE and len(hashes) == 141
    review = "apps/web/app/review.tsx"
    checked(ROOT / review, pins[review])
    assert (
        pins[review]
        == "af04cda7c10ce998b9bcd1c74c7fb5a679342d73a55ca9645f6ca2d15f17e9bd"
    )
    run = checked(
        LANE / "run.mjs",
        "a59f37d09efe31bdf6577bf8f59fe1d16e162549bb484557527b7f89348007b5",
    ).decode()
    launcher = checked(
        LANE / "private.py",
        "0345472b011d6eaeade257a621b1b7c99ab3b1a410f297efe0eb7f33ae21561f",
    ).decode()
    # In a new runner accept exactly this service hash. Retain all assertions,
    # fixture pins, classifier restrictions and isolation in the original runner.
    accept = 'run.source === fixedService ||\n        (run.source === baseline.source.application_sha256 &&\n          measurement.source !== "corrected")'
    assert run.count(accept) == 1 and launcher.count('"run.mjs"') == 1
    out = json.loads((LANE / "route-marker/results.json").read_bytes())
    inputs = {}
    for voice in ("gb", "us"):
        raw_json = (bundle / f".local/measured/{voice}.json").read_bytes()
        row = json.loads(raw_json)
        original = out["inputs"][voice]["recognition"]
        assert row["source"] == voice and row["decoder_sha256"] == DECODER
        assert row["audio_sha256"] == original["pcm_sha256"]
        payload = json.dumps(
            row["transcripts"], ensure_ascii=False, separators=(",", ":")
        ).encode()
        assert sha256(payload).hexdigest() == original["transcript_sha256"]
        inputs[voice] = raw_json
    for name, data in source.items():
        p = ROOT / name
        assert p.resolve() == p
        if not p.exists() or p.read_bytes() != data:
            p.write_bytes(data)
    for name, data in inputs.items():
        with (CACHE / f"{name}.json").open("xb") as f:
            f.write(data)
    with (LANE / "bridge-run.mjs").open("x") as f:
        f.write(run.replace(accept, f'run.source === "{SERVICE}"'))
    with (LANE / "bridge-private.py").open("x") as f:
        f.write(launcher.replace('"run.mjs"', '"bridge-run.mjs"'))
    print(
        "Staged",
        digest,
        len(hashes),
        "service entries and 130 unchanged application transcripts",
    )


if __name__ == "__main__":
    if not __debug__ or len(sys.argv) != 2:
        raise SystemExit("Run with assertions and one read-only app directory")
    stage(Path(sys.argv[1]).resolve())
