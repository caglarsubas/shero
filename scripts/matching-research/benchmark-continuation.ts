import assert from "node:assert/strict";
import { audit as auditPrevious } from "./benchmark-selective";
import { audit as auditJoint } from "./benchmark-claimant";
import { deployment, exactWork, orders } from "./benchmark-proposal";
import { collectTeams } from "./benchmark-standby";
import { served } from "./claimant-model";
import {
  arms,
  nine,
  panels,
  primary,
  references,
  type Counts,
  type Panel,
  type Result,
  type Row,
  type Trace,
} from "./continuation-panels";
import {
  design,
  loadModel,
  evidenceReason,
  variants,
  reasons,
  type Rule,
} from "./continuation-model";
import { followUp } from "./continuous-trial";
import {
  matchWork,
  permutation,
  teamsPerBlock,
  minutesPerPair,
} from "./continuous-workload";
import { teamSize } from "./shared-types";
import { seed, sum } from "./simulate";
import { criteria, identicalTeams } from "./standby-work";

const isNew = (r: Result["arm"]): r is Rule => variants.some((a) => a === r);
export function audit(
  { arm, counts: c }: Pick<Result, "arm" | "counts">,
  base: Counts,
  pace: boolean,
) {
  if (!isNew(arm)) {
    auditPrevious({ arm, counts: c }, base, pace);
    assert.equal(
      c.proposed +
        c.postVeto +
        c.postVetoSwaps +
        c.sameClaimVeto +
        c.samePoolVeto +
        c.qualified,
      0,
    );
    return;
  }
  auditJoint({ arm: "comparable", counts: c }, base, pace, true);
  assert(c.swaps <= c.proposed && c.proposed <= c.eligibleComparisons);
  assert(
    c.postVeto <= c.proposed &&
      c.samePoolVeto <= c.postVeto &&
      c.sameClaimVeto <= c.samePoolVeto,
  );
  assert(
    c.postVetoSwaps <= Math.min(c.postVeto, c.swaps) &&
      c.swaps - c.postVetoSwaps <= c.proposed - c.postVeto,
  );
  assert(c.qualified <= c.proposed);
  assert(c.acceptedRisk >= 0 && c.acceptedRisk <= c.swaps);
  assert.equal(
    c.claimDisplaced + c.selectedWide + c.selectedDownBand + c.peopleRemoved,
    0,
  );
  if (arm === "unchanged") assert.equal(c.swaps, 0);
  if (arm === "immediateCap" || arm === "pointChecks" || arm === primary)
    assert(c.acceptedRisk <= design.pointLimit * c.swaps + 1e-9);
  if (arm === "pointChecks") assert.equal(c.swaps, c.qualified);
  if (arm === primary) assert(c.swaps <= c.qualified);
}
// Reconstruct the primary staffing order from costs alone, so the
// proposal-level breakdown covers exactly the teams in the headline.
export function matchedTrace(rows: Row[]) {
  return fundedTrace(rows, nine, primary);
}
export function fundedTrace<T>(
  rows: {
    first: number;
    trace: T[];
    paced: { arm: string; counts: { minutes: number } }[];
  }[],
  policies: readonly string[],
  policy: string,
) {
  assert(policies.includes(policy));
  const traces: T[] = [];
  assert.equal(rows.length % teamsPerBlock, 0);
  for (let i = 0; i < rows.length; i += teamsPerBlock) {
    const block = rows.slice(i, i + teamsPerBlock);
    const costs = policies.map((arm) =>
      block.map((t) => {
        const r = t.paced.find((r) => r.arm === arm);
        assert(r);
        return r.counts.minutes;
      }),
    );
    const { selected } = matchWork(costs, permutation(block[0].first, 0));
    for (const [j, t] of block.entries())
      if (selected[policies.indexOf(policy)][j]) traces.push(...t.trace);
  }
  return traces;
}
export function traceSummary(rows: Trace[]) {
  function report(sample: Trace[]) {
    const total = (f: (r: Trace) => number) => sum(sample.map(f));
    return {
      n: sample.length,
      expectedLoss: total((t) => t.risk),
      nowGain: total((t) => +(t.after === 0 && t.before !== 0)),
      nowLoss: total((t) => +(t.before === 0 && t.after !== 0)),
      fourGain: total(
        (t) => +(!served(t.before, "four") && served(t.after, "four")),
      ),
      fourLoss: total(
        (t) => +(served(t.before, "four") && !served(t.after, "four")),
      ),
      forecastOffer: total((t) => t.forecastOffer),
      forecastMet: total((t) => t.forecastMet),
      forecastNext: total((t) => t.forecastNext),
      offerGain: total((t) => +(t.swap.offer && !t.original.offer)),
      offerLoss: total((t) => +(t.original.offer && !t.swap.offer)),
      meetingGain: total((t) => +(t.swap.meeting && !t.original.meeting)),
      meetingLoss: total((t) => +(t.original.meeting && !t.swap.meeting)),
      nextGain: total((t) => +(t.swap.opportunity && !t.original.opportunity)),
      nextLoss: total((t) => +(t.original.opportunity && !t.swap.opportunity)),
      // A joint benefit can be rare even when separate marginal gains look attractive.
      favorable: total(
        (t) =>
          +(
            ((t.swap.offer && !t.original.offer) ||
              (t.swap.meeting && !t.original.meeting)) &&
            !(
              (t.original.offer && !t.swap.offer) ||
              (t.original.meeting && !t.swap.meeting)
            ) &&
            (t.before === null || (t.after !== null && t.after <= t.before))
          ),
      ),
    };
  }
  return {
    all: report(rows),
    initial: report(rows.filter((t) => t.phase === "initial")),
    after: report(rows.filter((t) => t.phase === "after")),
    samePool: report(rows.filter((t) => t.samePool)),
    sameClaim: report(rows.filter((t) => t.sameClaim)),
    decisions: Object.fromEntries(
      reasons.map((r) => [r, report(rows.filter((t) => t.reason === r))]),
    ),
    byCondition: Object.fromEntries(
      [...new Set(rows.map((t) => t.key))]
        .sort()
        .map((k) => [k, report(rows.filter((t) => t.key === k))]),
    ),
  };
}
export function summarize(panel: Panel, teams: Row[]) {
  if (!Object.hasOwn(panels, panel))
    throw new Error("INVALID_CONTINUATION_PANEL");
  const d = panels[panel],
    perTeam = 12 + 2 * d.activeWeeks,
    model = loadModel();
  assert.equal(teams.length * teamSize, d.pools);
  for (const [i, t] of teams.entries()) {
    assert.equal(t.first, d.first + i * teamSize);
    assert.deepEqual(
      t.raw.map((r) => r.arm),
      ["firstDispatch", ...nine],
    );
    assert.deepEqual(
      t.paced.map((r) => r.arm),
      arms,
    );
    assert.deepEqual(t.raw[0], t.paced[0]);
    const base = t.raw[0].counts;
    assert.equal(base.minutes + base.repeated + base.recovered, 0);
    for (const r of t.raw) audit(r, base, false);
    for (const r of t.paced) {
      assert(r.counts.minutes <= perTeam);
      audit(r, base, true);
    }
    const c = t.paced[t.paced.length - 1].counts;
    assert.equal(t.trace.length, c.proposed);
    assert.equal(t.trace.filter((t) => t.reason === "accept").length, c.swaps);
    for (const event of t.trace) {
      assert(Object.hasOwn(model.support, event.key));
      assert(
        event.key.startsWith(
          (panel === "replication" ? "standard" : panel) +
            "/paced/" +
            event.phase +
            "/",
        ),
      );
      assert(reasons.includes(event.reason));
      if (["sparse", "unsafe", "unproven", "accept"].includes(event.reason))
        assert.equal(event.reason, evidenceReason(model.support[event.key]));
    }
  }
  const layout = {
    primary,
    controls: references,
    same: references,
    joint: true,
    ...criteria,
  };
  const pared = teams.map((t) => ({
    first: t.first,
    raw: t.paced.filter(
      (r) => r.arm === "firstDispatch" || nine.some((k) => k === r.arm),
    ),
  }));
  const outreach = exactWork<Counts>(pared, "outreach", layout);
  const result = outreach.results.find((r) => r.arm === primary);
  assert(result);
  const c = result.counts,
    trace = traceSummary(matchedTrace(teams)),
    a = trace.decisions.accept;
  assert.equal(trace.all.n, c.proposed);
  assert.equal(trace.after.n, c.postVeto);
  assert.equal(trace.samePool.n, c.samePoolVeto);
  assert.equal(trace.sameClaim.n, c.sameClaimVeto);
  assert.equal(a.n, c.swaps);
  assert.deepEqual(
    [
      a.nowLoss,
      a.nowGain,
      a.fourLoss,
      a.fourGain,
      a.offerLoss,
      a.offerGain,
      a.meetingLoss,
      a.meetingGain,
    ],
    [
      c.nowLost,
      c.nowGained,
      c.fourLost,
      c.fourGained,
      c.newOfferLost,
      c.newOfferGained,
      c.newMetLost,
      c.newMetGained,
    ],
  );
  const controls = arms.filter((k) => k !== "firstDispatch" && k !== primary);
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
        controls,
        criteria,
      ),
    },
    outreach,
    trace,
    sameNine: identicalTeams<Counts>(teams, primary, references),
    variants: exactWork<Counts>(
      teams.map((t) => ({ first: t.first, raw: t.paced })),
      "outreach",
      { primary, controls, same: ["unchanged"], ...criteria },
    ),
    combined: exactWork<Counts>(pared, "combined", layout),
    unpaced: exactWork<Counts>(teams, "outreach", layout),
  };
}
export async function collect(panel: Panel) {
  if (!Object.hasOwn(panels, panel))
    throw new Error("INVALID_CONTINUATION_PANEL");
  return collectTeams<Row>(
    panels[panel],
    panel,
    new URL("./continuation-panels.ts", import.meta.url),
  );
}
if (import.meta.main) {
  const key = process.argv[2] as Panel;
  console.log(JSON.stringify(summarize(key, await collect(key)), null, 2));
}
