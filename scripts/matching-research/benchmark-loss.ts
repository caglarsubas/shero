import assert from "node:assert/strict";
import { batches } from "./benchmark-slot-fit";
import { minutesPerPair, teamsPerBlock } from "./continuous-workload";
import { followUp } from "./continuous-trial";
import type { Branch } from "./loss-branches";
import { arms, diagnostics, direct, headToHead, resolve } from "./loss-ledger";
import { loadModel, type Model, validate, design } from "./loss-model";
import { panels } from "./loss-references";
import { primary, modes } from "./loss-rule";
import { access, compare, funding, sensitivity, totals } from "./loss-work";
import type { Panel } from "./screened-panels";
import { teamSize } from "./shared-types";
import { loadModel as previous } from "./slot-model";
import { range, type Block } from "./slot-references";

export async function collect(panel: Panel) {
  if (!Object.hasOwn(panels, panel)) throw Error("INVALID_LOSS_PANEL");
  const d = panels[panel],
    step = d.activeWeeks === 52 ? 128 : 256;
  const old = await batches<Block>(
    "./loss-references.ts",
    panel,
    d.first,
    d.pools,
    step,
  );
  const controls = await batches<Branch>(
    "./loss-branches.ts",
    panel,
    d.first,
    d.pools,
    2 * step,
  );
  return { old, controls };
}
export function summarize(
  panel: Panel,
  old: Block[],
  controls: Branch[],
  model: Model = loadModel(),
) {
  const d = range(panel, old[0]?.id, old.length * teamSize, panels);
  validate(model);
  assert(old.length === controls.length && old.length * teamSize === d.pools);
  const prior = previous(),
    weeks = d.activeWeeks;
  const rows = old.map((b, i) => {
    assert.equal(b.id, d.first + teamSize * i);
    return resolve(b, controls[i], model, prior, weeks);
  });
  const common = funding(rows, arms),
    on = funding(rows, diagnostics);
  const pairs = (basis: "outreach" | "combined") =>
    arms.slice(0, -1).map((k) => {
      const policies = [k, primary] as const;
      return compare(
        rows,
        policies,
        weeks,
        funding(rows, policies, basis),
        basis,
      );
    });
  return {
    panel,
    ...d,
    teamSize,
    teamsPerBlock,
    minutesPerPair,
    followUp,
    design: design.version,
    trace: totals(rows.map((t) => t.trace)),
    shared: compare(rows, arms, weeks, common),
    sensitivity: sensitivity(rows, arms, common),
    pairs: pairs("outreach"),
    combined: pairs("combined"),
    prospective: compare(
      rows,
      arms,
      weeks,
      rows.map(() => true),
      "prospective",
    ),
    diagnostics: compare(rows, diagnostics, weeks, on),
    versusRetain: Object.fromEntries(
      modes.map((k) => [k, access(rows, on, weeks, "screened", k)]),
    ),
    direct: direct.slice(0, -1).map((k) => headToHead(rows, on, weeks, k)),
  };
}
if (import.meta.main) {
  const panel = process.argv[2] as Panel;
  const model = loadModel();
  const { old, controls } = await collect(panel);
  console.log(JSON.stringify(summarize(panel, old, controls, model), null, 2));
}
