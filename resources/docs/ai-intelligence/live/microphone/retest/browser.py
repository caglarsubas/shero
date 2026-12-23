"""Run the Web Audio stub and real local resolver on an isolated, verified build copy."""

import argparse
import json
import os
from pathlib import Path
import secrets
import shutil
import socket
import subprocess
import sys
import tempfile

sys.path.insert(0, str(Path(__file__).resolve().parent))
from snapshot import (
    BUILD,
    BUILD_ID,
    MANIFEST,
    PIN,
    HERE,
    check,
    compiled,
    service,
    file_hash,
)  # noqa: E402


def port():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def copy_runner(source, app):
    from panels import CHECKPOINT_RUNNER, inputs

    root = inputs(source)
    runner = root / "runner.sha256"
    assert file_hash(runner) == CHECKPOINT_RUNNER
    pins = dict(line.split("  ")[::-1] for line in runner.read_text().splitlines())
    for path in (
        "tests/fold/microphone.ts",
        "resources/docs/ai-intelligence/live/microphone/compare.py",
        "resources/docs/ai-intelligence/live/microphone/prompts.json",
    ):
        dest = app / path
        assert dest.resolve() == dest and not dest.exists()
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(source / path, dest)
        assert file_hash(dest) == pins[path]
    return CHECKPOINT_RUNNER


def run(app, out, durability=None):
    assert app.is_relative_to("/private/tmp") and not out.exists()
    pins = check(app)
    compiled(app)
    assert (app / BUILD_ID).read_text().strip() == BUILD
    assert all(
        (app / name).stat().st_mtime_ns <= (app / BUILD_ID).stat().st_mtime_ns
        for name in pins
        if name.startswith(("packages/", "apps/web/app/"))
    )
    code = app / "ai34.mjs"
    runner = copy_runner(durability, app) if durability else None
    shutil.copyfile(HERE / ("durability.mjs" if durability else "browser.mjs"), code)
    shutil.copyfile(HERE.parent / "prompts.json", app / "ai34-prompts.json")
    bin = next(
        p
        for d in (
            "/opt/homebrew/opt/postgresql@16/bin",
            "/usr/local/opt/postgresql@16/bin",
        )
        if ((p := Path(d)) / "initdb").exists()
    )
    with tempfile.TemporaryDirectory(dir="/private/tmp", prefix="ai34-") as temp:
        d = Path(temp)
        env = {
            "HOME": temp,
            "TMPDIR": temp,
            "PATH": os.environ["PATH"],
            "LC_ALL": "C",
            "TZ": "UTC",
        }
        db = d / "postgres"
        pw = secrets.token_hex(24)
        pwfile = d / "temporary"
        pwfile.write_text(pw + "\n")
        db_port = port()

        def call(tool, *args):
            subprocess.run(
                [bin / tool, *args],
                check=True,
                env=env,
                cwd=d,
                stdout=subprocess.DEVNULL,
                timeout=30,
            )

        call(
            "initdb",
            "-D",
            db,
            "-U",
            "fixture",
            "-E",
            "UTF8",
            "--locale=C",
            "--auth-host=scram-sha-256",
            "--auth-local=trust",
            "--pwfile",
            pwfile,
        )
        pwfile.unlink()
        call(
            "pg_ctl",
            "-D",
            db,
            "-l",
            d / "internal.log",
            "-o",
            f"-h 127.0.0.1 -F -p {db_port} -k {temp}",
            "-w",
            "start",
        )
        try:
            evaluation = d / "counts"
            evaluation.mkdir()
            env.update(
                PLAYWRIGHT_BROWSERS_PATH=str(
                    Path.home() / "Library/Caches/ms-playwright"
                ),
                SHERO_RUNTIME="test",
                SHERO_TEST_SLOT="ai34",
                SHERO_BROWSER_HARNESS="1",
                SHERO_MICROPHONE="1",
                SHERO_PROVIDER="fake",
                SHERO_ASK_ENGINE="0",
                SHERO_DATABASE_URL=f"postgresql://fixture:{pw}@127.0.0.1:{db_port}/shero_dev",
                SHERO_EVALUATION_DIRECTORY=str(evaluation),
                NEXT_TELEMETRY_DISABLED="1",
                TSX_DISABLE_CACHE="1",
            )
            result = d / "checks.json"
            subprocess.run(
                ["node", "--import", "tsx", code, str(port()), str(db_port), result],
                cwd=app,
                env=env,
                check=True,
                timeout=240,
            )
            assert not any(evaluation.iterdir())
            rows = json.loads(result.read_bytes())
            assert (app / BUILD_ID).read_text().strip() == BUILD and check(app) == pins
            compiled(app)
            record = dict(
                build=BUILD,
                manifest=PIN,
                manifest_name=str(MANIFEST),
                service_sha256=service(pins)[1],
                **rows,
            )
            if runner:
                record["runner"] = runner
        finally:
            call("pg_ctl", "-D", db, "-m", "fast", "-w", "stop")
    with out.open("x") as f:
        f.write(json.dumps(record, indent=2) + "\n")


if __name__ == "__main__":
    if not __debug__:
        raise SystemExit("Assertions required")
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("app", type=Path)
    parser.add_argument("out", type=Path)
    parser.add_argument(
        "--durability", type=Path, help="Original verified runner source"
    )
    args = parser.parse_args()
    run(
        args.app.resolve(),
        args.out,
        args.durability.resolve() if args.durability else None,
    )
