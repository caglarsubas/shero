"""Pin the earlier replay to the exact service and identical synthetic recognition."""

from hashlib import sha256
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

sys.path.insert(0, str(Path(__file__).resolve().parent))
from snapshot import check, service, ROOT, HERE  # noqa: E402
from recognition import verify  # noqa: E402
from baseline import BASE, PROMPTS, checked  # noqa: E402

SERVICE = "57f1c9630596605b1b2d512d6309110898eeca34d47fdac02aab1fc8c099ce3e"
SUITE = Path("resources/docs/ai-intelligence")
LANE = SUITE / "live"
SPARSE = [
    "/.gitignore",
    "/package.json",
    "/tsconfig.json",
    "/scripts/ask_isolated.py",
    "/resources/docs/ai-intelligence/",
]


def stage(app):
    pins = check(app)
    names, key = service(pins)
    assert len(names) == 143 and key == SERVICE
    receipt = HERE / "recognition.json"
    verify(receipt)
    observed = json.loads(receipt.read_bytes())
    wd = Path(tempfile.mkdtemp(prefix="asr.", dir="/private/tmp"))

    def git(*args, data=None):
        subprocess.run(["git", *args], check=True, cwd=wd, input=data, text=True)

    git("clone", "--quiet", "--local", "--shared", "--no-checkout", "--", ROOT, ".")
    git("sparse-checkout", "set", "--no-cone", "--stdin", data="\n".join(SPARSE) + "\n")
    git("checkout", "--quiet", "--detach", BASE)
    assert not (wd / "packages").exists()
    (wd / "node_modules").symlink_to(ROOT / "node_modules", target_is_directory=True)
    for path, pin in dict(
        names, **{"apps/web/app/review.tsx": pins["apps/web/app/review.tsx"]}
    ).items():
        target = wd / path
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(app / path, target)
        checked(target, pin)
    scratch = wd / SUITE / ".local/speech"
    scratch.mkdir(parents=True)
    original = json.loads(
        checked(
            wd / LANE / "route-marker/results.json",
            "aed8cc1f6bf4519a9b65987dd7dd4a1e594f4513bd0718944edc166dd4412f27",
        )
    )
    for v in ("gb", "us"):
        rec = original["inputs"][v]["recognition"]
        turns = {**PROMPTS, **rec["raw_differences"]}
        raw = json.dumps(turns, ensure_ascii=False, separators=(",", ":")).encode()
        assert (
            len(turns) == 65
            and sha256(raw).hexdigest()
            == observed["direct"][v]["transcript_sha256"]
            == rec["transcript_sha256"]
        )
        with (scratch / (v + ".json")).open("x") as fp:
            json.dump({"transcripts": turns}, fp)
    # The only change to the frozen harness in this private copy is its service pin.
    script = wd / LANE / "run.mjs"
    runner = checked(
        script, "a59f37d09efe31bdf6577bf8f59fe1d16e162549bb484557527b7f89348007b5"
    ).decode()
    allow = 'run.source === fixedService ||\n        (run.source === baseline.source.application_sha256 &&\n          measurement.source !== "corrected")'
    assert runner.count(allow) == 1
    script.write_text(runner.replace(allow, f'run.source === "{SERVICE}"'))
    print(wd)


if __name__ == "__main__":
    if not __debug__:
        raise SystemExit("Assertions required")
    stage(Path(sys.argv[1]).resolve())
