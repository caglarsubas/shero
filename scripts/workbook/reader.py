"""Read the six Shero tables from a saved XLSX without running Excel formulas."""

import io
import math
import posixpath
import re
import zipfile
from xml.etree import ElementTree as ET


# Also identifies the header row when an export has stripped Excel table metadata.
_HEADERS = {
    "Shero features": {"Capability ID", "Capability", "Roadmap ID", "Status", "Primary journey"},
    "Development order": {"Dev. rank", "Roadmap ID", "Roadmap feature", "Current status"},
    "Rival comparison": {"Capability", "Known", "Overtone", "Known evidence", "Overtone evidence"},
    "Roadmap-Capability Mapping": {"Roadmap ID", "Roadmap item", "Total", "Built", "Progress"},
    "Customer journeys": {"Journey ID", "Member goal", "Main steps", "Total", "Progress"},
    "Journey coverage": {"Journey ID", "Capability ID", "Role", "Roadmap ID"},
}
_HYPERLINK = re.compile(
    r'\s*=?\s*(?:_xlfn\.)?HYPERLINK\s*\(\s*"((?:[^"]|"")*)"'
    r'(?:\s*[,;]\s*"((?:[^"]|"")*)")?\s*\)\s*',
    re.I,
)


def _relationships(archive, part):
    directory, name = posixpath.split(part)
    path = posixpath.join(directory, "_rels", name + ".rels")
    if path not in archive.namelist():
        return {}
    result = {}
    for rel in ET.fromstring(archive.read(path)):
        target = rel.attrib["Target"]
        if rel.get("TargetMode") != "External":
            target = posixpath.normpath(posixpath.join(directory, target)).lstrip("/")
        result[rel.attrib["Id"]] = target
    return result


def _rel_id(element):
    return next((v for k, v in element.items() if k.endswith("}id")), None)


def _address(ref):
    match = re.fullmatch(r"\$?([A-Z]{1,3})\$?([1-9][0-9]{0,6})", ref)
    if not match:
        raise ValueError("Invalid cell reference")
    col = 0
    for letter in match[1]:
        col = col * 26 + ord(letter) - 64
    return int(match[2]), col - 1


def _text(element):
    # Rich text stores one t per run. Ignore phonetic annotations.
    if element is None:
        return None
    return element.findtext("{*}t", "") + "".join(
        t.text or "" for t in element.findall("{*}r/{*}t")
    )


def _value(cell, strings):
    kind = cell.get("t", "n")
    if kind == "inlineStr":
        return _text(cell.find("{*}is"))
    value = cell.findtext("{*}v")
    if not value:
        return None
    if kind == "s":
        idx = int(value)
        if not 0 <= idx < len(strings):
            raise ValueError("Invalid shared string index")
        return strings[idx]
    if kind == "n":
        number = float(value)
        if not math.isfinite(number):
            raise ValueError("Invalid numeric value")
        return int(number) if number.is_integer() else number
    return value


def _bounds(archive, name, sheet, rels, cells):
    required = _HEADERS[name]
    for part in sheet.findall("{*}tableParts/{*}tablePart"):
        table = ET.fromstring(archive.read(rels[_rel_id(part)]))
        start, end = table.attrib["ref"].split(":")
        header, left = _address(start)
        last, right = _address(end)
        row = cells.get(header, {})
        if required <= {v for i, v in row.items() if left <= i <= right}:
            if last > max(cells):
                raise ValueError(f"Incomplete table in {name}")
            totals = int(table.get("totalsRowCount", 0))
            # Some writers append records without extending the table definition.
            # Include contiguous keyed rows, but leave totals and footnotes alone.
            keys = [i for i, label in row.items() if label in required]
            while not totals and last + 1 in cells:
                if sum(cells[last + 1].get(i) is not None for i in keys) < 2:
                    break
                last += 1
            return header, left, right, last - totals
    for n, row in cells.items():
        if required <= set(row.values()):
            columns = [i for i, value in row.items() if value]
            return n, min(columns), max(columns), max(cells)
    raise ValueError(f"Missing table header in {name}")


def _sheet(archive, part, name, strings):
    sheet = ET.fromstring(archive.read(part))
    rels = _relationships(archive, part)
    cells, targets = {}, {}
    for row in sheet.findall("{*}sheetData/{*}row"):
        for cell in row.findall("{*}c"):
            n, col = _address(cell.attrib["r"])
            value = _value(cell, strings)
            formula = cell.findtext("{*}f")
            if formula and (match := _HYPERLINK.fullmatch(formula)):
                target = match[1].replace('""', '"')
                targets[n, col] = target
                value = (match[2] or "").replace('""', '"') or value or target
            cells.setdefault(n, {})[col] = value

    for link in sheet.findall("{*}hyperlinks/{*}hyperlink"):
        n, col = _address(link.attrib["ref"].split(":")[0])
        target = rels.get(_rel_id(link), "")
        if link.get("location"):
            target += "#" + link.get("location")
        if target:
            targets[n, col] = target
            if cells.get(n, {}).get(col) is None:
                cells.setdefault(n, {})[col] = link.get("display") or target

    header, left, right, last = _bounds(archive, name, sheet, rels, cells)
    if header > 100 or right - left > 256 or right < left:
        raise ValueError(f"Unexpected table dimensions in {name}")

    def values(n):
        row = cells.get(n, {})
        return [row.get(i) for i in range(left, right + 1)]

    headers = values(header)
    if not all(isinstance(h, str) and h for h in headers) or len(set(headers)) != len(headers):
        raise ValueError(f"Invalid column names in {name}")
    rows, links = [], {}
    for n in sorted(cells):
        if header < n <= last:
            data = values(n)
            if all(value is None for value in data):
                continue
            for i in range(len(data)):
                if target := targets.get((n, i + left)):
                    links[f"{len(rows)}:{i}"] = target
            rows.append(data)
    if not rows:
        raise ValueError(f"Empty table in {name}")
    notes = [values(n) for n in range(1, header)]
    return dict(name=name, headers=headers, rows=rows, links=links, notes=notes)


def read_workbook(data: bytes) -> list[dict]:
    """Return rows and zero-based link coordinates. Reject a partial save as a whole."""
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            if sum(p.file_size for p in archive.infolist()) > 64 * 1024 * 1024:
                raise ValueError("Workbook exceeds 64 MiB when expanded")
            part = "xl/workbook.xml"
            book = ET.fromstring(archive.read(part))
            rels = _relationships(archive, part)
            strings = []
            if "xl/sharedStrings.xml" in archive.namelist():
                shared = ET.fromstring(archive.read("xl/sharedStrings.xml"))
                strings = [_text(si) for si in shared.findall("{*}si")]
            sheets = []
            for tab in book.findall("{*}sheets/{*}sheet"):
                name = tab.attrib["name"]
                if name in _HEADERS:
                    sheets.append(_sheet(archive, rels[_rel_id(tab)], name, strings))
            if len(sheets) != len(_HEADERS) or {s["name"] for s in sheets} != _HEADERS.keys():
                raise ValueError("The six Shero worksheets are required")
            return sheets
    except (zipfile.BadZipFile, ET.ParseError, KeyError, EOFError) as exc:
        raise ValueError("Unreadable or incomplete workbook") from exc
