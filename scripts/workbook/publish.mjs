// Materialize a trusted publication plan in a private candidate workbook.
// User text is written only as string values. Formula templates come from the
// existing tables, never the submission or the model's explanation.
import fs from "node:fs/promises";
import assert from "node:assert/strict";
import { FileBlob, SpreadsheetFile, Workbook } from "@oai/artifact-tool";

const [input, output, planFile] = process.argv.slice(2);
const plan = JSON.parse(await fs.readFile(planFile, "utf8"));
const source = await SpreadsheetFile.importXlsx(await FileBlob.load(input));
const proto = source.toProto();
const tables = new Map();
const letter = (n) => source.utils.columnToLetter(n);
const audit = ["Added by", "Added at (UTC)", "Proposal ID", "Approved by", "Approved at (UTC)"];
const key = (cell) => cell.address.replace(/\d+$/, "");
const address = (col, row) => col + String(row);
const cellFor = (row, col) => row.cells.find((c) => key(c) === col);
const valueCell = (col, row, value, styleIndex) => ({
  address: address(col, row), styleIndex, dataType: typeof value === "number" ? 5 : 3,
  value: String(value), paragraphs: [],
});

for (const sheet of proto.sheets) {
  const change = plan.tables[sheet.name];
  if (!change) continue;
  assert.equal(sheet.tables.length, 1);
  const table = sheet.tables[0];
  const [, start, right, last] = /^A(\d+):([A-Z]+)(\d+)$/.exec(table.ref);
  const header = Number(start), end = Number(last);
  assert.equal(end - header, change.count);
  assert.equal(letter(table.columns.length), right);
  assert.equal(table.totalsRowCount || 0, 0);
  const next = end + Number(Boolean(change.row));
  tables.set(sheet.name, {sheet, table, header, end, next, change});
}
assert.equal(tables.size, 6);

// Extend only ranges ending at the old boundary of a growing table. Preserve
// anchors and labels, including local summaries and cross-sheet references.
function extend(formula, name) {
  if (!formula || /^=?HYPERLINK\(/i.test(formula)) return formula;
  return formula.replace(/(?:(?:'([^']+)')!)?(\$?[A-Z]{1,3}\$?)(\d+):(\$?[A-Z]{1,3}\$?)(\d+)\b/g,
    (text, owner, left, first, right, last) => {
      const t = tables.get(owner || name);
      if (!t || +last !== t.end || +first !== t.header + 1 || t.next === t.end) return text;
      return text.slice(0, -last.length) + t.next;
    });
}
function moveFormula(formula, from, to) {
  return formula.replace(/(\$?[A-Z]{1,3})(\d+)\b/g,
    (text, col, row) => +row === from ? address(col, to) : text);
}

for (const [name, {sheet, table, header, end, next, change}] of tables) {
  for (const row of sheet.rows) {
    for (const cell of row.cells) {
      if (cell.formula) cell.formula = extend(cell.formula, name);
    }
  }
  for (const group of sheet.conditionalFormattings) {
    for (const range of group.ranges) {
      if (range.endAddress === address(range.startAddress.replace(/\d+$/, ""), end))
        range.endAddress = range.endAddress.replace(/\d+$/, String(next));
    }
    for (const rule of group.rules)
      if (rule.formula) rule.formula = rule.formula.map((f) => extend(f, name));
  }
  for (const validation of sheet.dataValidations?.items || []) {
    validation.sqref = extend(validation.sqref, name);
    if (name === "Shero features" && validation.sqref.startsWith("M2:") && plan.journeys) {
      const ids = plan.journeys.join(",");
      validation.formula1 = ids.length <= 253 ? '"' + ids + '"'
        : 'INDIRECT("\'Customer journeys\'!$A$7:$A$' + tables.get("Customer journeys").next + '")';
    }
  }
  if (!change.row) continue;

  const heading = sheet.rows.find((r) => r.index === header);
  if (!table.columns.some((c) => c.name === audit[0])) {
    const width = table.columns.length;
    const style = cellFor(heading, letter(width)).styleIndex;
    assert(!sheet.rows.some((r) => r.cells.some((c) =>
      source.utils.letterToColumn(key(c)) > width && (c.value || c.formula))));
    for (const [i, name] of audit.entries()) {
      const n = width + i + 1;
      table.columns.push({ id: n, name });
      heading.cells.push(valueCell(letter(n), header, name, style));
      sheet.columns.push({min:n, max:n, width:[17, 25, 17, 19, 25][i], customWidth:true});
    }
  }
  assert.deepEqual(table.columns.slice(-audit.length).map((c) => c.name), audit);
  assert(!sheet.rows.some((r) => r.index === next && r.cells.some((c) => c.formula || c.value)));
  sheet.rows = sheet.rows.filter((r) => r.index !== next);

  // Coverage contains two different row templates. Only a primary assignment
  // can seed a new capability. Locate one by role even after a user sort.
  const template = sheet.rows.find((r) => r.index > header && r.index <= end &&
    (name !== "Journey coverage" || cellFor(r, "C")?.value === "Primary"));
  assert(template);
  const cells = [];
  const data = {...change.row, ...plan.audit};
  for (let i = 0; i < table.columns.length; i++) {
    const col = letter(i + 1), label = table.columns[i].name;
    const base = cellFor(template, col);
    const style = audit.includes(label) ? cellFor(template, change.style).styleIndex : base?.styleIndex;
    if (Object.hasOwn(data, label)) {
      const value = data[label];
      if (value !== null) cells.push(valueCell(col, next, value, style));
      continue;
    }
    assert(base?.formula && !/^=?HYPERLINK\(/i.test(base.formula), "Unexpected column " + label);
    const cell = {...base, address: address(col, next), formula: moveFormula(base.formula, template.index, next)};
    if (base.formulaRef) {
      assert.equal(base.formulaRef, base.address);
      cell.formulaRef = cell.address;
    }
    if (label === "Progress") {
      cell.formula = 'IF(D' + next + '=0,0,IF(SUM(E' + next + ':H' + next + ')<>D' + next +
        ',"Check",E' + next + '/D' + next + '))';
    }
    cells.push(cell);
  }
  sheet.rows.push({index:next, height:change.height, customHeight:true, cells});
  sheet.rows.sort((a,b) => a.index - b.index);
  table.ref = "A" + header + ":" + address(letter(table.columns.length), next);
  if (table.autoFilter) table.autoFilter.ref = table.ref;
}

// Imported formula caches belong to the old dimensions. Invalidate them
// before loading the edited snapshot, including copies from template rows.
for (const {sheet} of tables.values()) {
  for (const row of sheet.rows) {
    for (const cell of row.cells) {
      if (cell.formula && !/^=?HYPERLINK\(/i.test(cell.formula)) cell.value = undefined;
    }
  }
}
const wb = Workbook.load(proto);
for (const [name, {next, table, change}] of tables) {
  if (!change.row) continue;
  const sheet = wb.worksheets.getItem(name);
  for (const title of ["Added at (UTC)", "Approved at (UTC)"]) {
    const index = table.columns.findIndex((c) => c.name === title);
    sheet.getCell(next-1,index).setNumberFormat("yyyy-mm-dd hh:mm:ss");
  }
}
wb.recalculate();
await (await SpreadsheetFile.exportXlsx(wb)).save(output);
