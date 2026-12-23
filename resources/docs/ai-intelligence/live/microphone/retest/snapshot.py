"""Verify app and service pins. Copy only the tested source and web build for local checks."""

from hashlib import sha256
from pathlib import Path
import json
import shutil
import sys

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[5]
MANIFEST = Path("resources/docs/validation/voice-microphone/app.sha256")
PIN = "3a880901a41125f47e17bd923663455c1da484e1eef4de0ff99b2f876c2072be"
BUILD = "-XGSbfKevlt-D3m-lOn6R"
EXTRA = {
    "tests/helpers.ts": "9c47e1b85c708a97e5fe68a99dcc64ae984015112f67ccf4cb730346eaa95d8f",
    "tests/services.ts": "189c98f99a234a8fa5ed6b8c8f6db87e71f5f2acc3d8948204f999759834ff5d",
    "tests/report-fixtures.ts": "361d039d8de6993557715932a99eae30fb367fac5df530f5e00f9e43e2bb9659",
    "tests/rich-fixture.ts": "12d728007dd8184b0f832bed67e1bbd33b19b01aca3cf8558816a2251a5ddaad",
    "pnpm-lock.yaml": "3fe76c379ec73d03eceb5335dead3b89b5a00d8c71551d0922ec796ae655cf09",
    "package.json": "7d61378528f9fddf25f3780f5b7802b8503e22e404e401f417e315e35ae8a2ab",
    "apps/web/package.json": "ea50f4828ab40be4e99483ad598892543203721ccec1360be32376903aa2ac30",
    "tsconfig.json": "65ecc9397a843938429c23224fb7b5811366656852d40218eb9430fcaa2971e5",
}
BUILD_ID = Path("apps/web/.next/BUILD_ID")
CHECKED_PACKAGE_FOLDERS = {
    "packages/db",
    "packages/db/migrations",
    "packages/contracts",
    "packages/providers",
    "packages/domain",
}


def file_hash(path):
    assert path.is_file() and path.resolve() == path
    return sha256(path.read_bytes()).hexdigest()


def service(pins):
    names = {
        k: v
        for k, v in pins.items()
        if Path(k).parent.as_posix() in CHECKED_PACKAGE_FOLDERS
        and Path(k).name not in {"cli.ts", "config.ts"}
        and Path(k).suffix in (".ts", ".sql")
    }
    names["tests/helpers.ts"] = EXTRA["tests/helpers.ts"]
    digest = sha256(
        "".join(k + "\0" + v + "\n" for k, v in sorted(names.items())).encode()
    ).hexdigest()
    return names, digest


def check(app):
    if not __debug__:
        raise RuntimeError("Assertions required")
    assert file_hash(app / MANIFEST) == PIN
    pins = {
        p: h
        for h, p in (s.split("  ") for s in (app / MANIFEST).read_text().splitlines())
    }
    assert len(pins) == 232
    for name, h in (pins | EXTRA).items():
        assert file_hash(app / name) == h, name
    return pins


def compiled(app):
    folder = (app / BUILD_ID).parent
    files = {
        str(file.relative_to(folder)): file_hash(file)
        for file in folder.rglob("*")
        if file.is_file()
        and file.relative_to(folder).parts[0]
        not in {"cache", "types", "diagnostics", "trace", "trace-build"}
        and not file.name.startswith(".env")
    }
    assert len(files) == 86
    payload = json.dumps(files, sort_keys=True, separators=(",", ":")).encode()
    assert (
        sha256(payload).hexdigest()
        == "f8190050797b7691de8d51016a95369d6dd7066a79c9e8a5a9ff8934e4de80b0"
    )
    return files


def snapshot(app, out):
    pins = check(app)
    assert (
        out.is_relative_to("/private/tmp") and out.resolve() == out and not out.exists()
    )
    assert (app / BUILD_ID).read_text().strip() == BUILD
    out.mkdir(mode=0o700)
    for path in [MANIFEST, *pins, *EXTRA]:
        (out / path).parent.mkdir(exist_ok=True, parents=True)
        shutil.copy2(app / path, out / path)
    shutil.copytree(
        (app / BUILD_ID).parent,
        (out / BUILD_ID).parent,
        ignore=shutil.ignore_patterns(
            "cache", "trace", "trace-build", "diagnostics", "types", ".env*"
        ),
    )
    for p in ["node_modules", "apps/web/node_modules"]:
        (out / p).symlink_to(ROOT / p, target_is_directory=True)
    assert (out / BUILD_ID).read_text().strip() == BUILD
    assert check(out) == pins and compiled(app) == compiled(out)


if __name__ == "__main__":
    app = Path(sys.argv[1]).resolve()
    if len(sys.argv) == 3:
        snapshot(app, Path(sys.argv[2]).absolute())
    pins = check(app)
    files, digest = service(pins)
    print(f"App {len(pins)} entries at {PIN}, service {len(files)} entries at {digest}")
