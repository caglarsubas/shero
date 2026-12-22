# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = [
#   "torch==2.15.0", "torchvision==0.29.2", "transformers==5.17.0",
#   "tokenizers==0.23.3", "safetensors==0.8.0", "numpy==2.5.5",
#   "pillow==12.3.0", "huggingface-hub==1.31.0", "jinja2==3.1.6",
# ]
# ///
"""Score fictional cases with the published Perplexity Decider Flash reference path.

With the pinned snapshot and wheels cached, run from this directory.

    uv run --offline --no-project --python 3.12.11 alternative.py > alternative.json

Pass --cases PATH to score other synthetic notes with the same questions.
Use --device mps to check numerical agreement on Apple Silicon. The saved
scores use CPU and the provider's separate-question reference implementation.

Only the four reviewed text-inference modules can be imported from the
checkpoint. No custom Transformers model, Locate adapter or CUDA path runs.
"""

import argparse
import hashlib
import json
import os
import platform
import runpy
import sys
from importlib.metadata import version
from pathlib import Path
from tempfile import TemporaryDirectory

HERE = Path(__file__).resolve().parent
MODEL = "perplexity-ai/pplx-decider-flash-v1.3"
REVISION = "3df8d577c17facbdc995536bfb65785f1582a1e6"
SOURCE = f"https://huggingface.co/{MODEL}/tree/{REVISION}"
RELEASE = "8ca735506ab590ba73b86abc1dff5a8b3d3a9d39d48e3c8e4872dbfd7ec290b0"
# The release manifest differs from the tokenizer at this revision. Use its
# exact Git LFS oid from /raw/<revision>/tokenizer.json, checked separately.
TOKENIZER = "a5cd9732badce41de57e6efce8302930ded1c1188c5f81feb2bd6c24c4a1941f"
FILES = (
    "config.json",
    "decision_config.json",
    "joint_config.json",
    "processor_config.json",
    "chat_template.jinja",
    "tokenizer_config.json",
    "tokenizer.json",
    "model.safetensors.index.json",
    "readout.safetensors",
    "model-00001-of-00002.safetensors",
    "model-00002-of-00002.safetensors",
    "source/src/pplx_decider/__init__.py",
    "source/src/pplx_decider/types.py",
    "source/src/pplx_decider/protocol.py",
    "source/src/pplx_decider/model.py",
)
PACKAGES = (
    "torch",
    "torchvision",
    "transformers",
    "tokenizers",
    "safetensors",
    "numpy",
    "pillow",
    "huggingface-hub",
    "jinja2",
)
BATCH = 6


def stage(snapshot, root):
    raw = (snapshot / "release-manifest.json").read_bytes()
    if hashlib.sha256(raw).hexdigest() != RELEASE:
        raise ValueError("Unexpected Decider release")
    records = json.loads(raw)["files"]
    for name in FILES:
        expected = TOKENIZER if name == "tokenizer.json" else records[name]["sha256"]
        src = (snapshot / name).resolve(strict=True)
        dst = root / name
        dst.parent.mkdir(parents=True, exist_ok=True)
        if name.endswith(".safetensors"):
            dst.symlink_to(src)
        else:
            dst.write_bytes(src.read_bytes())
        with dst.open("rb") as f:
            if hashlib.file_digest(f, "sha256").hexdigest() != expected:
                raise ValueError(f"Unexpected file {name}")


def run(snapshot, device, cases=HERE / "cases.json"):
    sys.dont_write_bytecode = True
    os.environ.update(
        HF_HUB_OFFLINE="1",
        HF_HUB_DISABLE_TELEMETRY="1",
        HF_HUB_DISABLE_IMPLICIT_TOKEN="1",
        TOKENIZERS_PARALLELISM="false",
        HF_HUB_DISABLE_PROGRESS_BARS="1",
    )
    raw = cases.read_bytes()
    rows = runpy.run_path(str(HERE / "local.py"))["manifest"](raw)
    import torch

    torch.use_deterministic_algorithms(True)
    scores = {}
    with TemporaryDirectory() as tmp:
        root = Path(tmp)
        stage(snapshot, root)
        sys.path.insert(0, str(root / "source/src"))
        try:
            from pplx_decider import Decider, __version__ as api_version
        finally:
            sys.path.pop(0)
        agent = Decider.from_pretrained(
            root,
            device=device,
            cpu_threads=4,
            mode="separate",
            fast=False,
            locate=False,
        )
        print("Verified and loaded Decider Flash", file=sys.stderr, flush=True)
        for offset in range(0, len(rows), BATCH):
            batch = rows[offset : offset + BATCH]
            requests = [
                {
                    "state": state,
                    "questions": {target: {"type": "noul", "instructions": question}},
                }
                for _, target, state, question in batch
            ]
            results = agent.decide(requests)
            for row, result in zip(batch, results, strict=True):
                key, target = row[:2]
                p = result["answers"][target]["noul"]
                if not 0 <= p <= 1 or result["usage"]["sequences"] != 1:
                    raise ValueError(f"Unexpected result for {key}/{target}")
                scores.setdefault(key, {})[target] = p
            print(
                f"decider {offset + len(batch)}/{len(rows)}",
                file=sys.stderr,
                flush=True,
            )
    return {
        "synthetic": True,
        "provider": "decider",
        "model": MODEL,
        "revision": REVISION,
        "inputSha256": hashlib.sha256(raw).hexdigest(),
        "runtime": {
            "python": platform.python_version(),
            "system": platform.system(),
            "machine": platform.machine(),
            "packages": {name: version(name) for name in PACKAGES},
        },
        "method": {
            "api": "pplx_decider.Decider.decide",
            "version": api_version,
            "source": SOURCE,
            "releaseManifestSha256": RELEASE,
            "tokenizerLfsSha256": TOKENIZER,
            "type": "noul",
            "field": "P(true)",
            "mode": agent.mode,
            "temperature": agent.temperature,
            "device": str(agent.device),
            "dtype": str(agent.readout.weight.dtype).removeprefix("torch."),
            "threads": torch.get_num_threads(),
            "batchSize": BATCH,
        },
        "scores": scores,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    cache = Path.home() / ".cache/huggingface/hub"
    repo = "models--" + MODEL.replace("/", "--")
    parser.add_argument(
        "--snapshot", type=Path, default=cache / repo / "snapshots" / REVISION
    )
    parser.add_argument("--device", choices=["cpu", "mps"], default="cpu")
    parser.add_argument("--cases", type=Path, default=HERE / "cases.json")
    args = parser.parse_args()
    print(
        json.dumps(
            run(args.snapshot, args.device, args.cases), indent=2, allow_nan=False
        )
    )
