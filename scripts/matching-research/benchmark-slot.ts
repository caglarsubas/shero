import assert from "node:assert/strict";
import { batches } from "./benchmark-slot-fit";
import { followUp } from "./continuous-trial";
import { minutesPerPair, teamsPerBlock } from "./continuous-workload";
import type { Panel } from "./screened-panels";
import { teamSize } from "./shared-types";
import { design, loadModel, modes, validate, type Model } from "./slot-model";
import {
  active,
  combine,
  diagnostics,
  names,
  type Replay,
  type Row,
} from "./slot-panels";
import { panels, range, type Block } from "./slot-references";
import { compare, fixed, primary, timing } from "./slot-work";

export async function collect(panel: Panel) {
  const d = panels[panel];
  if (!Object.hasOwn(panels, panel)) throw Error("INVALID_SLOT_PANEL");
  const step = d.activeWeeks === 52 ? 128 : 256;
  const previous = await batches<Block>(
    "./slot-references.ts",
    panel,
    d.first,
    d.pools,
    step,
  );
  const controls = await batches<Replay>(
    "./slot-panels.ts",
    panel,
    d.first,
    d.pools,
    step * 2,
  );
  return { previous, controls };
}
export function audit(row: Row, activeWeeks: number) {
  assert.equal(row.runs.length, names.length);
  const end = activeWeeks + followUp;
  const allowance = 12 + 2 * activeWeeks;
  const entrants = row.people.filter(([w]) => w < activeWeeks).length;
  const mature = row.people.filter(
    ([w]) => w >= activeWeeks && w + 4 <= end,
  ).length;
  assert(
    row.people.every(
      ([w, s]) =>
        Number.isInteger(w) && w >= 0 && w < end && (s === 0 || s === 1),
    ),
  );
  for (const [i, { counts, first }] of row.runs.entries()) {
    assert.equal(counts.people, entrants);
    assert.equal(counts.followUpMature, mature);
    assert.equal(counts.people + counts.followUpPeople, row.people.length);
    assert.equal(first.length, row.people.length);
    assert(
      i
        ? counts.minutes > 0 && counts.minutes <= allowance
        : counts.minutes === 0,
    );
    let offered = 0;
    for (let j = 0; j < first.length; j++) {
      const t = first[j],
        w = row.people[j][0];
      assert(t === -1 || (Number.isInteger(t) && t >= w && t < end));
      offered += +(w < activeWeeks && t >= w && t < w + 4);
    }
    assert.equal(counts.offered28, offered);
  }
}
export function join(
  panel: Panel,
  previous: Block[],
  controls: Replay[],
  model: Model = loadModel(),
) {
  validate(model);
  const d = range(panel, previous[0]?.id, previous.length * teamSize);
  assert.equal(previous.length * teamSize, d.pools);
  assert.equal(previous.length, controls.length);
  const rows = previous.map((t, i) => {
    assert.equal(t.id, d.first + i * teamSize);
    const row = combine(t, controls[i], model);
    audit(row, d.activeWeeks);
    return row;
  });
  return { d, rows };
}
export function summarize(
  panel: Panel,
  previous: Block[],
  controls: Replay[],
  model: Model = loadModel(),
) {
  const { d, rows } = join(panel, previous, controls, model);
  const weeks = d.activeWeeks;
  const pairs = (basis: "outreach" | "combined") =>
    active.slice(0, -1).map((k) => {
      const arms = [k, primary] as const;
      return compare(rows, weeks, arms, fixed(rows, arms, basis), basis);
    });
  const on = fixed(rows, diagnostics);
  return {
    panel,
    ...d,
    teamSize,
    teamsPerBlock,
    followUp,
    minutesPerPair,
    allowance: 12 + 2 * weeks,
    design: design.version,
    funding:
      "Identical teams within every 32-team block, maximizing count at identical realized minutes. Ordinary service otherwise.",
    shared: compare(rows, weeks, active, fixed(rows, active)),
    pairs: pairs("outreach"),
    combined: pairs("combined"),
    prospective: compare(
      rows,
      weeks,
      active,
      rows.map(() => true),
      "prospective",
    ),
    controls: compare(rows, weeks, diagnostics, on),
    versusRetain: Object.fromEntries(
      modes.map((k) => [k, timing(rows, on, weeks, "screened", k)]),
    ),
  };
}
if (import.meta.main) {
  const panel = process.argv[2] as Panel;
  const model = loadModel();
  const { previous, controls } = await collect(panel);
  console.log(
    JSON.stringify(summarize(panel, previous, controls, model), null, 2),
  );
}
