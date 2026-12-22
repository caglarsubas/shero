"""Manage the per-login dashboard and its separate team tunnel on macOS."""
import argparse
import os
import plistlib
import shutil
import subprocess
import sys
import time
from pathlib import Path

from team import HOME

LABEL = "local.codex.shero.workbook"
HERE = Path(__file__).resolve().parent
DOMAIN = f"gui/{os.getuid()}"
AGENTS = Path.home() / "Library/LaunchAgents"


def control(*args, **kwargs):
    return subprocess.run(["/bin/launchctl", *args], **kwargs)


def unload(label, app):
    target = f"{DOMAIN}/{label}"
    running = control("print", target, capture_output=True, text=True)
    if not running.returncode:
        if str(HERE / app) not in running.stdout:
            raise SystemExit("A different program already uses this service label.")
        control("bootout", target, check=True)
        # bootout returns before the previous job has finished shutting down.
        # Bootstrapping the same label during that interval fails with EIO.
        deadline = time.monotonic() + 15
        while not control("print", target, capture_output=True).returncode:
            if time.monotonic() >= deadline:
                raise SystemExit(f"Timed out waiting for {label} to exit.")
            time.sleep(0.15)


def remove_share_plist(folder):
    label = LABEL + ".share"
    pl = folder / f"{label}.plist"
    if pl.exists():
        options = plistlib.loads(pl.read_bytes())
        if options.get("Label") != label or str(HERE / "share.py") not in options.get("ProgramArguments", []):
            raise SystemExit(f"Unexpected LaunchAgent at {pl}")
        pl.unlink()


def stop_share():
    unload(LABEL + ".share", "share.py")
    remove_share_plist(AGENTS)
    remove_share_plist(HOME)  # Legacy temporary sharing job.
    (HOME / "team-url.txt").unlink(missing_ok=True)


def start(shared):
    app = "share.py" if shared else "server.py"
    if not (HERE.parents[1] / ".local/workbook/main.js").exists():
        raise SystemExit("Run pnpm build:workbook first.")
    label = LABEL + (".share" if shared else "")
    AGENTS.mkdir(exist_ok=True, mode=0o700, parents=True)
    pl = AGENTS / f"{label}.plist"
    if pl.exists() and plistlib.loads(pl.read_bytes()).get("Label") != label:
        raise SystemExit(f"Unexpected LaunchAgent at {pl}")
    if shared:
        from share import settings
        if not shutil.which("cloudflared"):
            raise SystemExit("Install cloudflared to share this dashboard.")
        try:
            host, _, _ = settings(HOME)
        except (OSError, KeyError, ValueError) as exc:
            raise SystemExit("Check the named tunnel settings in scripts/workbook/README.md.") from exc
    node = Path(shutil.which("node") or "/usr/local/bin/node").resolve()
    options = {
        "Label": label, "RunAtLoad": True, "KeepAlive": True,
        "ProgramArguments": [sys.executable, "-B", str(HERE/app)],
        "EnvironmentVariables": {
            "HOME": str(Path.home()),
            "PATH": f"{node.parent}:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin",
        },
        "StandardOutPath": str(HOME / f"{app}.log"),
        "StandardErrorPath": str(HOME / f"{app}.error.log"),
        "Umask": 0o077,
        "ThrottleInterval": 10,
        "ProcessType": "Background",
    }
    tmp = pl.with_suffix(".tmp")
    tmp.write_bytes(plistlib.dumps(options))
    tmp.chmod(0o600)
    subprocess.run(["/usr/bin/plutil", "-lint", str(tmp)], check=True)
    unload(label, app)
    if shared:
        remove_share_plist(HOME)
    tmp.replace(pl)
    control("bootstrap", DOMAIN, str(pl), check=True)
    print(f"Team login agent installed for https://{host}/" if shared
          else "Login agent installed for http://localhost:3211/")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=("install","share","stop-share"))
    action = parser.parse_args().action
    os.umask(0o077)
    HOME.mkdir(exist_ok=True, mode=0o700, parents=True)
    if action == "stop-share":
        stop_share()
    else:
        start(action == "share")
