"""Cross-check Developer's local app and Fold7 receipts against independent recognition."""

from pathlib import Path
import hashlib
import json
import sys
import re

HERE = Path(__file__).resolve().parent
BUILD = "zuxhREazS8mcJrsRNtswe"
MANIFEST = "81ca8c823ab40aa1179149e21c7b059d86bc21e5b1f905be1c398082070f5f76"
WORDING = "GkrXkEMuhXShbNjhT4gEs"
REVISED = "c19ceba3d254b7c955845f44d645f71dd2598f3fe9604ccd6b12f722347580e1"
HELPER = "9c47e1b85c708a97e5fe68a99dcc64ae984015112f67ccf4cb730346eaa95d8f"
SERVICE = "734b92f31bb5bd13f67e0b84472faec1f4a0f45913d76a6e480523e1ed0bce66"
PANEL = {"cover": (411, 869, "CLOSED"), "inner": (749, 750, "OPENED")}


def digest(data):
    return hashlib.sha256(data).hexdigest()


def packed(data):
    return digest(json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode())


def check(folder):
    def read(name):
        p = folder / name
        assert p.resolve() == p and p.is_file()
        return p.read_bytes()

    build = read("BUILD_ID").decode().strip()
    assert build in (WORDING, BUILD)
    revised = build == WORDING
    manifest = REVISED if revised else MANIFEST
    raw = read("sources.sha256")
    assert digest(raw) == manifest
    pins = {}
    for line in raw.decode().splitlines():
        h, path = line.split("  ", 1)
        assert (
            path not in pins
            and not Path(path).is_absolute()
            and ".." not in Path(path).parts
        )
        pins[path] = h
        # Configuration and CLI modules are excluded from the isolated service.
        if path in {"packages/db/config.ts", "packages/db/cli.ts"}:
            continue
        assert digest(read("source/" + path)) == h, path
    assert len(pins) == 225
    service = {
        k: v
        for k, v in pins.items()
        if re.fullmatch(
            r"packages/(contracts|db|domain|providers|db/migrations)/[\w-]+\.(ts|sql)",
            k,
        )
        and k not in ("packages/db/config.ts", "packages/db/cli.ts")
    }
    service["tests/helpers.ts"] = HELPER
    assert (
        len(service) == 141
        and digest(
            "".join(k + "\0" + service[k] + "\n" for k in sorted(service)).encode()
        )
        == SERVICE
    )
    result = json.loads((HERE / "results.json").read_bytes())
    assert (
        pins["resources/docs/ai-intelligence/live/route-marker/decoder.py"]
        == result["decoder_sha256"]
    )
    assert (
        pins["resources/docs/ai-intelligence/live/first-pass/audio.json"]
        == result["audio_manifest_sha256"]
    )
    facts = dict(
        build=build,
        manifest_sha256=manifest,
        service_sha256=SERVICE,
        source_entries=len(pins),
        voices={},
        browsers={},
        physical={},
    )
    raw_by_voice = {}
    for voice in ("gb", "us"):
        if revised:
            row = json.loads(
                (folder.parent / BUILD / f"replay/{voice}.json").read_bytes()
            )
        else:
            row = json.loads(read(f"replay/{voice}.json"))
        expected = result["inputs"][voice]["recognition"]
        assert (
            row["decoder_sha256"] == result["decoder_sha256"] and row["source"] == voice
        )
        assert row["audio_sha256"] == expected["pcm_sha256"]
        t = row["transcripts"]
        assert packed(t) == expected["transcript_sha256"] and len(t) == 65
        raw_by_voice[voice] = t
        facts["voices"][voice] = dict(
            matched=len(t), raw_marker=t["U12"], transcript_sha256=packed(t)
        )

    additional = ("U03", "U53", "U54", "U56") if revised else ()
    extra = 2 * len(additional)

    def assess(path, physical=None):
        raw = read(path)
        d = json.loads(raw)
        rows = d["observations"]
        assert len(rows) == len(d["checks"]) == len(set(d["checks"])) == 11 + extra
        assert rows[-1] == dict(
            reads=12 + extra, lookups=6, otherWrites=0, unchanged=True
        )
        pairs = {(x["voice"], x["id"]): x for x in rows[:-1]}
        assert len(pairs) == 10 + extra
        for voice, t in raw_by_voice.items():
            for key in ("U07", "U08", "U48", "U12", "U13", *additional):
                x = pairs[voice, key]
                assert x["heard"] == t[key] and x["edited"] is False
                if key in ("U12", "U13", *additional):
                    assert x["state"] == {"U12": "private", "U13": "change"}.get(
                        key, "outside"
                    )
                    assert x["lookups"] == 0 and x["rawMarkerSent"] is False
                else:
                    assert x["askedOnce"] is True and x["preApprovalLookups"] == 0
                    assert (x["journey"], x["router"]) == ("J04", "engine")
        record = dict(
            receipt_sha256=digest(raw),
            observation_sha256=packed(rows),
            checks=len(d["checks"]),
            matched=len(pairs),
            **rows[-1],
        )
        if physical:
            assert d["build"] == build and d["mode"] == "--speech-" + physical
            assert d["synthetic"] is True and d["environment"].startswith("USB Fold7 ")
            captures = d["captures"]
            shots = {x["name"] for x in captures}
            assert len(captures) == len(shots) == 18 + extra
            assert {
                f"{v}-{key}-outside" for v in raw_by_voice for key in additional
            } <= shots
            assert shots == {p.stem for p in (folder / path).parent.glob("*.png")}
            assert {
                "gb-U12-private",
                "us-U12-private",
                "gb-U13-change",
                "us-U13-change",
                "negative",
                "silent-choice",
            } <= shots
            frames = {}
            for shot in captures:
                assert not shot["overflow"] and not shot["overrideActive"]
                assert (shot["width"], shot["height"], shot["posture"]) == PANEL[
                    physical
                ]
                name = shot["name"]
                assert re.fullmatch("[a-zA-Z0-9-]+", name)
                pixels = read(f"speech/{physical}/{name}.png")
                assert pixels.startswith(b"\x89PNG\r\n")
                frames[name] = digest(pixels)
            record.update(
                finished_utc=d["finished"],
                viewport=PANEL[physical][:2],
                posture=PANEL[physical][2],
                screenshots=frames,
            )
        return record

    for kind in () if revised else ("chromium", "webkit"):
        for width in (411, 749):
            name = f"{kind}-{width}"
            facts["browsers"][name] = assess(f"browser/{name}/receipt.json")
    for panel in PANEL:
        facts["physical"][panel] = assess(f"speech/{panel}/run.json", panel)
    if revised:
        facts["reference_transcripts_from"] = BUILD
        first = json.loads((HERE / "screens.json").read_bytes())
        assert facts["voices"] == first["voices"]
        for panel in PANEL:
            old = first["physical"][panel]["screenshots"]
            new = facts["physical"][panel]["screenshots"]
            facts["physical"][panel]["shared_frames_changed"] = [
                key for key in old if old[key] != new[key]
            ]
    assert (
        len(
            {
                r["observation_sha256"]
                for key in ("browsers", "physical")
                for r in facts[key].values()
            }
        )
        == 1
    )
    return facts


if __name__ == "__main__":
    if not __debug__ or len(sys.argv) != 2:
        raise SystemExit(
            "Provide the retained local review directory with assertions enabled"
        )
    print(json.dumps(check(Path(sys.argv[1]).resolve()), indent=2))
