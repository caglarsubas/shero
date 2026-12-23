import assert from "node:assert/strict";
import { exactWork, deployment, orders } from "./benchmark-proposal";
import { collectTeams } from "./benchmark-standby";
import { audit as auditPrevious } from "./benchmark-claimant";
import { emptyEffects } from "./paired-control";
import { cells } from "./paired-model";
import { tolerance } from "./claimant-control";
import { horizons } from "./claimant-model";
import {
  panels,
  primary,
  references,
  arms,
  seven,
  type Row,
  type Panel,
  type Result,
} from "./paired-panels";
import { followUp } from "./continuous-trial";
import { teamsPerBlock, minutesPerPair } from "./continuous-workload";
import { teamSize } from "./shared-types";
import { seed, sum } from "./simulate";
import { criteria, identicalTeams } from "./standby-work";
type Counts = Result["counts"];
const design = {
  primary,
  controls: references,
  same: references,
  joint: true,
  ...criteria,
};
const variants = arms.filter((a) => a !== "firstDispatch" && a !== primary);

export function audit(
  { arm, counts: c }: Pick<Result, "arm" | "counts">,
  base: Counts,
  pace: boolean,
) {
  const isPaired =
    arm === "paired" || arm === "pooledPair" || arm === "stacked";
  if (isPaired) {
    // Retains the incumbent and comparable-benefit guard of Experiment 24.
    auditPrevious({ arm: "comparable", counts: c }, base, pace, true);
    if (arm === "stacked") assert.equal(c.selectedDrop, 0);
  } else {
    auditPrevious({ arm, counts: c }, base, pace);
    for (const count of Object.keys(emptyEffects()) as (keyof ReturnType<
      typeof emptyEffects
    >)[])
      assert.equal(c[count], 0);
    return;
  }
  for (const k of cells) {
    const n = c[`${k}Selected`],
      g = c[`${k}ForecastGain`],
      l = c[`${k}ForecastLoss`];
    assert(c[`${k}Checked`] >= c[`${k}Passed`] && c[`${k}Passed`] >= n);
    assert(g >= l && l >= 0 && g + l <= n + 1e-12);
    assert(c[`${k}Gained`] + c[`${k}Lost`] <= n);
  }
  assert.equal(sum(cells.map((k) => c[`${k}Selected`])), c.swaps);
  assert.equal(sum(cells.map((k) => c[`${k}Gained`])), c.fourGained);
  assert.equal(sum(cells.map((k) => c[`${k}Lost`])), c.fourLost);
}
export function summarize(panel: Panel, teams: Row[]) {
  if (!Object.hasOwn(panels, panel)) throw new Error("INVALID_PAIRED_PANEL");
  const d = panels[panel],
    perTeam = 12 + 2 * d.activeWeeks;
  assert.equal(teams.length * teamSize, d.pools);
  for (const [i, t] of teams.entries()) {
    assert.equal(t.first, d.first + i * teamSize);
    assert.deepEqual(
      t.raw.map((r) => r.arm),
      ["firstDispatch", ...seven],
    );
    assert.deepEqual(
      t.paced.map((r) => r.arm),
      arms,
    );
    assert.deepEqual(t.raw[0], t.paced[0]);
    const base = t.raw[0].counts;
    assert.equal(base.repeated + base.recovered + base.minutes, 0);
    for (const r of t.raw) audit(r, base, false);
    for (const r of t.paced) {
      assert(r.counts.minutes <= perTeam);
      audit(r, base, true);
    }
  }
  const pared = teams.map((t) => ({
    first: t.first,
    raw: t.paced.filter(
      (r) => r.arm === "firstDispatch" || seven.some((a) => r.arm === a),
    ),
  }));
  return {
    synthetic: true,
    seed,
    panel,
    ...d,
    teamSize,
    teamsPerBlock,
    followUp,
    primary,
    orders,
    minutesPerPair,
    tolerance,
    horizons,
    prospective: {
      perTeam,
      allowance: perTeam * teams.length,
      ...deployment<Counts>(
        teams.map((t) => t.paced),
        primary,
        variants,
        criteria,
      ),
    },
    outreach: exactWork<Counts>(pared, "outreach", design),
    sameSeven: identicalTeams<Counts>(teams, primary, references),
    variants: exactWork<Counts>(
      teams.map((t) => ({ first: t.first, raw: t.paced })),
      "outreach",
      { primary, controls: variants, same: [], ...criteria },
    ),
    combined: exactWork<Counts>(pared, "combined", design),
    unpaced: exactWork<Counts>(teams, "outreach", design),
  };
}
export async function collect(panel: Panel) {
  if (!Object.hasOwn(panels, panel)) throw new Error("INVALID_PAIRED_PANEL");
  return collectTeams<Row>(
    panels[panel],
    panel,
    new URL("./paired-panels.ts", import.meta.url),
  );
}
if (import.meta.main) {
  const panel = process.argv[2] as Panel;
  console.log(JSON.stringify(summarize(panel, await collect(panel)), null, 2));
}
