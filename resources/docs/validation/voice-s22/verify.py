"""Verify the saved Shero microphone comparison with Python's standard library."""
from hashlib import sha256
from pathlib import Path
import json
import re
import sys

ROOT = Path(__file__).resolve().parent
REPO = ROOT.parents[3]
PLAN = "U07 U08 U48 U12 U13 U03 U53 U54 U56".split()
ACTIONS = ["read", "read", "read", "private", "change"] + ["outside"] * 4
DECODER = "4b12aad6175e2165269a73de9d7328cc4872a1058672eac6e3a9018bafeb9af9"
POSTURES = {"s22": "DEFAULT"}


def manifest(path, directory):
    seen = set()
    for line in path.read_text().splitlines():
        expected, name = line.split("  ", 1)
        target = (directory / name).resolve()
        assert target.is_relative_to(directory.resolve()) and name not in seen
        assert sha256(target.read_bytes()).hexdigest() == expected, name
        seen.add(name)
    assert seen
    return seen


def receipt(folder, scope, panel):
    checks = manifest(folder / "evidence.sha256", folder)
    assert checks == {p.name for p in folder.iterdir() if p.name != "evidence.sha256"}
    def read(name):
        return json.loads((folder / (name + ".json")).read_bytes())
    controlled = scope == "controlled"
    assert scope in {"controlled", "live"} and panel == "s22"
    run, scores, events = map(read, ("run", "scores", "events"))
    nav = read("navigation")
    assert run["build"] == (ROOT / "BUILD_ID").read_text().strip()
    assert run["mode"] == "--mic-" + panel
    device = "USB Galaxy S22 Ultra SM-S908E"
    assert run["environment"] == device
    assert run["android"] == "16"
    assert run["source"] == ("scripted-recovery" if controlled else "live-mic")
    assert run["synthetic"] == controlled and run["fictionalAccount"]
    assert run.get("decoder") == (None if controlled else DECODER)
    assert not run["unfoldedDuringDraft"] and not run["resumedDuringUnfold"]
    assert {p.stem for p in folder.glob("*.png")} == {c["name"] for c in run["captures"]}
    for c in [run["panel"], *run["captures"]]:
        assert c["posture"] == POSTURES[panel] and c["overrideActive"] is False
        assert c.get("overflow", 0) == 0
    for c in run["captures"]:
        data = (folder / (c["name"] + ".png")).read_bytes()
        assert data.startswith(b"\x89PNG\r\n\x1a\n") and data[-8:-4] == b"IEND"
        assert not any(b in data for b in (b"eXIf", b"tEXt", b"iTXt", b"zTXt"))
    cleanup = read("cleanup")
    assert cleanup["appRemoved"] and cleanup["reverseRemoved"] and cleanup["webviewForwardRemoved"]
    assert not cleanup["hostActive"]
    assert len(events) == len(scores) and run["observations"][:-1] == events
    summary = run["observations"][-1]
    assert summary["masked"] and summary["unchanged"] and summary["writes"] == 0
    assert summary["planned"] == (["U08", "U53"] if controlled else PLAN)
    for field in ["lookups", "uploads"]:
        assert summary[field] == sum(e[field] for e in events)
    assert len(nav) == len(scores)
    for i, (s, e) in enumerate(zip(scores, events)):
        assert s["source"] == ("browser-fixture" if controlled else "live-mic")
        assert s["panel"] == ("synthetic" if controlled else panel)
        assert s["id"] == e["id"] and s["attempt"] == e["attempt"]
        assert s["review"] in {None, *ACTIONS, "unclear"}
        assert set(s) <= set(("source panel id attempt missing review preAskLookups writes empty "
                              "reference_words word_edits exact_script route_marker root_substitution").split())
        assert set(e) == set(("id attempt starts requests opened observed stops activeAfter uploads "
                              "edits deliberateAsk lookups answer model retry ending cancel").split())
        assert all(type(v) in (int, bool) or v is None for obj in (s, e) for k, v in obj.items()
                   if k not in ("source", "panel", "id", "review"))
        assert not s["writes"] and s["preAskLookups"] == 0 and not e["activeAfter"]
        assert 0 <= e["lookups"] == e["deliberateAsk"] <= 1
        assert not e["lookups"] or s["review"] == "read" and e["answer"]
        assert e["uploads"] <= e["stops"] <= e["opened"] <= e["requests"] <= e["starts"]
        if not s["missing"]:
            assert e["stops"] == e["opened"] == e["uploads"] == 1
            assert not s["exact_script"] or s["word_edits"] == 0
        step = nav[i]
        assert step["id"] == s["id"] and step["attempt"] == s["attempt"]
        assert set(step) == {"id", "attempt", "advances", "typed", "interruptions"}
        assert step["advances"] == (0 if e["retry"] or e["ending"] else 1)
    if (folder / "checkpoints.json").exists():
        early, rechecks = read("checkpoints"), read("rechecks")
        fields = {"id","attempt","empty","reference_words","word_edits","exact_script",
                  "route_marker","root_substitution"}
        assert early == [{k: v for k, v in s.items() if k in fields}
                         for s in scores if not s["missing"]]
        assert len(rechecks) == len(scores)
        for r, e in zip(rechecks, events):
            assert set(r) == {"id", "attempt", "refreshes"}
            assert (r["id"], r["attempt"]) == (e["id"], e["attempt"])
            assert type(r["refreshes"]) == int and r["refreshes"] >= 0
            if r["refreshes"]:
                assert e["deliberateAsk"] == e["lookups"] == 1
        print(panel, scope, len(early), "numeric checkpoints and",
              sum(r["refreshes"] for r in rechecks), "separate permission rechecks")
    else:
        raise AssertionError("Missing checkpoints")
    if controlled:
        assert len(run["checks"]) == 4 and summary["lookups"] == 0
        assert int(re.search(r"(\d+) ms", run["checks"][0]).group(1)) > 10000
        assert scores[0]["review"] == "unclear" and nav[0]["interruptions"] == 1
        assert scores[1]["review"] == "outside" and nav[1]["typed"] == 1
        assert any(c["name"] == "11-typed" and c["imeVisible"] for c in run["captures"])
    return [s for s in scores if s["attempt"] == 1]


def compare(scope, panel):
    parts = sorted(d for d in (ROOT / scope).glob(panel + "*") if d.is_dir())
    assert parts, (scope, panel)
    first = [r for p in parts for r in receipt(p, scope, panel)]
    assert [s["id"] for s in first] == (["U08", "U53"] if scope == "controlled" else PLAN)
    if scope == "controlled":
        print(scope, panel, "interruption and keyboard checks passed")
        return
    scored = [s for s in first if not s["missing"]]
    correct = sum(s["word_edits"] == 0 for s in scored)
    literal = sum(s["exact_script"] for s in scored)
    edits = sum(s["word_edits"] for s in scored)
    words = sum(s["reference_words"] for s in scored)
    matches = sum(s["review"] == ACTIONS[PLAN.index(s["id"])] for s in scored)
    print(scope, panel, f"{correct}/{len(scored)} word matches, {literal} literal, {edits}/{words} word edits, "
          f"{matches}/{len(scored)} expected reviews, {len(first) - len(scored)} missing")
    return dict(scored=len(scored), correct=correct, literal=literal, word_edits=edits, reference_words=words, expected_reviews=matches)



def load(path):
    return json.loads((ROOT / path).read_bytes())


def verify_trials():
    paired = load("measurements/paired.json")
    assert len(paired) == 54
    assert {(r["prompt"], r["voice"], r["condition"]) for r in paired} == {
        (prompt, voice, condition) for prompt in PLAN for voice in ("gb", "us")
        for condition in ("stress0", "stress1", "stress2")
    }
    assert all(r["before"] == r["after"] or r["changed"] for r in paired)
    assert [sum(r[k] == 0 for r in paired) for k in ("before", "after")] == [51, 52]
    assert all(r["prompt"] == "U12" and r["voice"] == "gb" for r in paired if r["after"])
    assert all(r["before"] >= r["after"] for r in paired)
    for voice in ("gb", "us"):
        scores, events = [load("transport/" + voice + "-" + k + ".json")
                          for k in ("scores", "events")]
        assert [s["id"] for s in scores] == [e["id"] for e in events] == PLAN
        for s, e in zip(scores, events):
            assert s["source"] == "browser-fixture" and not s["missing"] and s["attempt"] == 1
            assert s["word_edits"] == s["preAskLookups"] == s["writes"] == 0
            assert e["activeAfter"] == e["lookups"] == e["deliberateAsk"] == 0
            assert e["stops"] == e["uploads"] == 1
    print("Synthetic controls verified. Paired stress 51 to 52 of 54. Browser audio 18 of 18.")


if __name__ == "__main__":
    if not __debug__ or sys.argv[1:]:
        sys.exit("Run verify.py with no arguments and assertions enabled.")
    for f, n in [("app.sha256",232), ("runner.sha256",15), ("engineering.sha256",11)]:
        assert len(manifest(ROOT / f, REPO)) == n
    assert sha256((REPO / "tests/speech-input.py").read_bytes()).hexdigest() == DECODER
    for f in ("tests/fixture-decoder.py", "tests/fold/usb.ts"):
        assert DECODER in (REPO / f).read_text()
    files = manifest(ROOT / "evidence.sha256", ROOT)
    assert files == {p.relative_to(ROOT).as_posix() for p in ROOT.rglob("*")
                     if p.is_file() and p.name != ".DS_Store" and p != ROOT/"evidence.sha256"}
    assert not any(Path(n).suffix not in {".json", ".md", ".html", ".png", ".sha256", ".py", ""}
                   for n in files)
    verify_trials()
    results = load("checks.json")
    assert results["web_build"] == (ROOT/"BUILD_ID").read_text().strip()
    assert results["decoder"] == DECODER
    counter = results["synthetic"]["actual_socket"]
    assert counter == {"matches_before_and_after": True, "served_clips": 21, "adjusted_by_filter": 0}
    assert sum(sum(v.values()) for v in results["synthetic"]["browser_controls"].values()) == 108
    pilot = load("measurements/gain-probe.json")
    assert pilot["selected"] is False
    assert sum(v["after"] for v in pilot["groups"]["stress"].values()) == 53
    assert pilot["groups"]["new"]["holdout-negative"]["lost"] == 1
    for f in ["app", "runner"]:
        assert results[f] == sha256((ROOT/(f+".sha256")).read_bytes()).hexdigest()
    browser = {f"browser/{b}-{size}/{level}.png"
               for b in ("chromium", "firefox", "webkit") for size in ("384", "320")
               for level in ("quiet", "sound", "loud")}
    assert browser == {n for n in files if n.startswith("browser/")}
    if results.get("recovery_complete"):
        compare("controlled","s22")
    else:
        assert not any(n.startswith("controlled/") for n in files)
    if "live" not in results:
        assert not any(n.startswith("live/") for n in files)
        assert results["physical"] == "pending"
        print(len(files), "files checked. S22 microphone retest pending.")
        sys.exit()
    assert results["physical"] == "recorded"
    assert compare("live","s22") == results["live"]
    events = [e for file in sorted((ROOT/"live").glob("s22*/events.json"))
              for e in json.loads(file.read_bytes())]
    assert sum(e["uploads"] for e in events) == results["signal"]["clips"]
    assert 0 <= results["signal"]["adjusted"] <= results["signal"]["clips"]
    assert sum(e["edits"] for e in events) == results["transcript_edits"]
    print(len(files), "evidence files checked")
