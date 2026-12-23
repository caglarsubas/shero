import assert from "node:assert/strict";
import { exactWork, deployment, orders } from "./benchmark-proposal";
import { collectTeams, verifyCounts } from "./benchmark-standby";
import { safeguards, tolerance } from "./claimant-control";
import { horizons } from "./claimant-model";
import {
  panels,
  primary,
  references,
  arms,
  six,
  type Row,
  type Panel,
  type Result,
} from "./claimant-panels";
import { followUp } from "./continuous-trial";
import { teamsPerBlock, minutesPerPair } from "./continuous-workload";
import { teamSize } from "./shared-types";
import { seed } from "./simulate";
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
  r: Pick<Result, "counts" | "arm">,
  base: Counts,
  pace: boolean,
  probe = r.arm === primary || r.arm === "joint",
) {
  const { arm, counts: c } = r;
  verifyCounts(c, base);
  assert.equal(c.replays, pace && probe ? c.swaps : 0);
  for (const k of horizons) {
    const a = c[`${k}Before`],
      b = c[`${k}After`];
    assert(a <= c.replays && b <= c.replays);
    assert.equal(b - a, c[`${k}Gained`] - c[`${k}Lost`]);
  }
  if (arm !== "joint" && !safeguards.some((a) => a === arm)) {
    assert.equal(c.swaps + c.unrestricted + c.menus + c.peopleFunded, 0);
    return;
  }
  assert.equal(c.peopleRemoved, 0);
  assert.equal(c.peopleFunded - c.peopleBefore, c.peopleAdded);
  assert.equal(c.bothPossible, c.bothFunded + c.locked);
  assert(
    c.bothFunded >= c.bothBefore &&
      c.bothFunded <= Math.min(c.laterCovered, c.limitedCovered),
  );
  assert.equal(c.laterCovered, c.laterFunded);
  assert.equal(c.limitedCovered, c.limitedFunded);
  assert(
    c.swaps <= c.withOptions &&
      c.swapsApproved <= c.swaps &&
      c.swapsMet <= c.swapsApproved &&
      c.swapsRecovered <= c.swapsApproved,
  );
  assert.equal(c.downBand, c.selectedDownBand);
  assert.equal(
    c.unrestricted,
    c.lowerBand + c.wideGap + c.onlyProbability + c.passBoth,
  );
  assert(
    c.onlyProbability <= c.probabilityDrop &&
      c.probabilityDrop <= c.unrestricted,
  );
  if (arm === "joint") {
    assert.equal(c.unrestricted, c.swaps);
    assert.equal(c.probabilityDrop, c.selectedDrop);
  } else assert.equal(c.claimDisplaced, 0);
  if (arm === "comparable" || arm === primary)
    assert.equal(c.selectedDownBand + c.selectedWide, 0);
  if (arm === "probability" || arm === primary) {
    assert.equal(c.selectedDrop, 0);
    for (const k of ["Now", "Next", "Four", "End"] as const)
      assert(c[`original${k}`] <= c[`alternative${k}`]);
  }
}
export function summarize(panel: Panel, teams: Row[]) {
  if (!Object.hasOwn(panels, panel)) throw new Error("INVALID_CLAIMANT_PANEL");
  const d = panels[panel],
    perTeam = 12 + 2 * d.activeWeeks;
  assert.equal(teams.length * teamSize, d.pools);
  for (const [i, t] of teams.entries()) {
    assert.equal(t.first, d.first + i * teamSize);
    assert.deepEqual(
      t.raw.map((r) => r.arm),
      ["firstDispatch", ...six],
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
      (r) => r.arm === "firstDispatch" || six.some((a) => r.arm === a),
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
    sameSix: identicalTeams<Counts>(teams, primary, references),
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
  if (!Object.hasOwn(panels, panel)) throw new Error("INVALID_CLAIMANT_PANEL");
  return collectTeams<Row>(
    panels[panel],
    panel,
    new URL("./claimant-panels.ts", import.meta.url),
  );
}
if (import.meta.main) {
  const panel = process.argv[2] as Panel;
  console.log(JSON.stringify(summarize(panel, await collect(panel)), null, 2));
}
