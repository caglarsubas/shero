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
DECODER = "84a849f285811309a7ffc9951dffd458490cf91f83bccc4533d453cc8f826bfd"
BASE = "09cebedf91dbedc9a9322a534d05780ee0df6d9582236a7d82b48753f15d2d1e"
POSTURES = {"inner": "OPENED", "cover": "CLOSED", "s22": "DEFAULT"}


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
    old = scope == "baseline"
    run, scores, events = map(read, ("run", "scores", "events"))
    nav = [] if old else read("navigation")
    assert run["build"] == ((ROOT / "baseline" if old else ROOT) / "BUILD_ID").read_text().strip()
    assert run["mode"] == "--mic-" + panel
    device = "USB Galaxy S22 Ultra SM-S908E" if panel == "s22" else "USB Fold7 SM-F966B"
    assert run["environment"] == device
    assert run["android"] == ("16" if panel == "s22" else "17")
    assert run["source"] == ("scripted-recovery" if controlled else "live-mic")
    assert run["synthetic"] == controlled and run["fictionalAccount"]
    assert run.get("decoder") == (None if controlled else BASE if old else DECODER)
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
    if not old:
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
        if not old:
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
        assert old or folder == ROOT/"s22-first"/"controlled"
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
    return correct, len(scored)


if __name__ == "__main__":
    if not __debug__:
        sys.exit("Run without -O so that verification is enabled.")
    for f in ["app.sha256", "runner.sha256", "engineering.sha256"]:
        print(f, len(manifest(ROOT / f, REPO)), "sources")
    files = manifest(ROOT / "evidence.sha256", ROOT)
    assert files == {p.relative_to(ROOT).as_posix() for p in ROOT.rglob("*")
                     if p.is_file() and p.name != ".DS_Store" and p != ROOT/"evidence.sha256"}
    assert not any(Path(n).suffix not in {".json", ".md", ".html", ".png", ".sha256", ".py", ".txt", ""}
                   for n in files)
    assert sys.argv[1:] in ([], ["--preflight"])
    for panel in ["cover", "inner"]:
        assert compare("baseline", panel) == ((5, 8) if panel == "cover" else (4, 9))
    original = ROOT/"s22-first"
    first = json.loads((original/"interrupted.json").read_bytes())
    assert first["score"] is None and not first["recognition_assessed"] and first["cleaned"]
    assert first["runner"] == sha256((original/"runner.sha256").read_bytes()).hexdigest()
    assert first["build"] == (ROOT/"BUILD_ID").read_text().strip()
    assert len(list(original.glob("*.png"))) == 5
    receipt(original/"controlled", "controlled", "s22")
    compare("controlled", "s22")
    check = json.loads((ROOT / "checks.json").read_bytes())["next_prompt"]
    assert check["corrected_runner"] == sha256((ROOT / "runner.sha256").read_bytes()).hexdigest()[:12]
    for width in check["widths"]:
        def read_browser(name):
            return json.loads((ROOT / "browser" / str(width) / (name + ".json")).read_bytes())
        actions, scores, repeats, moves, saved = map(read_browser,
            ["events", "scores", "rechecks", "navigation", "checkpoints"])
        for seq in [actions, scores, repeats, moves, saved]:
            assert [r["id"] for r in seq] == PLAN
        assert all(s["preAskLookups"] == s["writes"] == 0 for s in scores)
        assert all(e["lookups"] == e["deliberateAsk"] == int(i < 3)
                   and not e["activeAfter"] for i, e in enumerate(actions))
        assert all(e["answer"] and e["model"] for e in actions[:3])
        assert all(r["advances"] == 1 for r in moves)
        assert all(not r["refreshes"] or e["deliberateAsk"] for r,e in zip(repeats,actions))
        if width == 384:
            assert repeats[0]["refreshes"] == check["U07_rechecks"] >= 2
            assert check["corrected_hold_ms"] >= 8000
    if sys.argv[1:]:
        print("Preflight only. No new live microphone evidence checked.")
    else:
        assert compare("live", "s22") == (4, 9)
        def live(name):
            return json.loads((ROOT / "live" / "s22" / (name + ".json")).read_bytes())
        s, e = live("scores"), live("events")
        assert [r["id"] for r in s] == PLAN
        assert all(a["observed"] and a["edits"] == 0 and not a["ending"] for a in e)
        assert [a["id"] for a in e if a["lookups"]] == ["U48"] and e[2]["model"]
        assert [a["id"] for a in s if a["exact_script"]] == ["U48", "U13", "U53", "U56"]
        assert [a["id"] for a in s if a["review"] == "unclear"] == ["U07", "U08", "U03"]
        assert s[3]["root_substitution"] and not s[3]["route_marker"] and s[3]["review"] == "private"
        assert [a["word_edits"] for a in s] == [2, 1, 0, 1, 0, 1, 0, 1, 0]
        assert sum(a["reference_words"] for a in s[1:]) == 48
        print("S22 original U07 unscored. Retake missed. Other first readings 4/8 exact, 4 edits in 48 words.")
    print("The new S22 run does not verify the Fold7 displays.")
    print(len(files), "evidence files checked")
