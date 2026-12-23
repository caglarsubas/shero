import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { configuration } from "./arrival-panels";
import { audit } from "./benchmark-selective";
import { exactWork, orders } from "./benchmark-proposal";
import { loadModel as loadPrior } from "./claimant-model";
import { streamTeam } from "./continuous-trial";
import { loadModel as loadPaired } from "./paired-model";
import { file, loadModel, validateModel, type Model } from "./selective-model";
import {
  panels,
  policy,
  primary,
  type Panel,
  type Result,
} from "./selective-panels";
import { teamSize } from "./shared-types";
import { seed } from "./simulate";
import { criteria } from "./standby-work";

const reference = "initialEvidence";
type Counts = Result["counts"];
// Post-hoc sensitivity. Hold the fitted probabilities and eligibility rules
// fixed. Re-run both policies from the first week, including later decisions.
export function sensitivity(panel: Panel) {
  if (!Object.hasOwn(panels, panel)) throw new Error("INVALID_SELECTIVE_PANEL");
  const d = panels[panel],
    config = configuration(),
    prior = loadPrior(),
    paired = loadPaired(),
    expanded = loadModel();
  const initial: Model = {
    ...expanded,
    support: JSON.parse(readFileSync(file, "utf8")).initialSupport,
  };
  validateModel(initial);
  const rows = Array.from({ length: d.pools / teamSize }, (_, i) => {
    const first = d.first + i * teamSize,
      team = streamTeam(first, d, config.setup);
    const run = (arm: "firstDispatch" | typeof primary, model: Model) =>
      policy(team, d, arm, true, config, prior, paired, model);
    const base = run("firstDispatch", expanded),
      before = run(primary, initial),
      after = run(primary, expanded);
    for (const r of [before, after]) {
      audit(r, base.counts, true);
      assert(r.counts.minutes <= 12 + 2 * d.activeWeeks);
    }
    return { first, raw: [base, { ...before, arm: reference }, after] };
  });
  const work = exactWork<Counts>(rows, "outreach", {
    primary,
    controls: [reference],
    same: [reference],
    ...criteria,
  });
  const same = work.sameTeams[0];
  assert(same.feasible);
  return {
    panel,
    ...d,
    minutes: work.minutes,
    results: work.results,
    comparison: work.comparisons[0],
    same,
  };
}
export const samples = Object.keys(panels) as Panel[];
export async function report() {
  const run = promisify(execFile);
  const results = await Promise.all(
    samples.map(async (panel) => {
      const { stdout } = await run(process.execPath, [
        "--import",
        "tsx",
        fileURLToPath(import.meta.url),
        panel,
      ]);
      return JSON.parse(stdout) as ReturnType<typeof sensitivity>;
    }),
  );
  return { synthetic: true, seed, orders, primary, reference, results };
}
if (import.meta.main) {
  const panel = process.argv[2] as Panel | undefined;
  console.log(
    JSON.stringify(panel ? sensitivity(panel) : await report(), null, 2),
  );
}
