# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = [
#   "torch==2.10.0", "transformers==5.17.0", "accelerate==1.16.0",
#   "tokenizers==0.23.3", "safetensors==0.8.0", "numpy==2.5.5",
#   "huggingface-hub==1.33.0", "jinja2==3.1.6",
# ]
# ///
"""Run the upstream SemIf scorer on the six fictional Laya states.

Provide the pinned SemIf checkout and cached English-language model inputs.
Run `uv run --offline --no-project semif.py /path/to/SemIf-OpenJev [snapshot]`.
Only three reviewed files are needed from the checkout, all listed below.
No model code, Shero records, labels or fitted probabilities are loaded.
"""

import argparse
import hashlib
import json
import os
import platform
import sys
from importlib.metadata import version
from pathlib import Path
from tempfile import TemporaryDirectory

MODEL = "Qwen/Qwen3.5-4B"
REVISION = "851bf6e806efd8d0a36b00ddf55e13ccb7b8cd0a"
SOURCE = "https://github.com/TheoLeeCJ/SemIf-OpenJev"
COMMIT = "23cf1f39fc9534fe81437200959b6dfc7106e45a"
SCORER = {
    "src/semif_phase1/__init__.py": "5f6ed0e26bfb415745ca3a53a79130e65d1e9a98247b2d594137f7d80479c5f8",
    "src/semif_phase1/core.py": "2ed5702373242f62928dbe5339fa8b3eebe716cea94816519b6c1baa27e56da5",
    "src/semif_phase1/direct.py": "e42b91281b6fa16de3cabaf98b452dc026c0ee77869e5c1b10f44b962f3222cc",
}
FILES = {
    "config.json": "ddc63e1c717afa86c865bb5e01313d89d72bb53b97ad4a8a03ba8510c0621670",
    "model.safetensors.index.json": "cf3f798ee02ba45f9622aa8892a47369ab667d0afbf154ee7c2212de42e6302d",
    "model.safetensors-00001-of-00002.safetensors": "26a93f066e1916adb13453dae5a0c707c0fbc71299ed98779571a907b8e74c61",
    "model.safetensors-00002-of-00002.safetensors": "cb544bd9bfae93dc59b0f22b292f5933573854a7f9b97835c67060d7d910e188",
    "chat_template.jinja": "a4aee8afcf2e0711942cf848899be66016f8d14a889ff9ede07bca099c28f715",
    "tokenizer.json": "5f9e4d4901a92b997e463c1f46055088b6cca5ca61a6522d1b9f64c4bb81cb42",
    "tokenizer_config.json": "316230d6a809701f4db5ea8f8fc862bc3a6f3229c937c174e674ff3ca0a64ac8",
    "vocab.json": "ce99b4cb2983d118806ce0a8b777a35b093e2000a503ebde25853284c9dfa003",
    "merges.txt": "a9d356d7bdf1ef4949e3e748e95b8e10ad9d4e2e838eddc38a0a7b6b94d1db8d",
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
OPTIONS = [
    {"id": "no", "description": "No. Neither person cancels."},
    {"id": "yes", "description": "Yes. At least one person cancels."},
]


def stage(source, directory, files):
    # Isolate just the verified files from either source. No other modules
    # from the checkout or model repository are visible to either loader.
    for name, expected in files.items():
        path = (source / name).resolve(strict=True)
        with path.open("rb") as f:
            if hashlib.file_digest(f, "sha256").hexdigest() != expected:
                raise ValueError(f"Unexpected file {name}")
        target = directory / name
        target.parent.mkdir(parents=True, exist_ok=True)
        if name.endswith(".safetensors"):
            target.symlink_to(path)
        else:
            target.write_bytes(path.read_bytes())


def score_all(root):
    import torch
    from semif_phase1 import core, direct

    torch.set_num_threads(6)
    torch.use_deterministic_algorithms(True)
    model, tokenizer, metadata = core.load_causal_model(
        str(root / "model"), REVISION, device="cpu", dtype="float32"
    )

    def series(key, question, options):
        scores, logits, hashes = [], [], []
        for index, state in enumerate(BINS):
            row = {
                "id": f"{key}-{index}",
                "state": STATE.format(**state),
                "question": question,
                "options": options,
            }
            result = direct.score(model, tokenizer, row, metadata)
            yes = result["option_ids"].index("yes")
            scores.append(result["probabilities"][yes])
            logits.append(result["option_logits"])
            hashes.append(result["prompt_sha256"])
        return {"scores": scores, "logitsAB": logits, "promptSha256": hashes}

    prompts = []
    for key, question in QUESTIONS.items():
        prompts.append({
            "id": key,
            "state": STATE,
            "question": question,
            **series(key, question, OPTIONS),
        })
        print(f"Primary {key} {prompts[-1]['scores']}", file=sys.stderr, flush=True)
    for prompt in prompts:
        prompt["reversed"] = series(prompt["id"], prompt["question"], OPTIONS[::-1])

    packages = (
        "torch", "transformers", "accelerate", "tokenizers", "safetensors",
        "numpy", "huggingface-hub", "jinja2",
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
            "api": "semif_phase1.direct.score",
            "source": f"{SOURCE}/tree/{COMMIT}/src/semif_phase1",
            "sha256": SCORER,
            "promptVersion": direct.PROMPT_VERSION,
            "target": "At least one member cancels the offered meeting",
            "optionsAB": OPTIONS,
            "reversedOptionsAB": OPTIONS[::-1],
            "field": "Conditional softmax probability of option ID yes in each order",
            "temperature": 1,
            "thinking": False,
            "device": metadata["device"],
            "dtype": metadata["dtype"],
            "threads": torch.get_num_threads(),
            "batchSize": 1,
        },
        "bins": BINS,
        "prompts": prompts,
    }


def run(checkout, snapshot):
    os.environ.update(
        HF_HUB_OFFLINE="1",
        HF_HUB_DISABLE_TELEMETRY="1",
        HF_HUB_DISABLE_IMPLICIT_TOKEN="1",
        TOKENIZERS_PARALLELISM="false",
    )
    with TemporaryDirectory() as tmp:
        root = Path(tmp)
        stage(checkout, root, SCORER)
        stage(snapshot, root / "model", FILES)
        sys.path.insert(0, str(root / "src"))
        try:
            return score_all(root)
        finally:
            sys.path.pop(0)


if __name__ == "__main__":
    cache = Path.home() / ".cache/huggingface/hub"
    default = cache / ("models--" + MODEL.replace("/", "--")) / "snapshots" / REVISION
    parser = argparse.ArgumentParser()
    parser.add_argument("checkout", type=Path)
    parser.add_argument("snapshot", type=Path, nargs="?", default=default)
    args = parser.parse_args()
    print(json.dumps(run(args.checkout, args.snapshot), indent=2, allow_nan=False))
