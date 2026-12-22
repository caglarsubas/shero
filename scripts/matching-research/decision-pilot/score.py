# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = [
#   "laya==0.3.10", "torch==2.10.0", "transformers==5.2.0",
#   "tokenizers==0.22.2", "safetensors==0.8.0", "numpy==2.5.5",
#   "huggingface-hub==1.33.0",
# ]
# ///
"""Score six fictional categories with the English Laya checkpoint.

Run `uv run --offline --no-project score.py [snapshot_dir]` with cached
dependencies and the pinned local model. JSON goes to stdout. This script
never reads outcomes, prior estimates, member records, or benchmark results.
"""

import hashlib
import json
import os
import platform
import shutil
import sys
from importlib.metadata import version
from pathlib import Path
from tempfile import TemporaryDirectory

MODEL = "convaiinnovations/laya"
REVISION = "1c5edc17a7acd8701df6fc341c0d179f1c62c982"
FILES = {
    "model.safetensors": "891102d372688fc2a094dac56a384bc537b87c63f21f9f3dac0be2b7cbc8d86c",
    "rl_agent_config.json": "ae287b56bbcf5f8c4f4541ae9dfd00c914c4c48b940b8398c3058af37ba92bbd",
    "encoder/config.json": "bf3ab80598fdccf414855a2ce80f22859e4492d06ca8a62ddd1cfb63972f8979",
    "tokenizer/tokenizer.json": "6c8aaa9a542084f2457eab775d4eeb51f92a70c0fd9de28d5edb0ddec3c08d30",
    "tokenizer/tokenizer_config.json": "50044de60daaa73df97d262e15a40d4faf0160e7d742df64b377877a1320dd12",
}
STATE = (
    "Two people have been offered a meeting this week. "
    "Number of people with only one available time window: {oneWindow}. "
    "Do they share a scheduling group? {sharedGroup}."
)
QUESTIONS = {
    "A": "Will at least one of the two people cancel this meeting?",
    "B": "Will this meeting be cancelled by one or both people?",
}
BINS = [
    {"oneWindow": count, "sharedGroup": group}
    for count in range(3)
    for group in ("No", "Yes")
]


def stage(snapshot, directory):
    # Isolate the tokenizer config, which some versions of Laya can rewrite.
    # Never import Python from a model repository or load pickle weights.
    for name, expected in FILES.items():
        source = (snapshot / name).resolve(strict=True)
        with source.open("rb") as f:
            if hashlib.file_digest(f, "sha256").hexdigest() != expected:
                raise ValueError(f"Unexpected checkpoint file {name}")
        target = directory / name
        target.parent.mkdir(exist_ok=True)
        if name == "model.safetensors":
            target.symlink_to(source)
        else:
            shutil.copyfile(source, target)


def run(snapshot):
    os.environ.update(
        HF_HUB_OFFLINE="1",
        HF_HUB_DISABLE_TELEMETRY="1",
        HF_HUB_DISABLE_IMPLICIT_TOKEN="1",
        TOKENIZERS_PARALLELISM="false",
    )
    import laya
    import torch

    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    prompts = []
    with TemporaryDirectory() as root:
        stage(snapshot, Path(root))
        agent = laya.Agent(root, device="cpu")
        temperature = agent.temperature_by_options["noul:2"]
        for key, question in QUESTIONS.items():
            query = {"cancel": {"type": "noul", "instructions": question}}

            def score(row):
                output = agent.predict(STATE.format(**row), query)
                p = output["answers"]["cancel"]["noul"]
                if not 0 <= p <= 1:
                    raise ValueError("Invalid model output")
                return p

            scores = [score(row) for row in BINS]
            if [score(row) for row in reversed(BINS)] != scores[::-1]:
                raise ValueError("Scoring changed on replay in reverse order")
            prompts.append(
                {"id": key, "state": STATE, "question": question, "scores": scores}
            )
    packages = (
        "laya", "torch", "transformers", "tokenizers", "safetensors",
        "numpy", "huggingface-hub",
    )
    return {
        "synthetic": True,
        "model": MODEL,
        "revision": REVISION,
        "sha256": FILES,
        "runtime": {
            "python": platform.python_version(),
            "system": platform.system(),
            "machine": platform.machine(),
            "packages": {name: version(name) for name in packages},
        },
        "method": {
            "api": "laya.Agent.predict",
            "type": "noul",
            "field": "answers.cancel.noul",
            "target": "At least one member cancels the offered meeting",
            "temperature": temperature,
            "device": "cpu",
            "dtype": "float32",
            "threads": 1,
            "batchSize": 1,
            "apiDecimals": 4,
            "reverseReplayIdentical": True,
        },
        "bins": BINS,
        "prompts": prompts,
    }


if __name__ == "__main__":
    cache = Path.home() / ".cache/huggingface/hub"
    default = cache / ("models--" + MODEL.replace("/", "--")) / "snapshots" / REVISION
    snapshot = Path(sys.argv[1]) if len(sys.argv) > 1 else default
    print(json.dumps(run(snapshot), indent=2, allow_nan=False))
