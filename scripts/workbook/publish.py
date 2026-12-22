"""Publish a reviewed Shero row and its dependent records in a single local save."""
import fcntl
import hashlib
import io
import json
import os
import re
import shutil
import subprocess
import tempfile
import zipfile
from contextlib import contextmanager
from pathlib import Path
from xml.etree import ElementTree as ET

if __package__:
    from .reader import read_workbook
    from .team import title_key
else:
    from reader import read_workbook
    from team import title_key

FEATURES = "Shero features"
ORDER = "Development order"
RIVALS = "Rival comparison"
ROADMAP = "Roadmap-Capability Mapping"
JOURNEYS = "Customer journeys"
COVERAGE = "Journey coverage"
TYPES = {
    "Roadmap item": (ROADMAP, "roadmap", "Roadmap ID", "Roadmap item", "TEAM-", 3),
    "Customer journey": (JOURNEYS, "journeys", "Journey ID", "Member goal", "J", 2),
    "Capability": (FEATURES, "features", "Capability ID", "Capability", "CAP-", 3),
}
NODE = Path.home()/".cache/codex-runtimes/codex-primary-runtime/dependencies/node"
BUILDER = Path(__file__).with_suffix(".mjs")


def records(sheets, name):
    sheet = sheets[name]
    return [dict(zip(sheet["headers"], row)) for row in sheet["rows"]]


def find_publication(sheets, record):
    # A process can exit after the file swap but before SQLite records its receipt.
    name, tab, key, _, _, _ = TYPES[record["kind"]]
    existing = {}
    for sheet in sheets:
        rows = [r for r in records(sheets, sheet) if r.get("Proposal ID") == record["id"]]
        if rows:
            if len(rows) != 1 or rows[0]["Added by"] != record["author"] or rows[0]["Approved by"] != "GPT-Astra":
                raise ValueError("Ambiguous proposal ID")
            existing[sheet] = rows[0]
    if not existing:
        return None
    expected = {ROADMAP: {ORDER, ROADMAP}, JOURNEYS: {JOURNEYS},
                FEATURES: {FEATURES, RIVALS, COVERAGE}}[name]
    if set(existing) != expected or not existing[name][key]:
        raise ValueError("Incomplete publication")
    return f"{tab}:{existing[name][key]}"


def build_plan(sheets, record):
    name, tab, key, label, prefix, digits = TYPES[record["kind"]]
    rows = records(sheets, name)
    title, description = record["title"], record["description"]
    if any(title_key(str(r[label])) == title_key(title) for r in rows):
        raise ValueError("Title already in use")
    used = [int(m[1]) for row in rows if (m := re.fullmatch(prefix+r"(\d+)", str(row[key])))]
    identifier = prefix + str(max(used, default=0)+1).zfill(digits)
    audit = {"Added by": record["author"], "Proposal ID": record["id"], "Approved by": "GPT-Astra",
             "Added at (UTC)": record["created"]/86_400_000 + 25569,
             "Approved at (UTC)": record["reviewed"]/86_400_000 + 25569}
    source = f"Proposal #{record['id']}"
    tables = {n: {"count": len(s["rows"])} for n, s in sheets.items()}
    plan = {"audit": audit, "tables": tables}

    def append(sheet, data, style, width=40):
        if set(data) - set(sheets[sheet]["headers"]):
            raise ValueError("Unsupported workbook columns")
        lines = max(sum(1 + len(line)//width for line in str(v).split("\n")) for v in data.values())
        tables[sheet].update(row=data, style=style, height=min(405, max(68, 16*(lines+1), 16*(2+len(title)//23))))

    if name == ROADMAP:
        # Append without reordering engineering priorities or claiming a milestone.
        rank = max(int(r["Dev. rank"]) for r in records(sheets, ORDER)) + 1
        verified = next(h for h in sheets[ORDER]["headers"] if h.startswith("Verified through"))
        append(ORDER, {"Dev. rank": rank, key: identifier, "Roadmap feature": title,
                       "Current status": "Planned", verified: None, "Remaining work": description,
                       "Rank rationale or open question": "Added at the end pending development prioritization.",
                       "Source": source, "Feature group": "To classify"}, "F", 37)
        append(ROADMAP, {key: identifier}, "K")
    elif name == JOURNEYS:
        append(JOURNEYS, {key: identifier, "Member goal": title, "Main steps": description,
                          "Outcome or recovery": None}, "C", 32)
        plan["journeys"] = [r[key] for r in rows] + [identifier]
    else:
        rid, jid = record["roadmapId"], record["journeyId"]
        parent = next(r for r in records(sheets, ORDER) if r["Roadmap ID"] == rid)
        if not any(r["Journey ID"] == jid for r in records(sheets, JOURNEYS)):
            raise ValueError("Missing primary journey")
        append(FEATURES, {"Area": "Team backlog", "Capability": title, "Status": "Planned",
                          "What it means": description, "Source": source, "Roadmap ID": rid,
                          "Added in": "Team backlog", "Feature group": parent["Feature group"] or "To classify",
                          key: identifier, "Primary journey": jid}, "D", 47)
        append(RIVALS, {"Capability": title, "Known": "Unknown", "Overtone": "Unknown",
                        "Known evidence": None, "Known source": None, "Overtone evidence": None,
                        "Overtone source": None, "New findings": None, "Next check": "Check both rivals."}, "D")
        append(COVERAGE, {"Role": "Primary", key: identifier}, "J")
        tables[COVERAGE]["height"] = tables[FEATURES]["height"]
    return plan, f"{tab}:{identifier}"


def render(folder, original, plan):
    # Pin to the desktop's bundled runtime. No network or shell interpolation.
    source = folder/"input.xlsx"
    source.write_bytes(original)
    changes = folder/"plan.json"
    changes.write_text(json.dumps(plan, ensure_ascii=False))
    output = folder/"candidate.xlsx"
    (folder/"node_modules").symlink_to(NODE/"node_modules", target_is_directory=True)
    script = folder/BUILDER.name
    shutil.copyfile(BUILDER, script)
    subprocess.run([NODE/"bin/node", script, source, output, changes], check=True, timeout=120,
                   cwd=folder, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE,
                   stdin=subprocess.DEVNULL, env={"PATH": os.defpath, "HOME": str(folder)})
    return output.read_bytes()


def inspect_cells(data):
    """Guard native formula cells, literal inputs and table structures across export."""
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        parts = sorted(p for p in z.namelist() if re.fullmatch(r"xl/worksheets/sheet\d+.xml", p))
        if len(parts) != 6:
            raise ValueError("Unexpected worksheet set")
        result = []
        for part in parts:
            xml = ET.fromstring(z.read(part))
            if xml.find(".//{*}c[@t='e']") is not None:
                raise ValueError("Workbook contains an Excel error")
            result.append({cell.get("r") for cell in xml.findall(".//{*}c") if cell.find("{*}f") is not None})
        return result


def verify(original, candidate, before, plan, record, target):
    after = {s["name"]: s for s in read_workbook(candidate)}
    if find_publication(after, record) != target or list(before) != list(after):
        raise ValueError("Publication could not be verified")
    old_fx, new_fx = inspect_cells(original), inspect_cells(candidate)
    for i, (sheet, source) in enumerate(before.items()):
        result = after[sheet]
        change = plan["tables"][sheet]
        new = change.get("row")
        if (len(result["rows"]) != change["count"]+int(bool(new))
                or result["headers"][:len(source["headers"])] != source["headers"]
                or result["links"] != source["links"] or not old_fx[i] <= new_fx[i]):
            raise ValueError("Existing workbook structure changed")
        row_start = len(source["notes"]) + 2
        for r, row in enumerate(source["rows"], row_start):
            for c, value in enumerate(row):
                addr = f"{chr(65+c)}{r}"
                if addr not in old_fx[i] and value != result["rows"][r-row_start][c]:
                    raise ValueError(f"Existing input changed in {sheet} {addr}")
        if new:
            saved = records(after, sheet)[-1]
            for key, value in new.items():
                col = result["headers"].index(key)
                addr = f"{chr(65+col)}{row_start+change['count']}"
                if saved[key] != value or addr in new_fx[i]:
                    raise ValueError(f"Expected a literal value in {sheet} {addr}")
    for name in (ROADMAP, JOURNEYS):
        summary = after[name]["notes"][3]
        if summary[3] != len(after[FEATURES]["rows"]) or summary[2] != 0:
            raise ValueError("Inconsistent capability totals")


def check_locks(path):
    for owner in ("~$"+path.name, ".~lock."+path.name+"#"):
        if path.with_name(owner).exists():
            raise BlockingIOError("Close the workbook before publishing")


@contextmanager
def exclusive(path, home):
    # The sidecar stays locked across the atomic rename. The workbook handle
    # protects editors that also take advisory locks on the original inode.
    with (home/"publication.lock").open("a+b") as guard, path.open("rb") as source:
        for stream in (guard, source):
            fcntl.flock(stream, fcntl.LOCK_EX | fcntl.LOCK_NB)
        yield source.read()


def replace(path, home, original, candidate, number):
    backups = home/"workbook-backups"
    backups.mkdir(mode=0o700, exist_ok=True)
    backup = backups/f"before-{number}-{hashlib.sha256(original).hexdigest()[:16]}.xlsx"
    if not backup.exists() or backup.read_bytes() != original:
        backup.write_bytes(original)
        backup.chmod(0o600)
    with tempfile.NamedTemporaryFile(dir=path.parent, prefix=".shero-", delete=False) as stream:
        staged = Path(stream.name)
        try:
            stream.write(candidate)
            stream.flush()
            os.fsync(stream.fileno())
            os.fchmod(stream.fileno(), path.stat().st_mode & 0o777)
            check_locks(path)
            if path.read_bytes() != original:
                raise BlockingIOError("Workbook updated during publication")
            os.replace(staged, path)
        finally:
            staged.unlink(missing_ok=True)


def publish(path, home, record):
    """Return a durable target only after verifying the approved row on disk."""
    if (record.get("decision") != "approved" or record.get("reviewer") != "GPT-Astra"
            or record.get("model") != "gpt-6.3-astra" or record.get("author") not in
            {"Astra", "Sirin", "Melis", "Caglar"} or not isinstance(record.get("id"), int) or record["id"] < 1):
        raise ValueError("Publication requires a recorded GPT-Astra approval")
    path, home = Path(path).resolve(), Path(home).resolve()
    with exclusive(path, home) as original:
        sheets = {s["name"]: s for s in read_workbook(original)}
        prior = find_publication(sheets, record)
        if prior:
            return prior
        check_locks(path)
        plan, target = build_plan(sheets, record)
        with tempfile.TemporaryDirectory(dir=home, prefix="publish-") as folder:
            candidate = render(Path(folder), original, plan)
            verify(original, candidate, sheets, plan, record, target)
            replace(path, home, original, candidate, record["id"])
        return target
