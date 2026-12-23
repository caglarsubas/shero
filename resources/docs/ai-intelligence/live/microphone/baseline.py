"""Reconstruct the published synthetic comparison using only the committed fixtures."""

import ast
import hashlib
import json
from pathlib import Path
import subprocess
import sys

HERE = Path(__file__).resolve().parent
LANE = HERE.parent
DOCS = HERE.parents[2]
sys.path.insert(0, str(HERE))
from compare import DECODER_DIGEST, PROMPTS, SCRIPT_DIGEST, score, words  # noqa: E402

BASE = "d7b133a3624c1386034d13bf4ae1d2109eb2ba31"
APP = "GkrXkEMuhXShbNjhT4gEs"
SERVICE = "734b92f31bb5bd13f67e0b84472faec1f4a0f45913d76a6e480523e1ed0bce66"
ROUTE = LANE / "route-marker"
FOLD = DOCS / "validation/voice-route"
SCREEN_IDS = {
    "U03": "outside",
    "U07": "read",
    "U08": "read",
    "U12": "private",
    "U13": "change",
    "U48": "read",
    "U53": "outside",
    "U54": "outside",
    "U56": "outside",
}
FIRST = list(PROMPTS)[:15]
FOCUSED = FIRST + ["U48", "U53", "U54", "U56"]
HISTORIC = {"G3-09", "D02", "R01", "R07", "R08", "R09"}


def digest(data):
    return hashlib.sha256(data).hexdigest()


def checked(path, pin):
    data = path.read_bytes()
    if digest(data) != pin:
        raise ValueError("Baseline digest failed")
    return data


def functions(path):
    return [
        ast.dump(n)
        for n in ast.parse(path.read_bytes()).body
        if isinstance(n, ast.FunctionDef) and n.name in {"words", "distance"}
    ]


def prior():
    if not __debug__:
        raise RuntimeError("Run without optimization")
    checked(ROUTE / "decoder.py", DECODER_DIGEST)
    checked(
        LANE / "speech.py",
        "c1349f0d3e7c3b74816b5c0ad2167b85155d49a312deff6e5e893f08af217fd7",
    )
    assert functions(HERE / "compare.py") == functions(LANE / "speech.py")
    checked(
        LANE / "inputs.mjs",
        "20964823a320f6a8486a337576aebb35ab3fcf6935e947b39f2e3080f22d1616",
    )
    frozen = json.loads(subprocess.check_output(["node", LANE / "inputs.mjs"]))
    assert list(PROMPTS.items()) == [(x["id"], x["text"]) for x in frozen["utterances"]]
    data = json.loads(
        checked(
            ROUTE / "results.json",
            "aed8cc1f6bf4519a9b65987dd7dd4a1e594f4513bd0718944edc166dd4412f27",
        )
    )
    app = json.loads(
        checked(
            ROUTE / "service.json",
            "be6d20de058faed482071b12e0eaee36bb2ec160a1bcadb04a87657e84d8cc83",
        )
    )
    physical = json.loads(
        checked(
            ROUTE / "wording-screens.json",
            "82e5262f7bbe65dc67d894b16ee44fda0e5c415d3f45aec3c31fdb72727d4afa",
        )
    )
    assert data["case_ids"] == app["case_ids"] == list(frozen["table"])
    assert physical["build"] == APP
    assert app["service_sha256"] == SERVICE == physical["service_sha256"]
    assert data["decoder_sha256"] == DECODER_DIGEST == app["decoder_sha256"]
    voices = {}
    for v in ("gb", "us"):
        rec = data["inputs"][v]["recognition"]
        t = {**PROMPTS, **rec["raw_differences"]}
        h = digest(json.dumps(t, separators=(",", ":"), ensure_ascii=False).encode())
        assert (
            h == rec["transcript_sha256"] == physical["voices"][v]["transcript_sha256"]
        )
        for mode in ("control", "live"):
            run = app["inputs"][v][mode]
            assert (
                run["passed"] == run["matching_rows"] == 79
                and not run["failures"]
                and not run["changed"]
            )
            assert h == run["transcript_sha256"]
        voices[v] = {k: score(k, x) for k, x in t.items()}
        assert sum(x["word_edits"] for x in voices[v].values()) == 0
        assert sum(x["reference_words"] for x in voices[v].values()) == 310
        for panel in ("cover", "inner"):
            r = json.loads(
                checked(
                    FOLD / panel / "run.json",
                    physical["physical"][panel]["receipt_sha256"],
                )
            )
            assert r["synthetic"] and r["build"] == APP
            observed = {x["id"]: x for x in r["observations"][:-1] if x["voice"] == v}
            assert set(observed) == set(SCREEN_IDS)
            for k, kind in SCREEN_IDS.items():
                row = observed[k]
                assert not row["edited"] and row["heard"] == t[k]
                if kind == "read":
                    assert row["askedOnce"] and row["preApprovalLookups"] == 0
                else:
                    assert (
                        row["state"] == kind
                        and row["lookups"] == 0
                        and not row["rawMarkerSent"]
                    )
    return frozen["table"], voices


def eligible(table, ids):
    return [case for case, turns in table.items() if set(turns) <= set(ids)]


def scope(table, voices, ids):
    assert len(ids) == len(set(ids)) and set(ids) <= set(PROMPTS)
    cases = eligible(table, ids)
    return {
        "clips": len(ids),
        "reference_words": sum(len(words(PROMPTS[i])) for i in ids),
        "normalized_errors": {
            v: sum(rows[i]["word_edits"] for i in ids) for v, rows in voices.items()
        },
        "literal_matches": {
            v: sum(rows[i]["exact_script"] for i in ids) for v, rows in voices.items()
        },
        "paired_screen_prompts": len(set(ids) & set(SCREEN_IDS)),
        "complete_cases_supported": len(cases),
        "turns": sum(len(table[k]) for k in cases),
        "historical_cases_supported": sorted(set(cases) & HISTORIC),
    }


def summary():
    table, voices = prior()
    selections = {
        "first_15": FIRST,
        "focused_19": FOCUSED,
        "screen_9": list(SCREEN_IDS),
        "all_65": list(PROMPTS),
    }
    result = {
        "source": "synthetic_only",
        "revision": BASE,
        "app": APP,
        "service_sha256": SERVICE,
        "decoder_sha256": DECODER_DIGEST,
        "prompts_sha256": SCRIPT_DIGEST,
        "groups": {name: scope(table, voices, ids) for name, ids in selections.items()},
        "prior_screen_states": SCREEN_IDS,
    }
    assert [x["complete_cases_supported"] for x in result["groups"].values()] == [
        22,
        27,
        6,
        79,
    ]
    return result


if __name__ == "__main__":
    print(json.dumps(summary(), indent=2))
