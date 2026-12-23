"""Start only the repository's disposable isolated local Ask engine."""

from hashlib import sha256
from pathlib import Path
import importlib.util
import os
import shutil
import sys

HERE = Path(__file__).resolve().parent
path = HERE.parents[3] / "scripts" / "ask_isolated.py"
assert sha256(path.read_bytes()).hexdigest() in {
    "a5823e26a38342c82fbda13fc739bed47265417fa9ac404b08d790498b795757",  # original
    "c376298635813e8e76ffbb13da66ff624394381b35cab05c040094994cda09e4",  # 02221ec
}
spec = importlib.util.spec_from_file_location("private_session", path)
engine = importlib.util.module_from_spec(spec)
spec.loader.exec_module(engine)
inputs = sys.argv[1:]
assert inputs and set(inputs) <= {"text", "us", "gb", "human", "corrected"}
# Do not import shared endpoint settings. The supervisor generates and then
# destroys its own temporary loopback identity. No settings go into results.
with engine.isolated() as (settings, children, home):
    environment = dict(
        PATH=os.environ["PATH"],
        HOME=str(home),
        TMPDIR=str(home),
        SHERO_PRIVATE_QUALITY="1",
        **settings,
    )
    print("Private engine ready.", flush=True)
    rc = engine.supervise(
        [shutil.which("node"), str(HERE / "run.mjs"), "--private", *inputs],
        environment,
        children,
    )
    if rc:
        raise SystemExit(rc)
assert not home.exists() and all(p.poll() is not None for p in children)
print("Private session stopped and temporary model copy removed.")
