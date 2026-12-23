import assert from "node:assert/strict";
import { exactWork, deployment, orders } from "./benchmark-proposal";
import { collectTeams } from "./benchmark-standby";
import { audit as auditPrevious } from "./benchmark-claimant";
import { audit as auditPaired } from "./benchmark-paired";
import { decisions, emptyDecisions } from "./selective-control";
import { design as settings } from "./selective-model";
import { cells } from "./paired-model";
import { tolerance } from "./claimant-control";
import { horizons } from "./claimant-model";
import {
  panels,
  primary,
  references,
  arms,
  eight,
  type Row,
  type Panel,
  type Result,
} from "./selective-panels";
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
  if (
    arm !== "nominee" &&
    arm !== "selectedNet" &&
    arm !== "lossCap" &&
    arm !== "selective"
  ) {
    auditPaired({ arm, counts: c }, base, pace);
    for (const key of Object.keys(emptyDecisions()) as (keyof ReturnType<
      typeof emptyDecisions
    >)[])
      assert.equal(c[key], 0);
    return;
  }
  auditPrevious({ arm: "comparable", counts: c }, base, pace, true);
  assert.equal(c.swaps, c.acceptCount);
  assert.equal(c.swaps, sum(cells.map((cell) => c[`${cell}Accepted`])));
  const nominated = sum(cells.map((cell) => c[`${cell}Nominated`]));
  assert(nominated <= c.eligibleComparisons);
  assert.equal(nominated, sum(decisions.map((r) => c[`${r}Count`])));
  if (arm === "nominee") assert.equal(c.swaps, nominated);
  if (arm === "selectedNet") assert.equal(c.riskCount, 0);
  if (arm !== "selective") assert.equal(c.sparseCount + c.uncertainCount, 0);
  for (const cell of cells)
    assert(c[`${cell}Accepted`] <= c[`${cell}Nominated`]);
  for (const r of decisions) {
    const n = c[`${r}Count`],
      replays = c[`${r}Replays`],
      predicted = c[`${r}ExpectedLoss`];
    assert(n >= 0 && predicted >= 0 && predicted <= n);
    assert.equal(replays, pace && (r === "accept" || arm === primary) ? n : 0);
    assert(c[`${r}NowLoss`] + c[`${r}NowGain`] <= replays);
    assert(c[`${r}FourLoss`] + c[`${r}FourGain`] <= replays);
    if (
      r === "uncertain" ||
      r === "sparse" ||
      (r === "accept" && (arm === "lossCap" || arm === primary))
    )
      assert(predicted <= settings.pointLimit * n + 1e-9);
  }
  assert.equal(c.acceptNowLoss, c.nowLost);
  assert.equal(c.acceptNowGain, c.nowGained);
  assert.equal(c.acceptFourLoss, c.fourLost);
  assert.equal(c.acceptFourGain, c.fourGained);
}
export function summarize(panel: Panel, teams: Row[]) {
  if (!Object.hasOwn(panels, panel)) throw new Error("INVALID_SELECTIVE_PANEL");
  const d = panels[panel],
    perTeam = 12 + 2 * d.activeWeeks;
  assert.equal(teams.length * teamSize, d.pools);
  for (const [i, t] of teams.entries()) {
    assert.equal(t.first, d.first + i * teamSize);
    assert.deepEqual(
      t.raw.map((r) => r.arm),
      ["firstDispatch", ...eight],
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
      (r) => r.arm === "firstDispatch" || eight.some((a) => r.arm === a),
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
    pointLimit: settings.pointLimit,
    minTeams: settings.minTeams,
    upperLimit: settings.upperLimit,
    alpha: settings.alpha,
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
    sameEight: identicalTeams<Counts>(teams, primary, references),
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
  if (!Object.hasOwn(panels, panel)) throw new Error("INVALID_SELECTIVE_PANEL");
  return collectTeams<Row>(
    panels[panel],
    panel,
    new URL("./selective-panels.ts", import.meta.url),
  );
}
if (import.meta.main) {
  const panel = process.argv[2] as Panel;
  console.log(JSON.stringify(summarize(panel, await collect(panel)), null, 2));
}
