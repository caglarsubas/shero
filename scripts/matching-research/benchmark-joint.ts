import assert from "node:assert/strict";
import { totals } from "./benchmark-adaptive";
import { exactWork, deployment, orders } from "./benchmark-proposal";
import { verifyCounts, collectTeams } from "./benchmark-standby";
import { followUp } from "./continuous-trial";
import { teamsPerBlock, minutesPerPair } from "./continuous-workload";
import { methods } from "./joint-allocation";
import {
  primary,
  references,
  five,
  arms,
  panels,
  type Panel,
  type Row,
  type Result,
} from "./joint-panels";
import { teamSize } from "./shared-types";
import { seed } from "./simulate";
import { criteria, identicalTeams } from "./standby-work";

const variants = arms.filter((a) => a !== "firstDispatch" && a !== primary);
const design = {
  primary,
  controls: references,
  same: references,
  joint: true,
  ...criteria,
};
type Counts = Result["counts"];

export function summarize(panel: Panel, teams: Row[]) {
  if (!Object.hasOwn(panels, panel)) throw new Error("INVALID_JOINT_PANEL");
  const d = panels[panel],
    perTeam = 12 + 2 * d.activeWeeks;
  assert.equal(teams.length * teamSize, d.pools);
  for (const [i, t] of teams.entries()) {
    assert.equal(t.first, d.first + i * teamSize);
    assert.deepEqual(
      t.raw.map((r) => r.arm),
      ["firstDispatch", ...five],
    );
    assert.deepEqual(
      t.paced.map((r) => r.arm),
      arms,
    );
    assert.deepEqual(t.raw[0], t.paced[0]);
    assert(t.paced.every((r) => r.counts.minutes <= perTeam));
    const base = t.raw[0].counts;
    assert.equal(base.repeated + base.recovered + base.minutes, 0);
    assert.deepEqual(
      t.audit.map((a) => a.method),
      methods,
    );
    for (const { arm, counts: c } of [...t.raw, ...t.paced]) {
      verifyCounts(c, base);
      if (!methods.some((m) => m === arm)) {
        assert.equal(c.menus + c.swaps + c.peopleFunded, 0);
        continue;
      }
      assert.equal(
        c.peopleFunded - c.peopleBefore,
        c.peopleAdded - c.peopleRemoved,
      );
      assert.equal(c.bothFunded + c.locked, c.bothPossible);
      assert(
        c.bothBefore <= c.bothFunded &&
          c.bothFunded <= Math.min(c.laterCovered, c.limitedCovered),
      );
      assert(
        c.laterCovered <= c.laterPossible &&
          c.limitedCovered <= c.limitedPossible,
      );
      assert(
        c.swaps <= c.withOptions &&
          c.withOptions <= c.menus &&
          c.withOptions <= c.extraPartners,
      );
      assert(
        c.swapsApproved <= c.swaps &&
          c.swapsMet <= c.swapsApproved &&
          c.swapsRecovered <= Math.min(c.recovered, c.swapsApproved),
      );
      assert(c.resolved <= c.resolvable && c.resolvable <= c.topConflicts);
      assert(
        c.changedFunding <= c.changedOpenings &&
          c.changedOpenings <= d.activeWeeks,
      );
      assert(c.laterSeatsAdded >= 0 && c.limitedSeatsAdded >= 0);
      if (arm !== "pooled") assert.equal(c.peopleRemoved, 0);
      if (arm === "fixedPartners") assert.equal(c.swaps + c.resolved, 0);
      if (arm === "repair")
        assert(c.changedOpenings >= c.bothFunded - c.bothBefore);
    }
    for (const audit of t.audit) {
      const c = t.paced.find((t) => t.arm === audit.method)?.counts;
      assert(
        c &&
          audit.added.people <= c.peopleAdded &&
          audit.removed.people <= c.peopleRemoved,
      );
      for (const a of [audit.retained, audit.removed, audit.added]) {
        assert(a.people >= a.offered && a.offered >= a.met);
        assert(
          a.offerGained <= a.offered && a.offerLost <= a.people - a.offered,
        );
        assert(a.meetingGained <= a.met && a.meetingLost <= a.people - a.met);
      }
    }
  }
  const pared = teams.map((t) => ({
    first: t.first,
    raw: t.paced.filter(
      (r) => r.arm === "firstDispatch" || five.some((k) => k === r.arm),
    ),
  }));
  const audit = methods.map((method, i) => {
    const rows = teams.map((t) => t.audit[i]);
    return {
      method,
      retained: totals(rows.map((r) => r.retained)),
      added: totals(rows.map((r) => r.added)),
      removed: totals(rows.map((r) => r.removed)),
    };
  });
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
    prospective: {
      perTeam,
      allowance: perTeam * teams.length,
      ...deployment<Counts>(
        teams.map((t) => t.paced),
        primary,
        variants,
        criteria,
      ),
      audit,
    },
    outreach: exactWork<Counts>(pared, "outreach", design),
    sameFive: identicalTeams<Counts>(teams, primary, references),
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
  if (!Object.hasOwn(panels, panel)) throw new Error("INVALID_JOINT_PANEL");
  return collectTeams<Row>(
    panels[panel],
    panel,
    new URL("./joint-panels.ts", import.meta.url),
  );
}
if (import.meta.main) {
  const panel = process.argv[2] as Panel;
  console.log(JSON.stringify(summarize(panel, await collect(panel)), null, 2));
}
