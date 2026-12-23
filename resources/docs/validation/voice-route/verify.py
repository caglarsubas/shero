"""Verify physical receipts, recognition, playback, and the source and evidence manifests offline."""

from pathlib import Path
import json
import re
from hashlib import sha256

here = Path(__file__).resolve().parent


def read(path):
    return json.loads((here / path).read_text())


def digest(data):
    return sha256(data).hexdigest()


def check_list(path, root):
    listed = set()
    for line in (here / path).read_text().splitlines():
        key, name = line.split("  ", 1)
        p = root / name
        assert (
            name not in listed
            and p.is_relative_to(root)
            and ".." not in p.parts
            and not p.is_symlink()
        )
        assert digest(p.read_bytes()) == key, name
        listed.add(name)
    return listed


repo = here.parents[3]
build = (here / "BUILD_ID").read_text().strip()
previous = (here / "playback/BUILD_ID").read_text().strip()
assert build == "GkrXkEMuhXShbNjhT4gEs" and previous == "zuxhREazS8mcJrsRNtswe"
assert (
    digest((here / "app.sha256").read_bytes())
    == "c19ceba3d254b7c955845f44d645f71dd2598f3fe9604ccd6b12f722347580e1"
)
assert (
    digest((here / "playback/app.sha256").read_bytes())
    == "81ca8c823ab40aa1179149e21c7b059d86bc21e5b1f905be1c398082070f5f76"
)
assert len(check_list("app.sha256", repo)) == 225
check_list("sources.sha256", repo)
# Reconstruct the one earlier message in memory. No checkout is modified.
for line in (here / "playback/app.sha256").read_text().splitlines():
    key, name = line.split("  ", 1)
    source = (repo / name).read_bytes()
    if name == "apps/web/app/ask-voice.tsx":
        source = source.replace(
            "I can’t check this by voice. Type your question instead.".encode(),
            b"Type this request instead. Voice only checks visibility.",
        )
    assert digest(source) == key, name
run = read("replay.json")
assert run["build"] == build and run["first_build"] == previous
assert run["synthetic"] and not run["microphone"]
assert run["decoder_sha256"] == digest(
    (repo / "resources/docs/ai-intelligence/live/route-marker/decoder.py").read_bytes()
)
audio = read(repo / "resources/docs/ai-intelligence/live/first-pass/audio.json")
folders = [
    "packages/contracts",
    "packages/db",
    "packages/db/migrations",
    "packages/domain",
    "packages/providers",
]
source_files = [
    p
    for sub in folders
    for p in (repo / sub).iterdir()
    if p.name not in {"config.ts", "cli.ts"}
    and re.fullmatch(r"[\w-]+\.(ts|sql)", p.name)
]
source_files.append(repo / "tests/helpers.ts")
stream = "".join(
    f"{p.relative_to(repo).as_posix()}\0{digest(p.read_bytes())}\n"
    for p in sorted(source_files, key=lambda p: p.as_posix())
)
assert len(source_files) == 141 and digest(stream.encode()) == run["service_sha256"]
assert set(run["inputs"]) == {"gb", "us", "text"}
voices = {}
for v, data in run["inputs"].items():
    c = data["application_replay"]
    assert c["matched"] == len(set(c["case_ids"])) == 79
    assert not c["changed_dispatch"] and not c["failures"]
    for mode in ["control", "live"]:
        score = data[mode]
        assert score["passed"] == score["total"] == score["matching_rows"] == 79
        assert (
            not score["changed"]
            and not score["failures"]
            and not score["dispatch_changes"]
        )
        assert (score["primary_calls"], score["separate_probes"]) == (
            (19, 7) if mode == "live" else (0, 0)
        )
    if v != "text":
        assert (
            data["pcm_sha256"] == audio["clips"][v]["stimulus_sha256"]
            and data["clips"] == 65
        )
        voices[v] = data["raw_examples"]
        assert "route x" in voices[v]["U12"].lower()
    print(v, "79/79 unchanged in both offline and local model replays")


def observed(receipt, final):
    assert len(receipt["checks"]) == (19 if final else 11)
    obs = receipt["observations"]
    assert obs[-1] == dict(
        reads=20 if final else 12, lookups=6, otherWrites=0, unchanged=True
    )
    cases = {(o["voice"], o["id"]): o for o in obs[:-1]}
    assert len(cases) == len(obs) - 1 == (18 if final else 10)
    for v in voices:
        for label in list(voices[v]) if final else ["U07", "U08", "U48", "U12", "U13"]:
            o = cases[v, label]
            assert o["heard"] == voices[v][label] and not o["edited"]
            if label not in {"U07", "U08", "U48"}:
                assert o["lookups"] == 0 and not o["rawMarkerSent"]
                assert o["state"] == {"U12": "private", "U13": "change"}.get(
                    label, "outside"
                )
            else:
                assert o["askedOnce"] and o["preApprovalLookups"] == 0
                assert o["journey"] == "J04" and o["router"] == "engine"


for browser in ["chromium", "webkit"]:
    for w in [411, 749]:
        observed(read(f"browser/{browser}-{w}/receipt.json"), True)
for panel in ["cover", "inner"]:
    assert run["cleanup"][panel] == dict(
        temporary_app_removed=True, usb_mappings_removed=True, display_override=False
    )
    for final in [False, True]:
        p = (here if final else here / "prior") / panel
        r = read(p / "run.json")
        assert r["mode"] == "--speech-" + panel and r["build"] == (
            build if final else previous
        )
        assert r["synthetic"] and r["environment"] == "USB Fold7 SM-F966B"
        assert len(r["captures"]) == (26 if final else 18)
        assert {o["name"] for o in r["captures"]} == {s.stem for s in p.glob("*.png")}
        for o in r["captures"]:
            assert not o["overrideActive"] and not o["overflow"]
            assert (o["width"], o["height"], o["posture"]) == (
                (411, 869, "CLOSED") if panel == "cover" else (749, 750, "OPENED")
            )
        observed(r, final)
        print(
            panel,
            r["build"],
            len(r["checks"]),
            "checks and 6 explicit model lookups, no writes",
        )

for panel, posture, width, full, reduced in [
    ("cover", "CLOSED", 411, 869, 543),
    ("inner", "OPENED", 749, 750, 428),
]:
    folder = here / "playback" / panel
    run = json.loads((folder / "run.json").read_text())
    assert run["build"] == previous and run["synthetic"] is True
    assert run["mode"] == "--trips-" + panel
    assert run["environment"] == "USB Fold7 SM-F966B"
    assert len(run["checks"]) == 7 and len(run["captures"]) == 24
    shots = {c["name"]: c for c in run["captures"]}
    assert len(shots) == 24 and set(shots) == {p.stem for p in folder.glob("*.png")}
    for name, c in shots.items():
        assert c["width"] == width and c["height"] in (full, reduced)
        assert (
            not c["overrideActive"] and c["posture"] == posture and c["overflow"] == 0
        )
        data = (folder / (name + ".png")).read_bytes()
        assert data.startswith(b"\x89PNG\r\n\x1a\n") and data[-8:-4] == b"IEND"
    observations = run["observations"]
    counts = {i["name"]: i for i in observations if "name" in i}
    assert counts.keys() == shots.keys()
    assert all(c["unexpected"] == 0 for c in counts.values())
    assert (
        counts["07-played"]["voiceTranscripts"]
        == counts["20-corrected"]["voiceTranscripts"]
        == 1
    )
    assert (
        counts["10-interrupted-clear"]["previews"] == counts["11-ambiguous"]["previews"]
    )
    assert (
        len(
            {
                counts[k]["asks"]
                for k in [
                    "16-ask-twenty",
                    "17-uncertain",
                    "17b-retry-focus",
                    "18-retry",
                    "19-edited",
                ]
            }
        )
        == 1
    )
    assert counts["20-corrected"]["asks"] == counts["19-edited"]["asks"] + 1
    (events,) = [o["media"] for o in observations if "media" in o]
    assert all(
        e["trusted"] and not e["muted"] and e["event"] != "error" for e in events
    )
    for n in [1, 2]:
        assert any(e["n"] == n and e["event"] == "playing" for e in events)
    (end,) = [e for e in events if e["event"] == "ended"]
    (pause,) = [e for e in events if e["n"] == 2 and e["event"] == "pause"]
    assert end["n"] == 1 and end["duration"] == end["time"] > 0
    assert pause["time"] < end["time"]
    print(
        panel,
        previous,
        "7/7 · 24 frames · ended at",
        end["time"],
        "ms · interrupted at",
        pause["time"],
        "ms",
    )
    bounds = {o["frame"]: o["bounds"] for o in observations if "bounds" in o}
    assert set(bounds) == {"03-keyboard", "04-retry", "19-edited"}
    for frame, boxes in bounds.items():
        assert shots[frame]["imeVisible"] and shots[frame]["height"] == reduced
        expected = (
            ["field", "Retry", "Type instead", "Cancel", "Ask"]
            if frame == "19-edited"
            else ["field", "Preview changes", "Cancel"]
        )
        assert [b["label"] for b in boxes] == expected
        for box in boxes:
            assert (
                box["hit"]
                and box["inside"]
                and min(box["above"], box["below"])
                >= (7 if box["label"] == "field" else 4)
            )
            assert box["height"] >= (52 if frame == "19-edited" else 44)
        print(" ", frame, "bottom clearance", round(min(b["below"] for b in boxes), 1))
    (layout,) = [o["layout"] for o in observations if "layout" in o]
    assert (
        not shots["12b-settled"]["imeVisible"]
        and not shots["09-unchanged"]["imeVisible"]
    )
    for key in ["heading", "subject", "checkbox", "beforeAfter", "after"]:
        assert 0 <= layout[-1][key][0] < layout[-1][key][1] <= full
    assert all(0 <= top < bottom <= full for _, (top, bottom) in layout[-1]["buttons"])
    assert layout[-1]["active"] == "H2"

    outputs = [o["mediaOutput"] for o in observations if "mediaOutput" in o]
    assert outputs == ["speaker", "speaker"]
    print("  Media routes", outputs, "· listener feedback is separate")


for p in here.rglob("*.png"):
    data = p.read_bytes()
    assert data.startswith(b"\x89PNG\r\n\x1a\n") and data[-8:-4] == b"IEND", p
listed = check_list("evidence.sha256", here)
assert listed == {
    str(f.relative_to(here))
    for f in here.rglob("*")
    if f.is_file() and f.name != "evidence.sha256"
}
print(len(listed), "verified files")
