"""Check the pinned M26 application, completed runs and pending physical checks."""
from hashlib import sha256
import json
from pathlib import Path

here = Path(__file__).resolve().parent
build = (here / "BUILD_ID").read_text().strip()
frames = ["evidence", "decision", "notice", "appeal", "received", "reconsider", "reinstated"]
targets = json.loads((here / "targets.json").read_text())
assert targets["build"] == build
assert set(targets["physical"]) == {"cover", "inner"}
assert all(info[k] in {"passed", "pending"} for info in targets["physical"].values() for k in ("m26","playback"))
reference = None
for panel in ("pixel", "ios", "cover", "inner"):
    folder = here / panel
    if panel in targets["physical"] and targets["physical"][panel]["m26"] == "pending":
        assert not folder.exists()
        print(panel, "physical M26 pending")
        continue
    run = json.loads((folder / "run.json").read_text())
    assert run["build"] == build and run["synthetic"] is True
    assert len(run["checks"]) == len(run["captures"]) == 7
    if reference is None:
        reference = run["checks"]
    assert run["checks"] == reference
    assert {p.stem for p in folder.glob("*.png")} == set(frames)
    if panel == "ios":
        assert run["mode"] == "--fraud" and run["browser"] == "Safari on iPhone Simulator"
    elif panel == "pixel":
        assert run["mode"] == "--fraud-avd" and run["environment"] == "Shero_UAT_API36 emulator"
    else:
        assert run["mode"] == "--fraud-" + panel and run["environment"] == "USB Fold7 SM-F966B"
        assert not run["unfoldedDuringDraft"]
    for description, c in zip(frames, run["captures"]):
        name = c["file"] if panel == "ios" else c["name"] + ".png"
        assert name == description + ".png"
        data = (folder / name).read_bytes()
        assert data.startswith(b"\x89PNG\r\n\x1a\n") and data[-8:-4] == b"IEND"
        if panel == "ios":
            assert [c["width"], c["height"]] == [int.from_bytes(data[i:i+4],"big") for i in (16,20)]
        else:
            assert c["overflow"] == 0
        if panel in ("cover", "inner"):
            assert not c["overrideActive"]
            assert c["posture"] == ("CLOSED" if panel == "cover" else "OPENED")
            assert (c["width"],c["height"]) == ((411,869) if panel=="cover" else (749,750))
    print(panel,build,"7/7, 7 screenshots")
for panel, posture, width, full, reduced in [
    ("cover", "CLOSED", 411, 869, 543),
    ("inner", "OPENED", 749, 750, 428),
]:
    folder = here / "playback" / panel
    if targets["physical"][panel]["playback"] == "pending":
        assert not folder.exists()
        print(panel, "physical playback pending")
        continue
    run = json.loads((folder / "run.json").read_text())
    assert run["build"] == build and run["synthetic"] is True
    assert run["mode"] == "--trips-" + panel
    assert run["environment"] == "USB Fold7 SM-F966B"
    assert len(run["checks"]) == 7 and len(run["captures"]) == 24
    shots = {c["name"]: c for c in run["captures"]}
    assert len(shots) == 24 and set(shots) == {p.stem for p in folder.glob("*.png")}
    for name, c in shots.items():
        assert c["width"] == width and c["height"] in (full, reduced)
        assert not c["overrideActive"] and c["posture"] == posture and c["overflow"] == 0
        data = (folder / (name + ".png")).read_bytes()
        assert data.startswith(b"\x89PNG\r\n\x1a\n") and data[-8:-4] == b"IEND"
    observations = run["observations"]
    counts = {i["name"]: i for i in observations if "name" in i}
    assert counts.keys() == shots.keys()
    assert all(c["unexpected"] == 0 for c in counts.values())
    assert counts["07-played"]["voiceTranscripts"] == counts["20-corrected"]["voiceTranscripts"] == 1
    assert counts["10-interrupted-clear"]["previews"] == counts["11-ambiguous"]["previews"]
    assert len({counts[k]["asks"] for k in ["16-ask-twenty","17-uncertain","17b-retry-focus","18-retry","19-edited"]}) == 1
    assert counts["20-corrected"]["asks"] == counts["19-edited"]["asks"] + 1
    events, = [o["media"] for o in observations if "media" in o]
    assert all(e["trusted"] and not e["muted"] and e["event"] != "error" for e in events)
    for n in [1, 2]:
        assert any(e["n"] == n and e["event"] == "playing" for e in events)
    end, = [e for e in events if e["event"] == "ended"]
    pause, = [e for e in events if e["n"] == 2 and e["event"] == "pause"]
    assert end["n"] == 1 and end["duration"] == end["time"] > 0
    assert pause["time"] < end["time"]
    print(panel, build, "7/7 · 24 frames · ended at", end["time"], "ms · interrupted at", pause["time"], "ms")
    bounds = {o["frame"]: o["bounds"] for o in observations if "bounds" in o}
    assert set(bounds) == {"03-keyboard", "04-retry", "19-edited"}
    for frame, boxes in bounds.items():
        assert shots[frame]["imeVisible"] and shots[frame]["height"] == reduced
        expected = ["field","Retry","Type instead","Cancel","Ask"] if frame=="19-edited" else ["field","Preview changes","Cancel"]
        assert [b["label"] for b in boxes] == expected
        for box in boxes:
            assert box["hit"] and box["inside"] and min(box["above"],box["below"]) >= (7 if box["label"]=="field" else 4)
            assert box["height"] >= (52 if frame == "19-edited" else 44)
        print(" ", frame, "bottom clearance", round(min(b["below"] for b in boxes), 1))
    layout, = [o["layout"] for o in observations if "layout" in o]
    assert not shots["12b-settled"]["imeVisible"] and not shots["09-unchanged"]["imeVisible"]
    for key in ["heading","subject","checkbox","beforeAfter","after"]:
        assert 0 <= layout[-1][key][0] < layout[-1][key][1] <= full
    assert all(0 <= top < bottom <= full for _,(top,bottom) in layout[-1]["buttons"])
    assert layout[-1]["active"] == "H2"

    outputs = [o["mediaOutput"] for o in observations if "mediaOutput" in o]
    assert len(outputs)==2
    print("  Media routes", outputs, "· listener feedback is separate")

for browser in ["chromium", "firefox", "webkit"]:
    for w, h in [(411, 869), (749, 750)]:
        folder = here / "browser" / f"{browser}-{w}"
        run = json.loads((folder / "run.json").read_text())
        assert run["build"] == build and run["synthetic"] is True
        assert run["viewport"] == dict(width=w, height=h)
        assert run["browserName"] == browser and run["scope"].startswith("Browser viewport only")
        assert run["checks"] == reference and run["frames"] == frames
        assert {p.stem for p in folder.glob("*.png")} == set(frames)
        for name in frames:
            data = (folder / (name + ".png")).read_bytes()
            assert data.startswith(b"\x89PNG\r\n\x1a\n") and data[-8:-4] == b"IEND"
        print(browser,w,h,"viewport only, 7/7")
assert len(list((here/"browser").glob("*.png"))) == 9
for manifest, root in (("evidence.sha256", here), ("sources.sha256", here.parents[3]), ("app.sha256", here.parents[3])):
    listed = set()
    for row in (here / manifest).read_text().splitlines():
        digest, path = row.split("  ",1)
        assert path not in listed and ".." not in Path(path).parts and not Path(path).is_absolute()
        listed.add(path)
        assert sha256((root / path).read_bytes()).hexdigest() == digest, path
    if manifest=="evidence.sha256":
        assert listed=={str(p.relative_to(here)) for p in here.rglob("*") if p.is_file() and p.name!=manifest}
    print(manifest,len(listed),"verified")
