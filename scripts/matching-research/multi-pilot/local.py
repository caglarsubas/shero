"""Offline Experiment 8 scoring. Run once per provider with Python 3.12.11.

Use the corresponding pinned dependencies in ../decision-pilot/score.py
(Laya) or ../decision-pilot/semif.py (SemIf). With those packages installed,
cached model snapshots and a pinned SemIf checkout, run in this folder:

    python -I local.py laya > laya.json
    python -I local.py semif --checkout /path/to/SemIf-OpenJev > semif.json

Pass --cases PATH to score other synthetic notes with the same questions.
The original runners supply the approved hashes and staging functions.
Only the questions and synthetic notes reach the models.
"""

import argparse
import hashlib
import importlib.util
import json
import os
import platform
import sys
from importlib.metadata import version
from pathlib import Path
from tempfile import TemporaryDirectory

HERE = Path(__file__).resolve().parent
DEFAULT_CASES = HERE / "cases.json"
TARGETS = {"readiness", "acceptance", "cancellation", "meeting"}
OPTIONS = [
    {"id": "no", "description": "No."},
    {"id": "yes", "description": "Yes."},
]


def manifest(raw):
    data = json.loads(raw)
    questions = json.loads(DEFAULT_CASES.read_bytes())["questions"]
    if (
        data.get("synthetic") is not True
        or set(questions) != TARGETS
        or data.get("questions") != questions
    ):
        raise ValueError("Expected the four original synthetic questions verbatim")
    rows, seen = [], set()
    for case in data["cases"]:
        key, state, targets = (case[k] for k in ("id", "state", "targets"))
        if (
            not isinstance(key, str)
            or not key
            or key in seen
            or not isinstance(state, str)
            or not state.strip()
            or not isinstance(targets, list)
            or not targets
            or len(set(targets)) != len(targets)
            or not set(targets) <= TARGETS
        ):
            raise ValueError("Invalid case")
        seen.add(key)
        for target in targets:
            question = data["questions"][target]
            if not isinstance(question, str) or not question.strip():
                raise ValueError("Invalid question")
            rows.append((key, target, state, question))
    if {row[1] for row in rows} != TARGETS:
        raise ValueError("Missing target")
    return rows


def previous(provider):
    filename = "score.py" if provider == "laya" else "semif.py"
    path = HERE.parent / "decision-pilot" / filename
    spec = importlib.util.spec_from_file_location("pilot", path)
    pilot = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(pilot)
    return pilot


def laya_agent(pilot, snapshot, root):
    import laya

    pilot.stage(snapshot, root)
    agent = laya.Agent(str(root), device="cpu")

    def score(key, target, state, question):
        query = {target: {"type": "noul", "instructions": question}}
        output = agent.predict(state, query)
        if output["usage"]["input_tokens"] >= agent.cfg["max_len"]:
            raise ValueError(f"Possible truncation of {key}/{target}")
        return output["answers"][target]["noul"]

    return score, {
        "api": "laya.Agent.predict",
        "type": "noul",
        "field": "P(true)",
        "temperature": agent.temperature_by_options["noul:2"],
        "apiDecimals": 4,
        "device": "cpu",
    }


def semif_agent(pilot, snapshot, root, checkout, device):
    pilot.stage(checkout, root, pilot.SCORER)
    pilot.stage(snapshot, root / "model", pilot.FILES)
    sys.path.insert(0, str(root / "src"))
    try:
        from semif_phase1 import core, direct
    finally:
        sys.path.pop(0)
    model, tok, meta = core.load_causal_model(
        str(root / "model"), pilot.REVISION, device=device, dtype="float32"
    )

    def score(key, target, state, question):
        # The pinned SemIf direct_messages renders only evidence, criterion
        # and options. The row ID is used for diagnostics and result routing.
        row = {
            "id": f"{key}/{target}",
            "state": state,
            "question": question,
            "options": OPTIONS,
        }
        result = direct.score(model, tok, row, meta)
        return result["probabilities"][result["option_ids"].index("yes")]

    return score, {
        "api": "semif_phase1.direct.score",
        "source": f"{pilot.SOURCE}/tree/{pilot.COMMIT}/src/semif_phase1",
        "promptVersion": direct.PROMPT_VERSION,
        "optionsAB": OPTIONS,
        "field": "P(yes) conditional on the two options",
        "temperature": 1,
        "thinking": False,
        "device": meta["device"],
    }


def run(args):
    sys.dont_write_bytecode = True
    os.environ.update(
        HF_HUB_OFFLINE="1",
        HF_HUB_DISABLE_TELEMETRY="1",
        HF_HUB_DISABLE_IMPLICIT_TOKEN="1",
        TOKENIZERS_PARALLELISM="false",
    )
    raw = args.cases.read_bytes()
    rows = manifest(raw)
    pilot = previous(args.provider)
    cache = Path.home() / ".cache/huggingface/hub"
    repo = "models--" + pilot.MODEL.replace("/", "--")
    snapshot = args.snapshot or cache / repo / "snapshots" / pilot.REVISION
    import torch

    laya = args.provider == "laya"
    torch.use_deterministic_algorithms(True)
    torch.set_num_threads(1 if laya else 6)
    scores = {}
    with TemporaryDirectory() as tmp:
        if laya:
            predict, method = laya_agent(pilot, snapshot, Path(tmp))
        else:
            predict, method = semif_agent(
                pilot, snapshot, Path(tmp), args.checkout, args.semif_device
            )
        for i, row in enumerate(rows, start=1):
            key, target = row[:2]
            p = predict(*row)
            if not 0 <= p <= 1:
                raise ValueError(f"Invalid score for {key}/{target}")
            scores.setdefault(key, {})[target] = p
            if i % 24 == 0:
                print(f"{args.provider} {i}/{len(rows)}", file=sys.stderr, flush=True)

    packages = [
        "torch",
        "transformers",
        "tokenizers",
        "safetensors",
        "numpy",
        "huggingface-hub",
    ]
    packages.extend(["laya"] if laya else ["accelerate", "jinja2"])
    return {
        "synthetic": True,
        "provider": args.provider,
        "model": pilot.MODEL,
        "revision": pilot.REVISION,
        "inputSha256": hashlib.sha256(raw).hexdigest(),
        "runtime": {
            "python": platform.python_version(),
            "system": platform.system(),
            "machine": platform.machine(),
            "packages": {name: version(name) for name in packages},
        },
        "method": {
            **method,
            "dtype": "float32",
            "threads": torch.get_num_threads(),
            "batchSize": 1,
        },
        "scores": scores,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("provider", choices=["laya", "semif"])
    parser.add_argument("--cases", type=Path, default=DEFAULT_CASES)
    parser.add_argument("--snapshot", type=Path)
    parser.add_argument("--checkout", type=Path)
    parser.add_argument("--semif-device", choices=["cpu", "mps"], default="mps")
    args = parser.parse_args()
    if args.provider == "semif" and not args.checkout:
        parser.error("--checkout is required for SemIf")
    print(json.dumps(run(args), indent=2, allow_nan=False))
