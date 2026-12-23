"""Reconcile the Markdown audit with the local Revision 7 sources without writing them."""
from collections import Counter, defaultdict
from hashlib import sha256
from io import BytesIO
from pathlib import Path
import re
import openpyxl

HERE = Path(__file__).resolve().parent
DOCS = HERE.parent
BOOK = DOCS / "Shero_Capabilities.xlsx"
# Original R7 inventory audit, before the five science references were annotated.
ORIGINAL = "06eaa9ab54d16313f3d563309ad6d30e4025f08fd52d34eaedab06c88d75cb98"
ANNOTATED = "351a4785f74799e514aa3a21032fd87e108294158e84bad8394c4c5768a1edfc"
PRIORITIES = "f2a798fc7d40c790f174540da1dbe832629e98845a0f3d8e35f2d51a10b9ff30"
EXPECTED = "1a5c99a8b81a31d92f1933bf383af6096559799a115fa3e01c4e7e778386581e"


def check(condition, context):
    if not condition:
        raise ValueError(context)


def verify_science_references(features, order, coverage, journeys):
    """Reconcile RS annotations against the blueprint and primary journey links."""
    blueprint = (DOCS / "Shero_Technical_Blueprint.md").read_text()
    contracts = re.findall(r"^\| (RS-\d+) \| ([^|]+) \| ([^|]+) \|$", blueprint, re.M)
    expected = {f"RS-{i:02}" for i in range(1, 6)}
    check(len(contracts) == 5 and {r[0] for r in contracts} == expected, "RS contracts")
    capabilities, decisions = defaultdict(set), defaultdict(set)
    for ref, parents, entries in contracts:
        for key in parents.split(", "):
            decisions[key].add(ref)
        for token in entries.split(", "):
            head, _, end = token.removeprefix("CAP-").partition("–")
            for n in range(int(head), int(end or head) + 1):
                capabilities[f"CAP-{n:03}"].add(ref)

    def tags(text):
        return set(re.findall(r"RS-\d+", str(text)))

    book_caps = {r[11]: tags(r[3]) for r in features if tags(r[3])}
    book_parents = {r[1]: tags(r[5]) for r in order if tags(r[5])}
    primary = [(r[3], tags(r[9])) for r in coverage if tags(r[9])]
    check(book_caps == capabilities and len(capabilities) == 52, "RS feature tags")
    check(book_parents == decisions and len(decisions) == 25, "RS parent tags")
    check(len(primary) == 52 and dict(primary) == capabilities and
          all(r[2] == "Primary" for r in coverage if tags(r[9])), "RS coverage tags")
    touched = {r[12] for r in features if r[11] in capabilities}
    notes = {r[0] for r in journeys if tags(r[10])}
    check(touched == notes and len(touched) == 10, "RS journey set")
    check(all(tags(r[10]) <= expected for r in journeys), "unknown RS journey note")
    print("RS-01 to RS-05 reconciled across 52 features, 25 decisions and 10 journeys.")


def verify_priorities(source, features, parents):
    """Match the extra checks in G to the Development Order, independently of parent ranks."""
    checks = re.findall(r"^\| \*\*(\d\d) · ([^*]+)\*\* · Rank (\d+) \| ([^|]+) \|", source, re.M)
    check([int(x[0]) for x in checks] == list(range(1, 26)), "science check order")
    keys = {x[1] for x in checks}
    annotated = {k for k, row in parents.items() if re.search(r"RS-\d+", row[5] or "")}
    check(len(keys) == 25 and keys == annotated, "science check parents")
    for key, row in parents.items():
        check((row[6] or "").count("Science check ") == int(key in keys), key)
    for number, key, rank, scope in checks:
        refs, ids, journeys, effort = scope.split(" · ")
        row = parents[key]
        marker = f"\nScience check {number} of 25 · {effort.lower()}\n"
        before, sep, after = (row[6] or "").partition(marker)
        check(row[0] == int(rank) and before.strip() and sep and after.strip(), (key, "rationale"))
        check(set(refs.split(" and ")) == set(re.findall(r"RS-\d+", row[5])), (key, "contracts"))
        items = [f for f in features if f[5] == key and re.search(r"RS-\d+", f[3] or "")]
        check(sorted(ids.split(", ")) == sorted(f[11] for f in items), (key, "scope"))
        check(sorted(journeys.split(", ")) == sorted({f[12] for f in items}), (key, "journeys"))
    print("Science checks 01–25 match the ranks, rationale markers, effort, contracts, CAPs and journeys.")


def load():
    content = BOOK.read_bytes()
    digest = sha256(content).hexdigest()
    wb = openpyxl.load_workbook(BytesIO(content), data_only=True, read_only=True)
    features = list(wb["Shero features"].values)[1:]
    order = list(wb["Development order"].values)[1:]
    coverage = list(wb["Journey coverage"].values)[6:]
    journey_sheet = list(wb["Customer journeys"].values)
    map_sheet = list(wb["Roadmap-Capability Mapping"].values)
    journeys = journey_sheet[6:]
    mapping = map_sheet[6:]
    wb.close()
    source = (DOCS / "Shero_Revision_7_Development_Order.md").read_text()
    ranked = [[s.strip() for s in line.split("|")[1:6]]
              for line in source.splitlines() if re.match(r"^\| \d+ \|", line)]
    check(len(ranked) == len(order) == len(mapping) == 88, "decision count")
    parents = {r[1]: r for r in order}
    check(len(parents) == 88, "repeated parent")
    for i, (rank, _, key, title, status) in enumerate(ranked, 1):
        check(int(rank) == i and parents[key][:4] == (i, key, title, status), key)
    check({row[2] for row in ranked} == set(parents), "rank IDs")
    road = (DOCS / "Shero_Product_Roadmap.md").read_text()
    check({k for k in parents if k not in road} == {"BASE-02", "BASE-03"}
          and "BASE-01 through BASE-04" in road, "review roadmap references")
    journey_doc = (DOCS / "Shero_Customer_Journeys.md").read_text()
    names = dict(re.findall(r"^## (J\d\d) · (.*)$", journey_doc, re.M))
    check(len(names) == len(journeys) == 15 and
          names == {r[0]: r[1] for r in journeys}, "journey headings")
    items = {r[11]: r for r in features}
    check(len(items) == len(features) == 262 and
          set(items) == {f"CAP-{i:03}" for i in range(1, 263)}, "CAP IDs")
    check({r[5] for r in features} == set(parents), "missing parent")
    first, extra = Counter(), defaultdict(list)
    seen = set()
    for j, name, role, cap, label, status, rank, key, title, _ in coverage:
        f = items[cap]
        check((j, cap) not in seen and names[j] == name and
              (label, status, rank, key) == (f[1], f[2], f[6], f[5]) and
              parents[key][2] == title and parents[key][0] == rank, (cap, j))
        seen.add((j, cap))
        if role == "Primary":
            check(j == f[12], cap)
            first[cap] += 1
        else:
            check(role == "Supporting" and j != f[12], cap)
            extra[cap].append(j)
    check(first == Counter(items.keys()) and len(seen) == 415, "journey coverage")

    def tally(rows):
        c = Counter(r[2] for r in rows)
        return (len(rows), c["Built locally"], c["Partial locally"] + c["In progress"],
                c["Simulated"], sum(c[k] for k in ("Pilot plan", "Future option",
                                                   "Planned", "Research only", "Proposed")))

    check(tally(features) == (262, 75, 4, 11, 172), "status totals")
    totals = (*tally(features), 75 / len(features))
    check(journey_sheet[3][:10] == (len(journeys), len(first), 0, *totals, len(seen) - len(first)),
          "journey summary")
    check(map_sheet[3][:10] == (len(parents), None, 0, *totals, 0), "mapping summary")
    check({m[1] for m in mapping} == set(parents), "mapping IDs")
    for m in mapping:
        check(parents[m[1]][:3] == m[:3] and
              tally([r for r in features if r[5] == m[1]]) == m[3:8], m[1])
    for j in journeys:
        check(tally([r for r in features if r[12] == j[0]]) == j[3:8] and
              sum(j[0] in js for js in extra.values()) == j[9], j[0])
    verify_science_references(features, order, coverage, journeys)
    verify_priorities(source, features, parents)
    check(digest == EXPECTED, f"Workbook changed. Reassess row meanings. SHA256 {digest}")
    return {f[11]: [str(n), f[11], f[1], f[5], str(f[6]), f[12],
                    ", ".join(sorted(extra[f[11]])) or "—", f[2]]
            for n, f in enumerate(features, 1)}


def verify_references():
    """Check the documented fixtures and references, without executing app behavior."""
    order = (DOCS / "Shero_Revision_7_Development_Order.md").read_text()
    matrix = order.split("| My choice / their choice")[1].split("\n\n")[0]
    choices = [set(), {"Clarify"}, {"Reply"}, {"Clarify", "Reply"}]
    names = {frozenset(c): n for c, n in zip(choices, ("None", "Clarify", "Reply", "Both"))}
    cells = [[x.strip() for x in r.split("|")[2:-1]] for r in matrix.splitlines()[2:]]
    expected = [[names[frozenset(a & b)] for b in choices] for a in choices]
    check(cells == expected, "Revision 7 grants differ")
    allowed = sum(len(a & b) for a in choices for b in choices) * 2
    check(allowed == 16 and len(cells)**2 * 4 - allowed == 48, "permission totals")
    ids = set()
    external = set()
    links = 0
    for doc in HERE.glob("*.md"):
        body = doc.read_text()
        if doc.name in ("interview.md", "nosy.md", "outcomes.md"):
            for case in re.findall(r"^\| ([ICRO]\d+) (?:·|\|)", body, re.M):
                check(case not in ids, case)
                ids.add(case)
        for href in re.findall(r"\]\(([^)]+)\)", body):
            if href.startswith("https://"):
                external.add(href)
                continue
            path, _, anchor = href.partition("#")
            target = HERE / path if path else doc
            check(target.is_file(), href)
            if anchor:
                titles = re.findall(r"^#+ (.*)$", target.read_text(), re.M)
                check(anchor in {re.sub(r"[^\w -]", "", t.lower()).replace(" ", "-")
                                 for t in titles}, href)
            links += 1
    expected_ids = {f"{letter}{i:02}" for letter, last in (("I", 10), ("O", 9))
                    for i in range(1, last + 1)}
    expected_ids.update(f"{letter}{i}" for letter, last in (("R", 5), ("C", 8))
                        for i in range(1, last + 1))
    check(ids == expected_ids, "case IDs")
    register = (HERE / "evidence.md").read_text()
    check(external == set(re.findall(r"\]\((https://[^)]+)\)", register)), "source register")
    print(f"{links} local links checked. {len(external)} distinct study URLs in register.")
    print("32 case IDs. Permission matrix implies 16 allowed and 48 denied actions before other checks.")


def verify():
    rows = load()
    notes, classes, seen = set(), Counter(), set()
    evidence = (HERE / "evidence.md").read_text()
    keys = set(re.findall(r"^\| ([A-Z]\d+) ", evidence, re.M))
    for line in (HERE / "inventory.md").read_text().splitlines():
        if not re.match(r"^\| \d+ \|", line):
            continue
        cols = [s.strip() for s in line.split("|")[1:-1]]
        cap = cols[1]
        check(len(cols) == 11 and cols[:8] == rows[cap] and cap not in seen, cap)
        category, refs, note = cols[8:]
        check(category in ("E", "H", "G", "O") and note and note not in notes, cap)
        check((refs == "—" and category != "E") or set(refs.split(",")) <= keys, cap)
        classes[category] += 1
        seen.add(cap)
        notes.add(note)
    check(seen == set(rows), "missing audit rows")
    check(classes == Counter(E=5, G=106, H=53, O=98), "review category totals")
    print("262 distinct assessments, 88 ranked decisions, 15 journeys, 262 primary + 153 supporting.")
    print("Status totals and SHA256 match.", dict(classes))
    verify_references()


if __name__ == "__main__":
    verify()
