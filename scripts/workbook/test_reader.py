"""Run with python3 -B -m unittest discover -s scripts/workbook."""

import json
import unittest
from pathlib import Path
from unittest.mock import Mock

if __package__:
    from .reader import _sheet, read_workbook
else:
    from reader import _sheet, read_workbook


BOOK = Path(__file__).resolve().parents[2] / "resources/docs/Shero_Capabilities.xlsx"


class ReaderTest(unittest.TestCase):
    def test_live_inventory(self):
        sheets = {s["name"]: s for s in read_workbook(BOOK.read_bytes())}
        json.dumps(sheets, allow_nan=False)
        self.assertEqual(len(sheets), 6)
        for sheet in sheets.values():
            self.assertTrue(sheet["rows"])
            self.assertTrue(all(len(row) == len(sheet["headers"]) for row in sheet["rows"]))
            for key in sheet["links"]:
                row, col = map(int, key.split(":"))
                self.assertTrue(sheet["rows"][row][col])
        self.assertTrue(sheets["Rival comparison"]["links"])
        self.assertTrue(sheets["Customer journeys"]["notes"])

    def test_interrupted_save(self):
        with self.assertRaises(ValueError):
            read_workbook(BOOK.read_bytes()[:1000])

    def fixture(self, table=None):
        # Sparse cells, shifted header, out-of-order records, mixed cell encodings.
        path = "xl/worksheets/report.xml"
        files = {
            path: """<worksheet xmlns:r="urn:relationships">
              <sheetData>
                <row><c r="B1" t="str"><v>Summary</v></c></row>
                <row>
                  <c r="B2" t="s"><v>0</v></c>
                  <c r="C2" t="str"><v>Member goal</v></c>
                  <c r="D2" t="str"><v>Main steps</v></c>
                  <c r="E2" t="str"><v>Total</v></c>
                  <c r="F2" t="str"><v>Progress</v></c>
                </row>
                <row>
                  <c r="B4" t="str"><v>J02</v></c>
                  <c r="C4" t="str"><v>Try again</v></c>
                  <c r="F4" t="n"><f>E4/5</f><v>0</v></c>
                </row>
                <row>
                  <c r="B3" t="inlineStr"><is><r><t>J0</t></r><r><t>1</t></r></is></c>
                  <c r="C3" t="str"><f>HYPERLINK("guide.md","Read ""guide""&quot;)</f></c>
                  <c r="D3"><f>INDEX(A1:A2,1)</f><v/></c>
                  <c r="E3"><v>2</v></c>
                  <c r="F3"><f>E3/5</f><v>0.4</v></c>
                </row>
              </sheetData>
              <hyperlinks><hyperlink ref="C4" r:id="link"/></hyperlinks>
              """
            + ('<tableParts><tablePart r:id="table"/></tableParts>' if table else "")
            + "</worksheet>",
            "xl/worksheets/_rels/report.xml.rels": """<Relationships>
                 <Relationship Id="table" Target="../tables/example.xml"/>
                 <Relationship Id="link" Target="https://example.org/" TargetMode="External"/>
              </Relationships>""",
            "xl/tables/example.xml": f'<table ref="{table}"/>',
        }
        archive = Mock()
        archive.read.side_effect = files.__getitem__
        archive.namelist.return_value = files.keys()
        return _sheet(archive, path, "Customer journeys", ["Journey ID"])

    def test_link_labels_and_missing_formula_cache(self):
        for bounds in ["B2:F4", "B2:F3", None]:
            with self.subTest(bounds=bounds):
                result = self.fixture(bounds)
                self.assertEqual(result["notes"], [["Summary", None, None, None, None]])
                self.assertEqual(
                    result["rows"],
                    [
                        ["J01", 'Read "guide"', None, 2, 0.4],
                        ["J02", "Try again", None, None, 0],
                    ],
                )
                self.assertEqual(
                    result["links"], {"0:1": "guide.md", "1:1": "https://example.org/"}
                )

    def test_incomplete_table(self):
        with self.assertRaisesRegex(ValueError, "Incomplete table"):
            self.fixture("B2:F5")


if __name__ == "__main__":
    unittest.main()
