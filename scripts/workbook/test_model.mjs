import { strict as assert } from "node:assert";
import { execFileSync } from "node:child_process";
import { test } from "node:test";
import { model, sheets } from "../../apps/web/workbook/model.ts";

// Load the saved workbook once. Only the in-memory test input is modified.
const snapshot = JSON.parse(
  execFileSync(
    "python3",
    [
      "-B",
      "-c",
      "from scripts.workbook.server import Workbook, BOOK; import sys; sys.stdout.buffer.write(Workbook(BOOK).snapshot()[2])",
    ],
    { maxBuffer: 16 * 1024 * 1024 },
  ),
);
const current = model(snapshot);

test("the primary relationships reconcile across all sheets", () => {
  assert.equal(current.incomplete, false);
  const { features, roadmap, journeys } = current.data;
  for (const records of [roadmap, journeys]) {
    assert.equal(
      records.reduce((n, r) => n + Number(r.values.Total), 0),
      features.length,
    );
    assert.equal(
      records.reduce((n, r) => n + Number(r.values.Built), 0),
      current.totals["Built locally"],
    );
  }
});

test("a status change overrides stale caches even after sorting", () => {
  const update = structuredClone(snapshot);
  const inputs = update.sheets.find((s) => s.name === sheets.features);
  const i = inputs.headers.indexOf("Status");
  const row = inputs.rows.reverse().find((r) => r[i] === "Built locally");
  const capId = row[inputs.headers.indexOf("Capability ID")];
  const cap = current.caps.get(capId).values;
  row[i] = "In progress";
  const next = model(update);
  assert.equal(
    next.totals["Built locally"],
    current.totals["Built locally"] - 1,
  );
  assert.equal(next.totals.Partial, current.totals.Partial + 1);
  for (const [tab, field] of [
    ["roadmap", "Roadmap ID"],
    ["journeys", "Primary journey"],
  ]) {
    const before = current.data[tab].find((r) => r.id === cap[field]).values;
    const after = next.data[tab].find((r) => r.id === cap[field]).values;
    assert.equal(Number(after.Built), Number(before.Built) - 1);
    assert.equal(
      Number(after.Progress),
      Number(after.Built) / Number(before.Total),
    );
  }
  for (const link of next.roles(capId))
    assert.equal(link.values.Status, "In progress");
});
